//! Proof links. Each statement has its own reader key, derived from the wallet
//! seed and the statement itself. The engine learns only the reader's address,
//! so it can neither read through a link nor open a payment to anyone else.
use crate::vault::{self, Secret};
use k256::{ProjectivePoint, Scalar, elliptic_curve::{PrimeField, sec1::ToEncodedPoint}};
use serde_json::{Value, json};
use sha3::{Digest, Keccak256, Sha3_256};
use zeroize::Zeroizing;

const PAGE: &str = "https://blot-wallet.pages.dev/proof#";
const MOST: usize = 10;
type Ref = ([u8; 32], u16);

pub struct Statement {
    form: u8,
    floor: u64,
    refs: Vec<Ref>,
}
pub fn word(v: &Value) -> Option<[u8; 32]> {
    let raw = v.as_str()?.strip_prefix("0x")?;
    if raw.bytes().any(|c| c.is_ascii_uppercase()) {
        return None;
    }
    hex::decode(raw).ok()?.try_into().ok()
}
impl Statement {
    /// `floor` is in whole units, as a decimal string without leading zeros.
    pub fn read(form: &Value, floor: &Value, rows: &Value) -> Option<Self> {
        let form = ["one", "total", "least"].iter().position(|f| form == f)? as u8;
        let text = floor.as_str()?;
        let floor = text.parse::<u64>().ok()?;
        let rows = rows.as_array()?;
        if floor.to_string() != text || (form == 2) != (floor > 0) || rows.is_empty()
            || rows.len() > if form == 0 { 1 } else { MOST } {
            return None;
        }
        let refs = rows.iter().map(|r| Some((word(&r["hash"])?, u16::try_from(r["index"].as_u64()?).ok()?)))
            .collect::<Option<Vec<_>>>()?;
        let mut seen = refs.clone();
        seen.sort();
        seen.dedup();
        (seen.len() == refs.len()).then_some(Self { form, floor, refs })
    }
    fn key(&self, seed: &Secret) -> Option<(Zeroizing<[u8; 32]>, String)> {
        let mut refs = self.refs.clone();
        refs.sort();
        let mut h = Sha3_256::new()
            .chain_update(b"Blot/proof-link/v1")
            .chain_update(&seed[..])
            .chain_update([self.form])
            .chain_update(self.floor.to_be_bytes());
        for (hash, index) in refs {
            h.update(hash);
            h.update(index.to_be_bytes());
        }
        let key: Zeroizing<[u8; 32]> = Zeroizing::new(h.finalize().into());
        let scalar = Option::<Scalar>::from(Scalar::from_repr((*key).into()))?;
        if bool::from(scalar.is_zero()) {
            return None;
        }
        let point = (ProjectivePoint::GENERATOR * scalar).to_affine().to_encoded_point(false);
        let address = vault::checksum(&Keccak256::digest(&point.as_bytes()[1..])[12..]);
        Some((key, address))
    }
    pub fn viewer(&self, seed: &Secret) -> Option<String> {
        self.key(seed).map(|(_, address)| address)
    }
    /// The part after # stays in the reader's browser. It is never sent to the site.
    pub fn link(&self, seed: &Secret, viewer: &Value, tx: &Value) -> Option<String> {
        let (key, address) = self.key(seed)?;
        if viewer != &address {
            return None;
        }
        let mut raw = Zeroizing::new(vec![1, self.form]);
        raw.extend(key.iter());
        if self.form > 0 {
            raw.extend(word(tx)?);
        }
        for (hash, index) in &self.refs {
            raw.extend(hash);
            raw.extend(index.to_be_bytes());
        }
        Some(format!("{PAGE}{}", base64(&raw)))
    }
}
fn base64(raw: &[u8]) -> String {
    const SET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = String::new();
    for part in raw.chunks(3) {
        let n = part.iter().fold(0u32, |n, b| n << 8 | u32::from(*b)) << (8 * (3 - part.len()));
        for i in 0..=part.len() {
            out.push(SET[(n >> (18 - 6 * i)) as usize & 63] as char);
        }
    }
    out
}
/// Adds what only the wallet key can know. The engine may not choose the reader.
pub fn request(seed: &Secret, req: &mut Value) -> Result<(), &'static str> {
    const BAD: &str = "Choose the payments again.";
    let floor = match req["form"].as_str() {
        Some("least") => crate::payments::amount(req["amount"].as_str().unwrap_or_default(), 6)
            .and_then(|n| u64::try_from(n).ok()).ok_or("Enter a positive amount with up to six decimal places.")?,
        _ => 0,
    };
    req["floor"] = json!(floor.to_string());
    let s = Statement::read(&req["form"], &req["floor"], &req["events"]).ok_or(BAD)?;
    req["viewer"] = json!(s.viewer(seed).ok_or(BAD)?);
    Ok(())
}
/// True when the answer is about exactly the payments and the reader asked for.
pub fn same(req: &Value, answer: &Value) -> bool {
    let list = |v: &Value| {
        let mut refs = Statement::read(&answer["form"], &answer["floor"], v)?.refs;
        refs.sort();
        Some(refs)
    };
    ["form", "floor", "viewer"].iter().all(|k| req[k] == answer[k])
        && answer["kind"] == "prove"
        && list(&req["events"]).is_some_and(|a| Some(a) == list(&answer["payments"]))
}
pub fn link(seed: &Secret, review: &Value, tx: &Value) -> Option<String> {
    Statement::read(&review["form"], &review["floor"], &review["payments"])?.link(seed, &review["viewer"], tx)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn row(n: u8, index: u64) -> Value {
        json!({"hash":format!("0x{}", hex::encode([n; 32])),"index":index})
    }
    #[test]
    fn the_reader_belongs_to_one_wallet_and_one_statement() {
        let seed = Zeroizing::new([7; 32]);
        let ask = |form: &str, floor: &str, rows: Vec<Value>| {
            Statement::read(&json!(form), &json!(floor), &json!(rows)).and_then(|s| s.viewer(&seed))
        };
        let base = ask("total", "0", vec![row(1, 4), row(2, 5)]).unwrap();
        // Independent reference: net/prove.test.mjs derives the same address with ethers.
        assert_eq!(base, "0x43c88EEd26d3FD54893cFCBF196b48a6CdD724dd");
        // The order the user clicked in does not make a second reader.
        assert_eq!(ask("total", "0", vec![row(2, 5), row(1, 4)]).unwrap(), base);
        for other in [ask("least", "1", vec![row(1, 4), row(2, 5)]), ask("total", "0", vec![row(1, 4)]),
            ask("total", "0", vec![row(1, 4), row(2, 6)]), ask("one", "0", vec![row(1, 4)])] {
            assert_ne!(other.unwrap(), base);
        }
        let s = Statement::read(&json!("total"), &json!("0"), &json!([row(1, 4), row(2, 5)])).unwrap();
        assert_ne!(s.viewer(&Zeroizing::new([8; 32])).unwrap(), base);
    }
    #[test]
    fn unclear_statements_are_refused() {
        let many = (0..11).map(|n| row(n, 1)).collect::<Vec<_>>();
        for (form, floor, rows) in [
            ("one", "0", vec![row(1, 1), row(2, 1)]), ("one", "5", vec![row(1, 1)]),
            ("total", "5", vec![row(1, 1)]), ("least", "0", vec![row(1, 1)]), ("least", "05", vec![row(1, 1)]),
            ("least", "18446744073709551616", vec![row(1, 1)]), ("total", "0", vec![]), ("total", "0", many),
            ("total", "0", vec![row(1, 1), row(1, 1)]), ("total", "0", vec![row(1, 65536)]), ("all", "0", vec![row(1, 1)]),
            ("total", "0", vec![json!({"hash":"0x12","index":1})]),
        ] {
            assert!(Statement::read(&json!(form), &json!(floor), &json!(rows)).is_none(), "{form} {floor}");
        }
    }
    #[test]
    fn a_link_opens_only_for_the_reader_the_wallet_derived() {
        let seed = Zeroizing::new([7; 32]);
        let mut req = json!({"form":"least","amount":"5","events":[row(1, 4), row(2, 5)]});
        request(&seed, &mut req).unwrap();
        assert_eq!(req["floor"], "5000000");
        let mut answer = json!({"kind":"prove","form":"least","floor":"5000000","viewer":req["viewer"],"payments":[row(2, 5), row(1, 4)]});
        assert!(same(&req, &answer));
        let tx = json!(format!("0x{}", hex::encode([9; 32])));
        let url = link(&seed, &answer, &tx).unwrap();
        assert!(url.starts_with(PAGE) && url[PAGE.len()..].bytes().all(|c| c.is_ascii_alphanumeric() || b"-_".contains(&c)));
        // Independent reference: made outside this program, and read by the reader's page in its own tests.
        assert_eq!(&url[PAGE.len()..], concat!(
            "AQIqx8Hiwp-v2L6BeLx6vyI3NDP_EiEAsOtQb1ikeybGnwkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJCQkJAg",
            "ICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIABQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAAQ"
        ));
        assert!(link(&Zeroizing::new([8; 32]), &answer, &tx).is_none());
        assert!(link(&seed, &answer, &Value::Null).is_none());
        for (key, value) in [("viewer", json!(format!("0x{}", "11".repeat(20)))), ("floor", json!("5000001")), ("form", json!("total")),
            ("kind", json!("shield")), ("payments", json!([row(2, 5)])), ("payments", json!([row(2, 5), row(3, 4)]))] {
            let old = answer[key].take();
            answer[key] = value;
            assert!(!same(&req, &answer), "{key}");
            answer[key] = old;
        }
        for amount in ["", "0", "-1", "1e3", "1.1234567", "99999999999999999999"] {
            assert!(request(&seed, &mut json!({"form":"least","amount":amount,"events":[row(1, 4)]})).is_err());
        }
    }
    #[test]
    fn text_encoding_matches_the_url_alphabet() {
        for (raw, text) in [(&b"f"[..], "Zg"), (b"fo", "Zm8"), (b"foo", "Zm9v"), (&[251, 255, 254], "-__-")] {
            assert_eq!(base64(raw), text);
        }
    }
}
