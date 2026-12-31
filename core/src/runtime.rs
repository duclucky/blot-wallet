//! Native runtime only. No Windows gas key access.
use sha3::{Digest, Sha3_256};
use std::{fs,os::windows::process::CommandExt,path::{Path,PathBuf},process::{Command,Stdio}};
pub fn folder() -> Result<PathBuf, String> {
    let root = PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or("User profile unavailable")?)
        .join("QuantumWallet97");
    if !root.is_absolute() {
        return Err("Missing user profile".into());
    }
    fs::create_dir_all(root.join("journal")).map_err(|_| "Local storage unavailable")?;
    Ok(root)
}
pub fn runtime() -> Result<PathBuf, String> {
    let root = std::env::current_exe()
        .map_err(|_| "Application missing")?
        .parent()
        .ok_or("Installation missing")?
        .join("bin");
    let manifest: &[(&str, &str)] = include!(concat!(env!("OUT_DIR"), "/manifest.rs"));
    for (name, digest) in manifest {
        let data =
            fs::read(root.join(name)).map_err(|_| "Runtime missing. Reinstall Blot.")?;
        if hex::encode(Sha3_256::digest(data)) != *digest {
            return Err("Runtime changed. Reinstall Blot.".into());
        }
    }
    // Nothing else may sit next to the worker: Windows loads libraries from there.
    let count = listed(&root, &root, manifest).ok_or("Unknown file in the app folder. Reinstall Blot.")?;
    if count != manifest.len() {
        return Err("Runtime changed. Reinstall Blot.".into());
    }
    Ok(root)
}
fn listed(root: &Path, dir: &Path, manifest: &[(&str, &str)]) -> Option<usize> {
    let mut count = 0;
    for entry in fs::read_dir(dir).ok()? {
        let path = entry.ok()?.path();
        if path.is_dir() {
            count += listed(root, &path, manifest)?;
        } else {
            let name = path.strip_prefix(root).ok()?.to_str()?.replace('\\', "/");
            manifest.iter().find(|(known, _)| known.eq_ignore_ascii_case(&name))?;
            count += 1;
        }
    }
    Some(count)
}
#[cfg(test)]
mod tests {
    #[test]
    fn an_unlisted_file_stops_the_runtime() {
        let dir = std::env::temp_dir().join(format!("qw-runtime-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("public")).unwrap();
        std::fs::write(dir.join("node.exe"), b"x").unwrap();
        std::fs::write(dir.join("public").join("part"), b"x").unwrap();
        let known = [("node.exe", ""), ("public/part", "")];
        assert_eq!(super::listed(&dir, &dir, &known), Some(2));
        std::fs::write(dir.join("version.dll"), b"x").unwrap();
        assert_eq!(super::listed(&dir, &dir, &known), None);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
pub fn command(bin: &std::path::Path) -> Command {
    let mut cmd = Command::new(bin.join("node.exe"));
    cmd.current_dir(bin).creation_flags(0x08000000).env_clear();
    for k in ["SystemRoot", "TEMP", "TMP"] {
        if let Some(v) = std::env::var_os(k) {
            cmd.env(k, v);
        }
    }
    cmd.stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    cmd
}
