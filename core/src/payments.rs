#[path="finish.rs"]
pub(crate) mod finish;
use finish::{Grant,STOP};
use crate::{Session, authorize, vault};
use serde_json::{Value, json};
use std::{
    io::{BufRead, BufReader, Write},
    process::{Child, ChildStdin, ChildStdout},
    sync::Mutex,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

type Reply = Result<Value, String>;
#[cfg(test)]
const TARGET: &str = "0x1F7EAFfA7c35FE48043bA3969aa7Ab2E62693dC1";
const OFFLINE: &str =
    "Nym session unavailable. Check the latest receipt before starting another transfer.";
struct Pipe {
    child: Child,
    writer: Option<ChildStdin>,
    reader: BufReader<ChildStdout>,
    address: String,
    review: Option<(Value, Instant)>,
    grant: Option<Grant>,
}
impl Drop for Pipe {
    fn drop(&mut self) {
        self.writer.take();
        let _ = self.child.try_wait();
    }
}
#[derive(Default)]
pub struct Link(Mutex<Option<Pipe>>);
impl Link {
    pub fn disconnect(&self) {
        if let Ok(mut g) = self.0.try_lock() {
            g.take();
        }
    }
}
fn matches_challenge(action: &str, kind: &str, request: &str, expected: &str) -> bool {
    if !valid_digest(request) {
        return false;
    }
    match (action, kind) {
        ("assetSend","asset") | ("withdraw","withdrawal") | ("submit", "operation") => request == expected,
        ("release", "cancel") => true,
        ("balance" | "assetReview" | "proveReview" | "review" | "verify" | "prepareRead" | "detail", "permit") => true,
        _ => false,
    }
}
fn valid_digest(value: &str) -> bool {
    value.len() == 66
        && value.starts_with("0x")
        && value[2..].bytes().all(|b| b.is_ascii_hexdigit())
}
pub(crate) fn valid_recipient(to: &str, sender: &str) -> bool {
    let Some(body) = to.strip_prefix("0x") else {
        return false;
    };
    if body.len() != 40
        || to.eq_ignore_ascii_case(sender)
        || to.eq_ignore_ascii_case(authorize::SELF_TOKEN)
        || [
            "0xbD875FBC6048461f703691793049Da082CeF9e78",
            "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
            "0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108",
            "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36",
        ]
        .iter()
        .any(|a| to.eq_ignore_ascii_case(a))
    {
        return false;
    }
    let Ok(bytes) = hex::decode(body) else {
        return false;
    };
    bytes.iter().any(|b| *b != 0)
        && (body == body.to_ascii_lowercase()
            || body == body.to_ascii_uppercase()
            || vault::checksum(&bytes) == to)
}
fn asset_amount(raw:&str,scale:usize,units:&Value)->bool {
    amount(raw,scale).is_some_and(|n|units==&n.to_string())
}
pub(crate) fn amount(raw:&str,scale:usize)->Option<u128> {
    let (whole,frac)=raw.split_once('.').unwrap_or((raw,""));
    if whole.is_empty() || whole.len()>38 || raw.ends_with('.') || frac.len()>scale ||
        (whole.starts_with('0') && whole.len()>1) || !whole.bytes().chain(frac.bytes()).all(|c|c.is_ascii_digit()){return None}
    format!("{whole}{frac:0<scale$}").parse::<u128>().ok().filter(|n|*n>0)
}
fn live_review(v: &Value) -> bool {
    let Ok(now) = SystemTime::now().duration_since(UNIX_EPOCH) else {
        return false;
    };
    v["expires"]
        .as_u64()
        .is_some_and(|end| matches!((end as u128).saturating_sub(now.as_millis()), 1..=180_000))
}
fn check_review(v: &Value, sender: &str, to: &str, amount: &str) -> bool {
    let mut parts = amount.split('.');
    let a = parts.next().unwrap_or_default();
    let b = parts.next().unwrap_or_default();
    if a.is_empty()
        || a.len() > 14
        || b.len() > 6
        || parts.next().is_some()
        || amount.ends_with('.')
        || (a.len() > 1 && a.starts_with('0'))
        || !amount.bytes().all(|x| x.is_ascii_digit() || x == b'.')
    {
        return false;
    }
    let Ok(n) = format!("{a}{b:0<6}").parse::<u64>() else {
        return false;
    };
    let expected_units = n.to_string();
    n > 0
        && valid_recipient(to, sender)
        && live_review(v)
        && v["sender"] == sender
        && v["to"].as_str().is_some_and(|x| x.eq_ignore_ascii_case(to))
        && v["units"].as_str() == Some(expected_units.as_str())
        && v["chain"] == 97
        && v["sponsored"] != true
        && v["cap"] == "225000000000000"
        && v["active"].is_boolean()
        && (v["active"] == true || v["nonce"] == "0")
        && v["nonce"]
            .as_str()
            .is_some_and(|n| n.parse::<u64>().is_ok_and(|x| x.to_string() == n))
        && v["digest"].as_str().is_some_and(valid_digest)
}
impl Pipe {
    fn connect(address: String) -> Result<Self, String> {
        let bin = crate::runtime::runtime()?;
        let mut child = crate::runtime::command(&bin)
            .args(["--permission", "--allow-child-process"])
            .arg(format!("--allow-fs-read={}", bin.display()))
            .arg("host.mjs")
            .arg(crate::runtime::folder()?.join("journal"))
            .spawn()
            .map_err(|_| OFFLINE)?;
        let writer = child.stdin.take().ok_or(OFFLINE)?;
        let reader = BufReader::new(child.stdout.take().ok_or(OFFLINE)?);
        Ok(Self {
            address,
            child,
            writer: Some(writer),
            reader,
            review: None,
            grant: None,
        })
    }
    fn write(&mut self, v: &Value) -> Result<(), String> {
        writeln!(self.writer.as_mut().ok_or(OFFLINE)?, "{v}").map_err(|_| OFFLINE.into())
    }
    fn exchange(&mut self, state: &Session, start: Instant, req: &Value, mut continuation: Option<Grant>, preparing:bool) -> Reply {
        let action = req["action"].as_str().ok_or("Invalid action")?;
        let digest = req["review"]["digest"].as_str().unwrap_or_default();
        let old = self.review.take();
        if matches!(action,"submit"|"withdraw"|"assetSend")
            && (!old.is_some_and(|(review, at)| {
                review == req["review"]
                    && (action=="assetSend")==review["kind"].is_string()
                    && (action=="withdraw")==review["withdrawn"].is_string()
                    && live_review(&review)
                    && at.elapsed() < Duration::from_secs(180)
            }) || req["confirmed"] != true)
        {
            return Err("Review expired. Prepare a new transfer.".into());
        }
        self.write(req)?;
        let mut signed = false;
        loop {
            let mut line = String::new();
            if self.reader.read_line(&mut line).map_err(|_| OFFLINE)? == 0 {
                return Err(OFFLINE.into());
            }
            let e: Value = serde_json::from_str(&line).map_err(|_| OFFLINE)?;
            if let Some(kind) = e["challenge"].as_str() {
                let reply = state.bound(start, |s| {
                    if vault::public_key(s) != req["publicKey"] {
                        return Err("Account changed.");
                    }
                    let request = e["digest"].as_str().unwrap_or_default();
                    if signed
                        || !(matches_challenge(action,kind,request,digest)
                            || (action=="activate" && kind=="activation" && req["confirmed"]==true
                                && start.elapsed()<Duration::from_secs(180) && valid_digest(request)))
                        || (matches!(action,"submit"|"withdraw"|"assetSend") && !live_review(&req["review"]))
                    {
                        return Err("Refused unexpected signature.");
                    }
                    let bytes: [u8; 32] = hex::decode(&request[2..])
                        .map_err(|_| "Invalid digest.")?
                        .try_into()
                        .map_err(|_| "Invalid length.")?;
                    if preparing {return Err(STOP)}
                    if continuation.is_some() && (action!="assetSend" || kind!="asset"){return Err(STOP)}
                    if kind=="permit"{
                        let now=SystemTime::now().duration_since(UNIX_EPOCH).map_err(|_|"Clock")?.as_secs();
                        let owner_only = req["ownerOnly"] == true;
                        if owner_only && !(action=="balance" || (action=="assetReview" && req["kind"]=="unshield")) {
                            return Err("Unexpected settlement permit.");
                        }
                        if authorize::permit(&e["details"],&self.address,now,owner_only)!=Some(bytes){return Err("Permit scope changed.")}
                    }else if kind=="asset" {
                        let op=authorize::Operation::asset(&req["review"],vault::key_hash(s)).ok_or("Invalid asset")?;
                        if op.digest()!=Some(bytes){return Err("Asset scope changed.")}
                    }else if kind=="withdrawal" {
                        let op=authorize::Operation::withdrawal(&req["review"],vault::key_hash(s)).ok_or("Invalid withdrawal")?;
                        if op.digest()!=Some(bytes){return Err("Withdrawal scope changed.")}
                    }else if kind=="cancel" {
                        if req["confirmed"]!=true || start.elapsed()>=Duration::from_secs(180) {return Err("Cancellation expired.")}
                        let op=authorize::Operation::cancel(&e["details"],vault::key_hash(s)).ok_or("Invalid cancellation")?;
                        if op.digest()!=Some(bytes){return Err("Cancellation scope changed.")}
                    }else if kind=="activation" {
                        let op=authorize::Operation::activate(vault::key_hash(s)).ok_or("Invalid activation")?.self_paid(true);
                        if op.digest()!=Some(bytes){return Err("Activation scope changed.")}
                    }else{
                        let op=authorize::Operation::new(&req["review"],vault::key_hash(s),&e["details"]).ok_or("Invalid transfer proof")?.self_paid(false);
                        if op.digest()!=Some(bytes){return Err("Operation scope changed.")}
                    }
                    // Consume before releasing the only automatic signature.
                    if let Some(ticket)=continuation.take()
                        && !ticket.consume(&req["review"],start){return Err(STOP)}
                    let signature=vault::sign_digest(s,&bytes)?;
                    signed = true;
                    Ok(json!({"signature":signature}))
                })?;
                self.write(&reply)?;
                continue;
            }
            if e["failure"].is_string() {
                return Ok(e);
            }
            if !e["answer"].is_object() {
                return Err(OFFLINE.into());
            }
            if matches!(action,"submit"|"withdraw"|"assetSend") && !signed {
                return Err("Missing confirmation".into());
            }
            if action == "activate" && !signed && e["answer"]["existing"] != true {
                return Err("Unconfirmed activation".into());
            }
            if action=="assetSend" && req["review"]["automatic"]==true {
                let v=&req["review"];
                let receipt=&e["answer"];
                let root=crate::runtime::folder()?.join("journal");
                let saved=state.bound(start,|s|Ok(crate::activity::saved_burn(&root,&self.address,&crate::activity::key(s),v,receipt)))?;
                if saved {self.grant=Grant::issue(start,&self.address,v,receipt);}
            }
            if action=="assetReview" {
                let v=&e["answer"];
                let expected=state.bound(start,|s|{
                    authorize::Operation::asset(v,vault::key_hash(s)).and_then(|op|op.digest()).ok_or("Invalid asset intent.")
                })?;
                let direct=matches!(v["kind"].as_str(),Some("bnb"|"usd"));
                let to=if direct {req["to"].as_str().unwrap_or("")} else {&self.address};
                let finalizing=v["kind"]=="finalize";
                let amount=if finalizing {v["units"].as_str().unwrap_or("")} else {req["amount"].as_str().unwrap_or("")};
                let scale=if finalizing {0} else if v["kind"]=="bnb"{18}else{6};
                if (v["priority"]==true)!=(req["priority"]==true) || (v["automatic"]==true)!=(req["automatic"]==true) || (v["ownerOnly"]==true)!=(req["ownerOnly"]==true) || !live_review(v) || v["kind"]!=req["kind"] || !v["to"].as_str().is_some_and(|a|a.eq_ignore_ascii_case(to)) ||
                    (finalizing && v["handle"]!=req["handle"]) || !asset_amount(amount,scale,&v["units"]) ||
                    v["digest"]!=format!("0x{}",hex::encode(expected)){return Err("Asset details changed.".into())}
                self.review=Some((v.clone(),Instant::now()));
            }
            // The answer holds only what was asked, for the reader this wallet derived.
            // An existing proof needs no signature and gives its link again.
            if action=="proveReview" {
                let v=&e["answer"];
                if !crate::proof::same(req,v) || v["sender"]!=self.address {return Err("Proof details changed.".into())}
                if v["existing"]==true {
                    let mut again=e.clone();
                    again["answer"]["link"]=json!(state.bound(start,|s|crate::proof::link(s,v,&v["hash"]).ok_or("This proof link cannot be rebuilt."))?);
                    return Ok(again);
                }
                let expected=state.bound(start,|s|{
                    authorize::Operation::asset(v,vault::key_hash(s)).and_then(|op|op.digest()).ok_or("Invalid proof intent.")
                })?;
                if !live_review(v) || v["digest"]!=format!("0x{}",hex::encode(expected)) {return Err("Proof details changed.".into())}
                self.review=Some((v.clone(),Instant::now()));
            }
            if action=="assetSend" && req["review"]["kind"]=="prove" {
                let mut done=e.clone();
                let v=&req["review"];
                if done["answer"]["kind"]!="prove" {return Err("Unexpected receipt.".into())}
                done["answer"]["link"]=json!(state.bound(start,|s|crate::proof::link(s,v,&done["answer"]["hash"]).ok_or("Open this link from Proof links."))?);
                return Ok(done);
            }
            if action=="creditReview" {
                let r=&e["answer"];
                let expected=state.bound(start,|s|{
                    authorize::Operation::withdrawal(r,vault::key_hash(s)).and_then(|op|op.digest()).ok_or("Invalid credit quote.")
                })?;
                if !live_review(r) || r["digest"]!=format!("0x{}",hex::encode(expected)){
                    return Err("Invalid credit review.".into());
                }
                self.review=Some((r.clone(),Instant::now()));
            }
            if action == "review" {
                if e["answer"]["feeBalance"].as_str().and_then(|v| v.parse::<u128>().ok()).is_none_or(|n| n < 225000000000000)
                    || e["answer"]["sponsored"] == true
                    || !check_review(
                        &e["answer"],
                        &self.address,
                        req["to"].as_str().unwrap_or_default(),
                        req["amount"].as_str().unwrap_or_default(),
                    )
                {
                    return Err("Unexpected review details.".into());
                }
                self.review = Some((e["answer"].clone(), Instant::now()));
            }
            return Ok(e);
        }
    }
}
// Dedicated watch process. No wallet, fee credentials or signing challenges.
pub fn watch() -> Result<(), String> {
    let mut pipe: Option<Pipe> = None;
    loop {
        let mut line = String::new();
        let n = std::io::stdin().read_line(&mut line).map_err(|_| OFFLINE)?;
        if n == 0 { return Ok(()); }
        if n > 1024 { return Err("Watch request too long".into()); }
        let req: Value = serde_json::from_str(&line).map_err(|_| OFFLINE)?;
        let account = req["address"].as_str().ok_or(OFFLINE)?;
        if req["action"] != "scan" || !valid_recipient(account, "") ||
            pipe.as_ref().is_some_and(|p| p.address != account) {
            return Err("Invalid scan".into());
        }
        if pipe.is_none() { pipe = Some(Pipe::connect(account.to_string())?); }
        let client = pipe.as_mut().ok_or(OFFLINE)?;
        client.write(&json!({"action":"scan", "address":account, "cursor":req["cursor"],
            "monitor":req["monitor"] == true, "previous":req["previous"], "older":req["older"], "width":req["width"], "latest":req["latest"]}))?;
        line.clear();
        client.reader.read_line(&mut line).map_err(|_| OFFLINE)?;
        let result: Value = serde_json::from_str(&line).map_err(|_| OFFLINE)?;
        if result.get("challenge").is_some() ||
            (!result["answer"].is_object() && !result["failure"].is_string()) {
            return Err(OFFLINE.into());
        }
        println!("{result}");
    }
}
pub fn observe(state: &Session, link: &Link, req: &Value) -> Reply {
    let action = req["action"].as_str().ok_or(OFFLINE)?;
    if !matches!(action, "connect" | "balance") {
        return Err("Background reads only.".into());
    }
    execute(state, link, json!({"action":action, "address":req["address"]}), true)
}
pub fn payment(state: &Session, link: &Link, req: Value) -> Reply {
    execute(state, link, req, false)
}
fn execute(state: &Session, link: &Link, mut req: Value, passive: bool) -> Reply {
    let action = req["action"].as_str().ok_or("Missing payment action")?;
    if !matches!(
        action,
        "review" | "autoProof" | "autoFinish"
            | "submit" | "assetReview" | "proveReview" | "assetSend" | "assets" | "assetLog" | "assetCheck" | "findUnwrap"
            | "recover"
            | "verify"
            | "prepareRead"
            | "balance"
            | "status"
            | "fees" | "creditReview" | "withdraw" | "checkCredit"
            | "connect"
            | "activate"
            | "release"
            | "detail"
    ) {
        return Err("Invalid payment action".into());
    }

    // Conversions and proofs have separate reviews. Neither can pass as the other.
    if action=="assetReview" && req["kind"]=="prove" {
        return Err("Invalid payment action".into());
    }
    // The UI does not choose the settlement policy. Only the local grant
    // can supply continuation metadata for an automatic payout.
    if action=="assetReview" && req["kind"]=="unshield" {
        if req["automatic"]!=true || !req["ownerOnly"].is_boolean() {
            return Err("Invalid Unshield scope.".into());
        }
        req["priority"]=json!(req["ownerOnly"]==false);
    }
    let action = req["action"].as_str().ok_or("Missing payment action")?;
    let mut guard = link
        .0
        .try_lock()
        .map_err(|_| "A request is already running.")?;
    let preparing=action=="autoProof";
    let finishing=action=="autoFinish";
    let start = if passive || preparing || finishing { state.read_lease()? } else { state.begin_payment()? };
    let (addr, pubkey) = state.bound(start, |s| {
        Ok((vault::predict(&vault::key_hash(s)), vault::public_key(s)))
    })?;
    if req["address"] != addr {
        return Err("Account changed.".into());
    }
    if action == "review" && !valid_recipient(req["to"].as_str().unwrap_or_default(), &addr) {
        return Err(
            "Check the address and its capitalization. Do not send to a token or system contract."
                .into(),
        );
    }
    if req["sponsored"] == true || req["review"]["sponsored"] == true {
        return Err("Personal fees only. Prepare a new transfer.".into());
    }
    if !req["sponsor"].is_null(){return Err("Unexpected fee account.".into());}
    if action == "proveReview" {
        state.bound(start, |s| crate::proof::request(s, &mut req))?;
    }
    let action = req["action"].as_str().ok_or("Missing payment action")?;
    let connecting = action == "connect";
    if !connecting {
        req["journalKey"] = json!(state.bound(start, |s| Ok(hex::encode(&crate::activity::key(s)[..])))?);
        req["publicKey"] = json!(pubkey);
    } else {
        req = json!({"action":"connect"});
    }
    let mut pipe = match guard.take() {
        Some(p) if p.address == addr => p,
        _ => Pipe::connect(addr)?,
    };
    let mut ticket=pipe.grant.take();
    if preparing || finishing {
        let grant=ticket.as_ref().filter(|g|g.current(start)).ok_or(STOP)?;
        // Never accept a continuation target, amount, proof or review from the caller.
        let mut local=if preparing {
            json!({"action":"assetReview","kind":"finalize","ownerOnly":grant.legacy(),"continuation":true,"priority":grant.priority(),"expectedNonce":grant.nonce(),"handle":grant.handle(start).ok_or(STOP)?})
        }else{
            let review=&pipe.review.as_ref().ok_or(STOP)?.0;
            json!({"action":"assetSend","confirmed":true,"review":review})
        };
        for field in ["address","journalKey","publicKey"]{ local[field]=req[field].take(); }
        req=local;
    }else{ticket=None;}
    let mut answer = pipe.exchange(state, start, &req,if finishing {ticket.take()}else{None},preparing)?;
    if preparing && answer["answer"].is_object(){
        pipe.grant=Some(ticket.ok_or(STOP)?.prepare(&answer["answer"],start).ok_or(STOP)?);
        answer["answer"]=json!({"ready":true});
    }
    state.bound(start, |s| {
        if connecting || vault::public_key(s) == req["publicKey"] {
            Ok(())
        } else {
            Err("Account changed.")
        }
    })?;
    if !matches!(answer["failure"].as_str(), Some("network" | "unverified")) {
        *guard = Some(pipe)
    }
    Ok(answer)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn background_never_accepts_payment_or_key_requests() {
        let state = Session::default();
        for action in ["release", "withdraw", "submit", "activate", "scan", "prepareRead", "review"] {
            assert_eq!(observe(&state, &Link::default(), &json!({"action":action,"confirmed":true})).unwrap_err(), "Background reads only.");
        }
        assert!(state.read_lease().is_err());
        assert!(!matches_challenge("connect", "permit", &format!("0x{}", "01".repeat(32)), ""));
    }
    #[test]
    fn purposes() {
        let d = format!("0x{}", "ab".repeat(32));
        assert!(matches_challenge("submit", "operation", &d, &d));
        assert!(!matches_challenge("submit", "operation", &d, ""));
        assert!(!matches_challenge("review", "operation", &d, &d));
        assert!(!matches_challenge("recover", "permit", &d, &d));
        assert!(!matches_challenge("submit", "permit", &d, &d));
        assert!(matches_challenge("verify", "permit", &d, ""));
        assert!(matches_challenge("prepareRead", "permit", &d, ""));
        assert!(!matches_challenge("prepareRead", "operation", &d, &d));
        assert!(!matches_challenge("prepareRead", "sponsor", &d, ""));
        assert!(matches_challenge("release", "cancel", &d, ""));
        for action in ["submit", "assetSend", "balance", "review", "connect", "activate"] {
            assert!(!matches_challenge(action, "cancel", &d, &d));
        }
        for kind in ["operation", "asset", "permit", "withdrawal", "activation"] {
            assert!(!matches_challenge("release", kind, &d, &d));
        }
    }
    #[test]
    fn details() {
        let to = "0x5a27f9b02d47897cbc36704d196d438db761a754";
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_millis() as u64;
        let v = json!({"to":to,"sender":TARGET,"units":"37000","cap":"225000000000000","chain":97,"active":false,"nonce":"0","digest":format!("0x{}","ab".repeat(32)),"expires":now+120000});
        assert!(check_review(&v, TARGET, to, "0.037"));
        for n in ["0.038", "0.0370001", "1e4", "-1", "0", "1.0.1"] {
            assert!(!check_review(&v, TARGET, to, n));
        }
        assert!(!check_review(&v, TARGET, TARGET, "0.037"));
        for (key, value) in [
            ("expires", json!(now)),
            ("expires", json!(now + 360000)),
            ("chain", json!(1)),
            ("cap", json!("900000000000000")),
            ("active", json!("false")),
            ("digest", json!(format!("0x{}", "gg".repeat(32)))),
            ("nonce", json!("1")),
        ] {
            let mut altered = v.clone();
            altered[key] = value;
            assert!(!check_review(&altered, TARGET, to, "0.037"));
        }
    }
    #[test]
    fn reject_wrong_case_and_reserved_destinations() {
        let address = vault::checksum(&[0xab; 20]);
        assert!(valid_recipient(&address, TARGET));
        assert!(valid_recipient(&address.to_ascii_lowercase(), TARGET));
        let mut bad = address.clone();
        bad[2..3].make_ascii_lowercase();
        if bad == address {
            bad[2..3].make_ascii_uppercase()
        }
        for to in [
            &bad,
            "0xbD875FBC6048461f703691793049Da082CeF9e78",
            "0x0000000000000000000000000000000000000000",
            TARGET,
        ] {
            assert!(!valid_recipient(to, TARGET));
        }
    }
}
