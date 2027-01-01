//! Read authenticated v2 records and legacy public records. Check inclusion separately.




use chacha20poly1305::{
    ChaCha20Poly1305, KeyInit,
    aead::{Aead, Payload},
};
use sha3::{Digest, Sha3_256};
use zeroize::Zeroizing;
pub fn key(seed: &crate::vault::Secret) -> Zeroizing<[u8; 32]> {
    Zeroizing::new(
        Sha3_256::new()
            .chain_update(b"QuantumWallet97/journal/v2")
            .chain_update(&seed[..])
            .finalize()
            .into(),
    )
}
use serde_json::{Value, json};
use std::{collections::BTreeSet, fs, io::Read, os::windows::fs::MetadataExt, path::Path};

// A proof of ten payments is the longest record.
const LIMIT: u64 = 16384;
fn hex_field(v: &Value, digits: usize) -> Option<&str> {
    let s = v.as_str()?.strip_prefix("0x")?;
    (s.len() == digits && s.bytes().all(|c| c.is_ascii_hexdigit())).then_some(v.as_str()?)
}
fn read(path: &Path) -> Option<Value> {
    let m = fs::symlink_metadata(path).ok()?;
    if !m.is_file() || m.file_attributes() & 0x400 != 0 || m.len() > LIMIT {
        return None;
    }
    let mut bytes = Vec::new();
    fs::File::open(path)
        .ok()?
        .take(LIMIT + 1)
        .read_to_end(&mut bytes)
        .ok()?;
    if bytes.len() as u64 > LIMIT {
        return None;
    }
    serde_json::from_slice(&bytes).ok()
}
fn entry(op: &Value, receipt: Option<Value>, sender: &str, n: u64) -> Option<Value> {
    let expected_nonce = n.to_string();
    if op["sender"] != sender || op["nonce"].as_str() != Some(expected_nonce.as_str()) {
        return None;
    }
    let to = hex_field(&op["to"], 40)?;
    let op_hash = hex_field(&op["hash"], 64)?;
    let hash = if op["bundled"] == true {
        receipt.as_ref().filter(|r|r["digest"]==op_hash).and_then(|r|hex_field(&r["hash"],64)).unwrap_or(op_hash)
    }else{op_hash};
    let block = receipt.as_ref()
        .filter(|r| r["hash"] == hash)
        .and_then(|r| r["block"].as_u64())
        .filter(|&b| b > 0);
    let mut row = json!({"to":to, "hash":hash, "nonce":n.to_string(), "block":block});
    // The nonce is spent but nothing moved. Never show this as a saved payment.
    if receipt.as_ref().is_some_and(|r| r["digest"] == op_hash && r["failed"] == true) {
        row["failed"] = json!(true);
    }
    Some(row)
}
fn private(path: &Path, name: &str, key: &[u8; 32]) -> Option<Value> {
    let doc = read(path)?;
    if doc["version"] != 2 {
        return None;
    }
    let b = hex::decode(doc["body"].as_str()?).ok()?;
    if b.len() < 28 {
        return None;
    }
    let codec = ChaCha20Poly1305::new(key.into());
    let plain = Zeroizing::new(
        codec
            .decrypt(
                (&b[..12]).into(),
                Payload {
                    msg: &b[12..],
                    aad: name.as_bytes(),
                },
            )
            .ok()?,
    );
    serde_json::from_slice(&plain).ok()
}
pub fn saved_burn(root:&Path, account:&str, key:&[u8;32], review:&Value, receipt:&Value)->bool {
    let Some(n)=review["nonce"].as_str().and_then(|s|s.parse::<u64>().ok()) else{return false};
    let tag=hex::encode(Sha3_256::digest(key));
    let load=|suffix:&str|private(&root.join(format!("assets-{tag}-{n}{suffix}.json")),
        &format!("asset-{account}-{n}{suffix}"),key);
    let Some(op)=load("") else{return false};
    op["sender"]==account && op["nonce"]==review["nonce"] && op["ownerOnly"]==review["ownerOnly"] && op["priority"]==review["priority"] &&
    op["kind"]=="unshield" && op["digest"]==review["digest"] && op["hash"]==op["digest"] &&
    op["handle"]==review["handle"] && op["units"]==review["units"] &&
    load("-receipt").as_ref()==Some(receipt)
}
pub fn recent(root: &Path, account: &str, key: &[u8; 32]) -> Result<Value, String> {
    const ERR: &str = "Cannot read local activity.";
    if fs::symlink_metadata(root)
        .map_err(|_| ERR)?
        .file_attributes()
        & 0x400
        != 0
    {
        return Err(ERR.into());
    }
    let prefix = format!("op-{account}-");
    let tag = format!("v2-{}-", hex::encode(Sha3_256::digest(key)));
    let mut ids = BTreeSet::new();
    for item in fs::read_dir(root).map_err(|_| ERR)? {
        let name = item.map_err(|_| ERR)?.file_name();
        let Some(s) = name
            .to_str()
            .and_then(|s| s.strip_prefix(&prefix).or_else(|| s.strip_prefix(&tag)))
            .and_then(|s| s.strip_suffix(".json"))
        else {
            continue;
        };
        if let Ok(n) = s.parse::<u64>()
            && n.to_string() == s
        {
            ids.insert(n);
            if ids.len() > 20 {
                ids.pop_first();
            }
        }
    }
    let mut rows = Vec::new();
    for n in ids.into_iter().rev() {
        let get = |suffix: &str| {
            let file = root.join(format!("{tag}{n}{suffix}.json"));
            let name = format!("{prefix}{n}{suffix}");
            if file.exists() {
                private(&file, &name, key)
            } else {
                read(&root.join(format!("{name}.json")))
            }
        };
        let receipt = get("-receipt");
        // Records from before the encrypted journal count only as a closed pair.
        if receipt.is_none() && !root.join(format!("{tag}{n}.json")).exists() {
            continue;
        }
        let op = get("").ok_or(ERR)?;
        rows.push(entry(&op, receipt, account, n).ok_or(ERR)?);
    }
    Ok(Value::Array(rows))
}
#[test]
fn limits_public_fields_and_never_trusts_an_unrelated_receipt() {
    let to = format!("0x{}", "b".repeat(40));
    let hash = format!("0x{}", "a".repeat(64));
    let op = json!({"sender":"me","nonce":"3","to":to,"hash":hash,"units":"123","input":"private"});
    assert!(entry(&op, None, "other", 3).is_none());
    assert!(entry(&op, None, "me", 4).is_none());
    let mut numeric = op.clone();
    numeric["nonce"] = json!(3);
    assert!(entry(&numeric, None, "me", 3).is_none());
    let row = entry(&op, Some(json!({"hash":"other","block":5})), "me", 3).unwrap();
    assert_eq!(row, json!({"to":to,"nonce":"3","hash":hash,"block":null}));
    assert_eq!(
        entry(&op, Some(json!({"hash":hash,"block":9})), "me", 3).unwrap()["block"],
        9
    );
}

