mod activity;
mod authorize;
mod payments;
mod proof;
mod recovery;
mod requests;
mod runtime;
mod vault;
use serde::Serialize;
use serde_json::{Value, json};
use std::io::{BufRead, Write};
use std::{
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, Instant},
};

use vault::{Result, Secret};
use zeroize::{Zeroize, Zeroizing};
struct Identity {
    seed: Secret,
    sealed: Vec<u8>,
    started: Instant,
}
#[derive(Default)]
struct Session(Mutex<Option<Identity>>);
impl Session {
    // Authenticate against the exact encrypted file that unlocked this session.
    // The UI cannot substitute another path or a new password for verification.
    fn reauthenticate(&self, password: &str) -> Result<()> {
        let mut state = self.0.lock().map_err(|_| "Session unavailable.")?;
        let id = state.as_ref().ok_or("Wallet locked.")?;
        if id.started.elapsed() >= Duration::from_secs(300) {
            *state = None;
            return Err("Wallet locked.");
        }
        let restored =
            vault::unlock(&id.sealed, password).map_err(|_| "Incorrect current password.")?;
        if vault::key_hash(&restored) != vault::key_hash(&id.seed) {
            return Err("Wallet identity mismatch.");
        }
        Ok(())
    }
    // Background work may use the remaining lease but must never extend it.
    fn read_lease(&self) -> Result<Instant> {
        self.0.lock().map_err(|_| "Session unavailable.")?
            .as_ref().filter(|id| id.started.elapsed() < Duration::from_secs(300))
            .map(|id| id.started).ok_or("Wallet locked.")
    }
    fn begin_payment(&self) -> Result<Instant> {
        let mut state = self.0.lock().map_err(|_| "Session unavailable.")?;
        let id = state
            .as_mut()
            .filter(|i| i.started.elapsed() < Duration::from_secs(300))
            .ok_or("Wallet locked.")?;
        id.started = Instant::now();
        Ok(id.started)
    }
    fn bound<T>(&self, start: Instant, f: impl FnOnce(&Secret) -> Result<T>) -> Result<T> {
        let state = self.0.lock().map_err(|_| "Session unavailable.")?;
        let id = state
            .as_ref()
            .filter(|i| i.started == start && i.started.elapsed() < Duration::from_secs(300))
            .ok_or("Wallet locked or changed.")?;
        f(&id.seed)
    }
    fn close(&self) {
        if let Ok(mut g) = self.0.lock() {
            *g = None
        }
    }
    fn current<T>(&self, f: impl FnOnce(&Secret) -> Result<T>) -> Result<T> {
        let mut g = self.0.lock().map_err(|_| "Session unavailable.")?;
        if g.as_ref()
            .is_some_and(|i| i.started.elapsed() >= Duration::from_secs(300))
        {
            *g = None;
        }
        let key = g
            .as_ref()
            .ok_or("Wallet locked. Open the encrypted file again.")?;
        f(&key.seed)
    }
}
#[derive(Serialize)]
struct Public {
    address: String,
    owner: String,
    qr: Vec<String>,
}
fn display(seed: &Secret) -> Result<Public> {
    let owner = vault::key_hash(seed);
    let address = vault::predict(&owner);
    let qr = requests::encode(&address, None)?;
    Ok(Public {
        address,
        owner: format!("0x{}", hex::encode(owner)),
        qr,
    })
}
fn persist(seed: &Secret, pw: &str, path: &Path) -> Result<Vec<u8>> {
    let data = vault::seal(seed, pw)?;
    vault::save_new(path, &data)?;
    let restored = vault::unlock(&vault::read(path)?, pw)?;
    if vault::key_hash(seed) != vault::key_hash(&restored) {
        return Err("Recovery check failed.");
    }
    Ok(data)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn removed_device_commands_are_unavailable() {
        let session = Session::default();
        let link = payments::Link::default();
        for cmd in ["device_auth", "device_bind", "device_open", "file_id"] {
            assert_eq!(
                handle(json!({"cmd":cmd}), &session, &link).unwrap_err(),
                "Unsupported request."
            );
        }
    }
    #[test]
    fn lock_and_reopen_refuses_old_pipe_even_for_same_account() {
        let state = Session(Mutex::new(Some(Identity {
            seed: Zeroizing::new([17; 32]),
            sealed: Vec::new(),
            started: Instant::now(),
        })));
        let lease = state.read_lease().unwrap();
        assert_eq!(state.read_lease().unwrap(), lease);
        let pending = state.begin_payment().unwrap();
        assert!(state.bound(pending, |_| Ok(())).is_ok());
        state.close();
        assert!(state.bound(pending, |_| Ok(())).is_err());
        *state.0.lock().unwrap() = Some(Identity {
            seed: Zeroizing::new([17; 32]),
            sealed: Vec::new(),
            started: pending + Duration::from_millis(1),
        });
        assert!(state.bound(pending, |_| Ok(())).is_err());
    }
    #[test]
    fn expired_session_releases_key_and_refuses_access() {
        let state = Session(Mutex::new(Some(Identity {
            seed: Zeroizing::new([17; 32]),
            sealed: Vec::new(),
            started: Instant::now() - Duration::from_secs(301),
        })));
        assert!(state.read_lease().is_err());
        assert!(state.current(|_| Ok(())).is_err());
        assert!(state.0.lock().unwrap().is_none());
    }
    #[test]
    fn sensitive_commands_require_the_open_file_password_before_io() {
        let seed = Zeroizing::new([23; 32]);
        let sealed = vault::seal(&seed, "correct-test-password").unwrap();
        let state = Session(Mutex::new(Some(Identity {
            seed,
            sealed,
            started: Instant::now(),
        })));
        let link = payments::Link::default();
        for cmd in [
            json!({"cmd":"payment","req":{"action":"withdraw","confirmed":true}}),
            json!({"cmd":"payment","req":{"action":"release","confirmed":true}}),
            json!({"cmd":"backup","password":"replacement-password"}),
            json!({"cmd":"payment","req":{"action":"submit","confirmed":true,"currentPassword":"correct-test-password"}}),
        ] {
            assert_eq!(
                handle(cmd, &state, &link).unwrap_err(),
                "Incorrect current password."
            );
        }
        assert!(state.reauthenticate("replacement-password").is_err());
        assert!(state.reauthenticate("correct-test-password").is_ok());
        state.close();
        assert!(state.reauthenticate("correct-test-password").is_err());
    }
}

