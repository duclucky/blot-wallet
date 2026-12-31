use argon2::{Algorithm, Argon2, Params, Version};
use chacha20poly1305::{
    XChaCha20Poly1305, XNonce,
    aead::{Aead, KeyInit, Payload},
};
use ml_dsa::{Keypair, MlDsa65, Signature, Signer, SigningKey, Verifier};
use sha3::{Digest, Keccak256};
use std::{
    fs::{File, OpenOptions},
    io::{Read, Write},
    path::Path,
};
use zeroize::Zeroizing;

pub const FACTORY: &str = "58976edAe66B251557E9537F4C915f4afaCbA54c";
const IMPLEMENTATION: &str = "61309e0650427CE2e2085f5C52Bf7BbeaF2AB582";
const MAGIC: &[u8; 8] = b"QW97ML01";
const SIZE: usize = 8 + 16 + 24 + 48;
const INVALID: &str = "Wrong password or damaged backup.";
pub type Result<T> = std::result::Result<T, &'static str>;
pub type Secret = Zeroizing<[u8; 32]>;
pub fn random<const N: usize>() -> Result<[u8; N]> {
    let mut buf = [0; N];
    getrandom::fill(&mut buf).map_err(|_| "System randomness unavailable.")?;
    Ok(buf)
}
pub(crate) fn password_key(password: &str, salt: &[u8]) -> Result<Secret> {
    if password.trim().chars().count() < 12 || password.len() > 512 {
        return Err("Use at least 12 characters and at most 512 bytes.");
    }
    let params = Params::new(65536, 3, 1, Some(32)).map_err(|_| INVALID)?;
    let mut key = Zeroizing::new([0; 32]);
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(password.as_bytes(), salt, key.as_mut())
        .map_err(|_| "Password processing failed.")?;
    Ok(key)
}
pub fn seal(seed: &Secret, password: &str) -> Result<Vec<u8>> {
    let salt = random::<16>()?;
    let nonce = random::<24>()?;
    let key = password_key(password, &salt)?;
    let bytes = XChaCha20Poly1305::new((&*key).into())
        .encrypt(
            XNonce::from_slice(&nonce),
            Payload {
                msg: seed.as_ref(),
                aad: MAGIC,
            },
        )
        .map_err(|_| "Backup encryption failed.")?;
    Ok([MAGIC.as_slice(), &salt, &nonce, &bytes].concat())
}
pub fn unlock(blob: &[u8], password: &str) -> Result<Secret> {
    if blob.len() != SIZE || !blob.starts_with(MAGIC) {
        return Err("Invalid wallet file.");
    }
    let key = password_key(password, &blob[8..24])?;
    unlock_with_key(blob, &key)
}
pub(crate) fn unlock_with_key(blob: &[u8], key: &Secret) -> Result<Secret> {
    if blob.len() != SIZE || !blob.starts_with(MAGIC) {
        return Err(INVALID);
    }
    let clear = Zeroizing::new(
        XChaCha20Poly1305::new((&**key).into())
            .decrypt(
                XNonce::from_slice(&blob[24..48]),
                Payload {
                    msg: &blob[48..],
                    aad: MAGIC,
                },
            )
            .map_err(|_| INVALID)?,
    );
    let mut seed = Zeroizing::new([0; 32]);
    if clear.len() != 32 {
        return Err(INVALID);
    }
    seed.copy_from_slice(&clear);
    Ok(seed)
}
pub fn read(path: &Path) -> Result<Vec<u8>> {
    let mut buf = Vec::new();
    let file = File::open(path).map_err(|_| "Could not open that wallet.")?;
    file.take((SIZE + 1) as u64)
        .read_to_end(&mut buf)
        .map_err(|_| INVALID)?;
    if buf.len() != SIZE {
        return Err("Invalid wallet file.");
    }
    Ok(buf)
}
pub fn save_new(path: &Path, blob: &[u8]) -> Result<()> {
    if blob.len() != SIZE {
        return Err(INVALID);
    }
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|_| "Choose a new writable file. Existing files are never replaced.")?;
    file.write_all(blob)
        .and_then(|_| file.sync_all())
        .map_err(|_| "Could not save the complete backup.")?;
    drop(file);
    if read(path)? != blob {
        return Err("Saved file did not pass verification.");
    }
    Ok(())
}
pub(crate) fn checksum(bytes: &[u8]) -> String {
    let addr = hex::encode(bytes);
    let hash = hex::encode(Keccak256::digest(addr.as_bytes()));
    let cased: String = addr
        .chars()
        .zip(hash.chars())
        .map(|(a, h)| if h >= '8' { a.to_ascii_uppercase() } else { a })
        .collect();
    format!("0x{cased}")
}
pub fn predict(hash: &[u8; 32]) -> String {
    // OpenZeppelin Clones with a 32-byte immutable argument and zero salt.
    let mut init = hex::decode(format!(
        "61004d3d81600a3d39f3363d3d373d3d3d363d73{IMPLEMENTATION}5af43d82803e903d91602b57fd5bf3"
    ))
    .unwrap();
    init.extend_from_slice(hash);
    let mut preimage = vec![0xff];
    preimage.extend(hex::decode(FACTORY).unwrap());
    preimage.extend([0; 32]);
    preimage.extend(Keccak256::digest(init));
    checksum(&Keccak256::digest(preimage)[12..])
}
fn signing_key(seed: &Secret) -> SigningKey<MlDsa65> {
    let raw = Zeroizing::new(ml_dsa::Seed::from(**seed));
    SigningKey::<MlDsa65>::from_seed(&raw)
}
pub fn public_key(seed: &Secret) -> String {
    format!(
        "0x{}",
        hex::encode(signing_key(seed).verifying_key().encode().as_slice())
    )
}
pub fn sign_digest(seed: &Secret, value: &[u8; 32]) -> Result<String> {
    let key = signing_key(seed);
    let sig: Signature<MlDsa65> = key.try_sign(value).map_err(|_| "Signing failed.")?;
    key.verifying_key()
        .verify(value, &sig)
        .map_err(|_| "Signature check failed.")?;
    Ok(format!("0x{}", hex::encode(sig.encode().as_slice())))
}
pub fn key_hash(seed: &Secret) -> [u8; 32] {
    let pk = signing_key(seed).verifying_key().encode();
    Keccak256::digest(pk.as_slice()).into()
}
pub fn check(seed: &Secret) -> Result<usize> {
    let key = signing_key(seed);
    let challenge = [
        b"Blot / local check only / 97 / ".as_slice(),
        &random::<32>()?,
    ]
    .concat();
    let sig: Signature<MlDsa65> = key.try_sign(&challenge).map_err(|_| "Signing failed.")?;
    key.verifying_key()
        .verify(&challenge, &sig)
        .map_err(|_| "Signature verification failed.")?;
    Ok(sig.encode().len())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    // The public demo account, which exists on BSC Testnet, and an account from the
    // seed of 32 nines. Separate JavaScript code gave the same two addresses.
    fn known_factory_accounts() {
        for (h, a) in [
            (
                "154cb137e1b543a1a854aaacb2ee5c61af059a9ad4032bd26a4d93fa0014799d",
                "0x1F7EAFfA7c35FE48043bA3969aa7Ab2E62693dC1",
            ),
            (
                "84666077c0916f3e17e052aabe84418ed88b2594c47b3dd79d834ce131892f7c",
                "0x5a27F9b02d47897cbC36704D196d438DB761a754",
            ),
        ] {
            assert_eq!(predict(&hex::decode(h).unwrap().try_into().unwrap()), a)
        }
    }
    #[test]
    fn noble_compatibility() {
        let seed = Zeroizing::new([0; 32]);
        assert_eq!(
            hex::encode(key_hash(&seed)),
            "e90891272552e9e56e85b512b5150f67f0a7060ab1b36dd1a32328aa9c1f76ed"
        );
        assert_eq!(check(&seed).unwrap(), 3309);
    }
    #[test]
    fn independent_restore_and_tamper_rejection() {
        let seed = Zeroizing::new(random().unwrap());
        let pw = "offline test only 0001";
        let mut data = seal(&seed, pw).unwrap();
        assert_ne!(data, seal(&seed, pw).unwrap());
        assert_eq!(key_hash(&seed), key_hash(&unlock(&data, pw).unwrap()));
        assert!(unlock(&data, "incorrect password").is_err());
        data[53] ^= 1;
        assert!(unlock(&data, pw).is_err());
        assert!(unlock(&data[..90], pw).is_err());
        assert!(seal(&seed, "short").is_err());
    }
    #[test]
    fn never_overwrite() {
        let path = std::env::temp_dir()
            .join(format!(
                "quantum-test-{}.qwallet",
                hex::encode(random::<16>().unwrap())
            ));
        save_new(&path, &[1; SIZE]).unwrap();
        assert!(save_new(&path, &[2; SIZE]).is_err());
        assert_eq!(read(&path).unwrap(), vec![1; SIZE]);
        std::fs::remove_file(path).unwrap();
    }
}
