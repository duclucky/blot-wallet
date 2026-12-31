use super::valid_digest;
use serde_json::Value;
use std::time::{Duration, Instant};

pub(crate) const CAP: &str = "200000000000000";
pub(super) const STOP: &str = "Automatic payout stopped. Check History & pending before retrying.";

// Owned by one live Pipe, with no Clone, serialization or password material.
pub(super) struct Grant {
    start: Instant,
    sender: String,
    amount: String,
    nonce: String,
    handle: String,
    prepared: bool,
    legacy: bool,
    priority: bool,
}
const OFFICIAL_CAP: &str = "225000000000000";
fn scope(v: &Value, sender: &str, legacy: bool) -> bool {
    v["sender"] == sender
        && v["to"] == sender
        && v["chain"] == 97
        && v["active"] == true
        && v["ownerOnly"] == legacy
        && v["cap"] == (if legacy { CAP } else { OFFICIAL_CAP })
        && v["sponsored"].is_null()
        && v["contract"] == false
        && v["digest"].as_str().is_some_and(valid_digest)
}
impl Grant {
    pub(super) fn issue(
        start: Instant,
        sender: &str,
        burn: &Value,
        receipt: &Value,
    ) -> Option<Self> {
        let amount = burn["units"].as_str()?;
        let nonce = burn["nonce"]
            .as_str()?
            .parse::<u64>()
            .ok()?
            .checked_add(1)?
            .to_string();
        let handle = receipt["requestId"].as_str()?;
        let fee = receipt["fee"].as_str()?.parse::<u64>().ok()?;
        let legacy = burn["ownerOnly"].as_bool()?;
        let priority=burn["priority"]==true;
        if priority == legacy || !scope(burn, sender, legacy)
            || burn["kind"] != "unshield"
            || burn["automatic"] != true
            || receipt["digest"] != burn["digest"]
            || receipt["kind"] != "unshield"
            || receipt["units"] != amount
            || receipt["to"] != sender
            || receipt["ownerOnly"] != legacy
            || !receipt["hash"].as_str().is_some_and(valid_digest)
            || receipt["block"].as_u64()? == 0
            || !valid_digest(handle)
            || handle[2..].bytes().all(|b| b == b'0')
            || amount.parse::<u64>().ok()? == 0
            || fee == 0
            || fee > burn["cap"].as_str()?.parse::<u64>().ok()?
        {
            return None;
        }
        Some(Self {
            start,
            sender: sender.into(),
            amount: amount.into(),
            nonce,
            handle: handle.into(),
            prepared: false,
            priority,
            legacy,
        })
    }
    pub(super) fn nonce(&self) -> &str { &self.nonce }
    pub(super) fn priority(&self) -> bool {self.priority}
    pub(super) fn legacy(&self) -> bool { self.legacy }
    pub(super) fn current(&self, start: Instant) -> bool {
        self.start == start && start.elapsed() < Duration::from_secs(180)
    }
    pub(super) fn handle(&self, start: Instant) -> Option<&str> {
        (self.current(start) && !self.prepared).then_some(&self.handle)
    }
    fn matches(&self, v: &Value, start: Instant) -> bool {
        self.current(start)
            && scope(v, &self.sender, self.legacy)
            && v["kind"] == "finalize"
            && (v["priority"]==true)==self.priority
            && v["units"] == self.amount
            && v["nonce"] == self.nonce
            && v["handle"] == self.handle
    }
    pub(super) fn prepare(mut self, v: &Value, start: Instant) -> Option<Self> {
        if self.prepared || !self.matches(v, start) {
            return None;
        }
        self.prepared = true;
        Some(self)
    }
    pub(super) fn consume(self, v: &Value, start: Instant) -> bool {
        self.prepared && self.matches(v, start)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn pair() -> (Value, Value, Value) {
        let hash = "0x".to_owned() + &"ab".repeat(32);
        let burn = json!({"kind":"unshield","automatic":true,"sender":"me","to":"me","nonce":"12","units":"10000","cap":CAP,
    "contract":false,"chain":97,"active":true,"ownerOnly":true,"digest":hash});
        let receipt = json!({"kind":"unshield","to":"me","units":"10000","fee":"80000000000000","block":42,"digest":hash,"hash":hash,"requestId":hash,"ownerOnly":true});
        let mut payout = burn.clone();
        payout["kind"] = json!("finalize");
        payout["handle"] = json!(hash);
        payout["nonce"] = json!("13");
        (burn, receipt, payout)
    }
    #[test]
    fn priority_is_bound_to_the_official_burn() {
        let (mut b,mut r,mut p)=pair();
        let t=Instant::now();
        b["priority"]=json!(true);
        assert!(Grant::issue(t,"me",&b,&r).is_none());
        for x in [&mut b,&mut p] {
            x["ownerOnly"]=json!(false);
            x["cap"]=json!(OFFICIAL_CAP);
        }
        r["ownerOnly"]=json!(false);
        let issue=||Grant::issue(t,"me",&b,&r).unwrap();
        assert!(issue().prepare(&p,t).is_none());
        p["priority"]=json!(true);
        let grant=issue().prepare(&p,t).unwrap();
        p["priority"]=json!(false);
        assert!(!grant.consume(&p,t));
    }
    #[test]
    fn official_cannot_cross_routes() {
        let (mut b,mut r,mut p)=pair();
        let t=Instant::now();
        for v in [&mut b,&mut p] {
            v["ownerOnly"]=json!(false);
            v["cap"]=json!("225000000000000");
        }
        assert!(Grant::issue(t,"me",&b,&r).is_none());
        r["ownerOnly"]=json!(false);
        assert!(Grant::issue(t,"me",&b,&r).is_none());
        b["priority"]=json!(true);
        p["priority"]=json!(true);
        let issue=|| Grant::issue(t,"me",&b,&r).unwrap();
        assert!(issue().prepare(&p,t).unwrap().consume(&p,t));
        assert!(issue().prepare(&pair().2,t).is_none());
        for key in ["ownerOnly","cap","nonce","handle","units","to"] {
            let mut bad=p.clone();
            bad.as_object_mut().unwrap().remove(key);
            assert!(issue().prepare(&bad,t).is_none());
        }
        r["fee"]=json!("225000000000001");
        assert!(Grant::issue(t,"me",&b,&r).is_none());
    }
    #[test]
    fn one_exact_continuation_only() {
        let (b, r, p) = pair();
        let t = Instant::now();
        let issue = || Grant::issue(t, "me", &b, &r).unwrap();
        assert!(!issue().consume(&p, t));
        assert!(issue().prepare(&p, t).unwrap().consume(&p, t));
        assert!(issue().prepare(&p, t).unwrap().prepare(&p, t).is_none());
        assert!(issue().prepare(&p, t + Duration::from_secs(1)).is_none());
        let old = t - Duration::from_secs(181);
        assert!(
            Grant::issue(old, "me", &b, &r)
                .unwrap()
                .prepare(&p, old)
                .is_none()
        );
        for (k, v) in [
            ("ownerOnly", json!(false)),
            ("sponsored", json!(true)),
            ("active", json!(false)),
            ("nonce", json!("14")),
            ("to", json!("other")),
            ("sender", json!("other")),
            ("units", json!("1")),
            ("cap", json!("200000000000001")),
            ("handle", json!("other")),
            ("chain", json!(56)),
            ("kind", json!("usd")),
        ] {
            let mut bad = p.clone();
            bad[k] = v;
            assert!(issue().prepare(&bad, t).is_none());
            assert!(!issue().prepare(&p, t).unwrap().consume(&bad, t));
        }
    }
    #[test]
    fn receipt_must_match_signed_request() {
        let (mut b, r, _) = pair();
        for k in [
            "hash",
            "requestId",
            "to",
            "digest",
            "ownerOnly",
            "units",
            "block",
            "kind",
            "fee",
        ] {
            let mut bad = r.clone();
            bad[k] = Value::Null;
            assert!(Grant::issue(Instant::now(), "me", &b, &bad).is_none());
        }
        b["automatic"] = json!(false);
        assert!(Grant::issue(Instant::now(), "me", &b, &r).is_none());
    }
}