#[test]
fn bind_fee_receipt_to_operation() {
    let digest = format!("0x{}", "d".repeat(64));
    let hash = format!("0x{}", "a".repeat(64));
    let op = json!({"bundled":true,"nonce":"3","sender":"me","to":format!("0x{}", "b".repeat(40)),"hash":digest});
    let mut rc = json!({"hash":hash,"digest":digest,"block":22});
    assert_eq!(entry(&op,Some(rc.clone()),"me",3).unwrap()["hash"],hash);
    rc["failed"]=json!(true);
    assert_eq!(entry(&op,Some(rc.clone()),"me",3).unwrap()["failed"],true);
    rc["digest"]=json!("unrelated");
    assert!(entry(&op,Some(rc.clone()),"me",3).unwrap().get("failed").is_none());
    assert!(entry(&op,Some(rc),"me",3).unwrap()["block"].is_null());
}

// Local discovery only. Never use this hint to authorize a signature.
pub fn needs_attention(root:&Path,account:&str,key:&[u8;32])->Option<bool>{
    if !root.exists(){return Some(false)}
    if fs::symlink_metadata(root).ok()?.file_attributes() & 0x400 != 0 {return None}
    let tag=format!("assets-{}-",hex::encode(Sha3_256::digest(key)));
    let mut open=BTreeSet::new();
    let mut paid=BTreeSet::new();
    for item in fs::read_dir(root).ok()?{
        let name=item.ok()?.file_name();
        let Some(n)=name.to_str()?.strip_prefix(&tag).and_then(|s|s.strip_suffix(".json")).and_then(|s|s.parse::<u64>().ok()) else{continue};
        let load=|suffix:&str|private(&root.join(format!("{tag}{n}{suffix}.json")),
            &format!("asset-{account}-{n}{suffix}"),key);
        let op=load("")?;
        if op["sender"]!=account || op["nonce"].as_str().and_then(|v|v.parse::<u64>().ok())!=Some(n){return None}
        let Some(receipt)=load("-receipt") else{return Some(true)};
        if receipt["digest"]!=op["digest"] {return None}
        if receipt["failed"]==true {continue}
        let owner=op["ownerOnly"]==true;
        if op["kind"]=="unshield"{
            let id=receipt["requestId"].as_str()?.to_owned();
            if !load("-payout").is_some_and(|r|r["handle"]==id && r["to"]==account && (r["ownerOnly"]==true)==owner) {
                open.insert((owner,id));
            }
        }else if op["kind"]=="finalize" && receipt["failed"]!=true{
            paid.insert((owner,op["handle"].as_str()?.to_owned()));
        }
    }
    Some(!open.is_subset(&paid))
}