#[link(name = "kernel32")]
unsafe extern "system" {
    fn GetDriveTypeW(root: *const u16) -> u32;
}
fn file(req: &Value) -> Result<PathBuf> {
    let name = req["file"].as_str().ok_or("Missing path.")?;
    let bytes = name.as_bytes();
    if bytes.len() < 5
        || !bytes[0].is_ascii_alphabetic()
        || bytes[1..3] != *b":\\"
        || name[3..].contains([':', '/', '\0'])
        || !name.to_ascii_lowercase().ends_with(".qwallet")
    {
        return Err("Choose a local .qwallet file.");
    }
    let drive: Vec<_> = name[..3].encode_utf16().chain(Some(0)).collect();
    if !matches!(unsafe { GetDriveTypeW(drive.as_ptr()) }, 2 | 3) {
        return Err("Use a local drive.");
    }
    let path = PathBuf::from(name);
    let mut dir = if path.exists() {
        Some(path.as_path())
    } else {
        path.parent()
    };
    use std::os::windows::fs::MetadataExt;
    while let Some(p) = dir {
        if std::fs::symlink_metadata(p)
            .map_err(|_| "Cannot validate this folder.")?
            .file_attributes()
            & 0x400
            != 0
        {
            return Err("Use a local folder without links or cloud placeholders.");
        }
        dir = p.parent();
    }
    Ok(path)
}
fn handle(
    mut req: Value,
    state: &Session,
    link: &payments::Link,
) -> std::result::Result<Value, String> {
    let current = Zeroizing::new(match req["currentPassword"].take() {
        Value::String(s) => s,
        _ => String::new(),
    });
    let mut secret = req["password"].take();
    let pw = Zeroizing::new(match &mut secret {
        Value::String(s) => std::mem::take(s),
        _ => String::new(),
    });
    match req["cmd"].as_str().ok_or("Missing command.")? {
        "recovery_words" => {
            state.reauthenticate(&current)?;
            state.current(recovery::words).map_err(Into::into)
        }
        "phrase_address" => {
            let seed = recovery::parse(&mut req)?;
            Ok(json!(vault::predict(&vault::key_hash(&seed))))
        }
        task @ ("new" | "open" | "restore_words") => {
            let path = file(&req)?;
            let (key, sealed) = if task == "new" || task == "restore_words" {
                let key = if task == "new" {
                    Zeroizing::new(vault::random()?)
                } else {
                    let seed = recovery::parse(&mut req)?;
                    if req["expected"] != vault::predict(&vault::key_hash(&seed)) {
                        return Err("Check the recovery address again.".into());
                    }
                    seed
                };
                let sealed = persist(&key, &pw, &path)?;
                (key, sealed)
            } else {
                let sealed = vault::read(&path)?;
                (vault::unlock(&sealed, &pw)?, sealed)
            };
            let info = display(&key)?;
            vault::check(&key)?;
            let mut public = json!(info);
            public["assetAttention"]=json!(runtime::folder().ok().and_then(|dir|
                activity::needs_attention(&dir.join("journal"),&info.address,&activity::key(&key))).unwrap_or(true));
            link.disconnect();
            *state.0.lock().map_err(|_| "Session unavailable.")? = Some(Identity {
                seed: key,
                sealed,
                started: Instant::now(),
            });
            Ok(public)
        }
        "backup" => {
            state.reauthenticate(&current)?;
            let path = file(&req)?;
            state.current(|key| persist(key, &pw, &path))?;
            Ok(json!(true))
        }
        "recipient" => {
            let own = state.current(|s| Ok(vault::predict(&vault::key_hash(s))))?;
            let address = req["address"].as_str().ok_or("Missing address.")?;
            Ok(json!(requests::canonical(address, &own)?))
        }
        "request_qr" => {
            let own = state.current(|s| Ok(vault::predict(&vault::key_hash(s))))?;
            Ok(json!(requests::encode(
                &own,
                Some(req["units"].as_str().ok_or("Missing amount.")?)
            )?))
        }
        "verify_key" => Ok(json!(state.current(vault::check)?)),
        "activity" => {
            let (account, key) =
                state.current(|s| Ok((vault::predict(&vault::key_hash(s)), activity::key(s))))?;
            activity::recent(&runtime::folder()?.join("journal"), &account, &key)
        }
        "proof_link" => Ok(json!(state.current(|seed| proof::link(seed, &req["row"], &req["row"]["hash"]).ok_or("This proof link cannot be rebuilt."))?)),
        "observe" => payments::observe(state, link, &req),
        "payment" => {
            if req["req"]["action"] == "assetSend" || req["req"]["action"] == "submit" || req["req"]["action"] == "activate" || req["req"]["action"] == "withdraw" || req["req"]["action"] == "release" {
                state.reauthenticate(&current)?;
            }
            drop(current);
            payments::payment(state, link, req["req"].take())
        }
        _ => Err("Unsupported request.".into()),
    }
}
fn main() {
    if std::env::args().nth(1).as_deref() == Some("--read-qr") {
        requests::read_png();
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--watch") {
        if payments::watch().is_err() {
            std::process::exit(1)
        }
        return;
    }
    let state = std::sync::Arc::new(Session::default());
    let link = std::sync::Arc::new(payments::Link::default());
    let (tx, rx) = std::sync::mpsc::sync_channel::<Value>(1);
    let s = state.clone();
    let l = link.clone();
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(Duration::from_secs(2));
            if s.current(|_| Ok(())).is_err() {
                l.disconnect()
            }
        }
    });
    let s = state.clone();
    std::thread::spawn(move || {
        for req in rx {
            let mut response = match handle(req, &s, &link) {
                Ok(value) => {
                    let mut result = json!({});
                    result["ok"] = value;
                    result
                }
                Err(message) => json!({"error":message}),
            };
            let write = writeln!(std::io::stdout().lock(), "{response}");
            if let Some(words) = response.get_mut("ok").and_then(Value::as_array_mut) {
                for v in words {
                    if let Value::String(s) = v {
                        s.zeroize();
                    }
                }
            }
            if write.is_err() {
                break;
            }
        }
    });
    let mut input = std::io::stdin().lock();
    loop {
        let mut line = Zeroizing::new(String::new());
        if !matches!(input.read_line(&mut line),Ok(n) if n>0 && n<=16384) {
            break;
        }
        let Ok(mut req) = serde_json::from_str::<Value>(&line) else {
            break;
        };
        drop(line);
        if !req.is_object() {
            break;
        }
        if req.get("password").is_none() {
            req["password"] = Value::Null;
        }
        if tx.send(req).is_err() {
            break;
        }
    }
    state.close();
}
