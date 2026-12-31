//! Legacy QW97ML01 wallets use 32 bytes of ML-DSA entropy. Encode those exact
//! bytes with a BIP-39 checksum. No BIP-32 derivation or passphrase is applied.
use super::vault::{Result, Secret};
use bip39::{Language, Mnemonic};
use serde_json::Value;
use zeroize::Zeroizing;

const INVALID: &str = "Check all 24 English words and their order.";

pub fn words(seed: &Secret) -> Result<Value> {
    let phrase = Mnemonic::from_entropy(seed.as_ref()).map_err(|_| INVALID)?;
    Ok(Value::Array(
        phrase
            .words()
            .map(|w| Value::String(w.to_owned()))
            .collect(),
    ))
}

pub fn parse(req: &mut Value) -> Result<Secret> {
    let Value::String(raw) = req["phrase"].take() else {
        return Err(INVALID);
    };
    let mut text = Zeroizing::new(raw);
    if !text.is_ascii() || text.len() > 512 || text.split_whitespace().count() != 24 {
        return Err(INVALID);
    }
    text.make_ascii_lowercase();
    let phrase = Mnemonic::parse_in_normalized(Language::English, &text).map_err(|_| INVALID)?;
    let (entropy, n) = phrase.to_entropy_array();
    let bytes = Zeroizing::new(entropy);
    if n != 32 {
        return Err(INVALID);
    }
    let mut seed = Zeroizing::new([0; 32]);
    seed.copy_from_slice(&bytes[..32]);
    Ok(seed)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vault;
    use serde_json::json;
    #[test]
    fn bip39_256_bit_known_vector_and_invalid_input() {
        let zero = Zeroizing::new([0; 32]);
        let vector = "abandon ".repeat(23) + "art";
        let encoded = words(&zero).unwrap();
        assert!(encoded == json!(vector.split_whitespace().collect::<Vec<_>>()));
        assert!(*parse(&mut json!({"phrase":vector})).unwrap() == *zero);
        for bad in [
            "abandon ".repeat(24),
            "abandon ".repeat(11) + "about",
            "wallet ".repeat(23) + "xyz",
            "abandon ".repeat(25),
        ] {
            assert!(parse(&mut json!({"phrase":bad})).is_err());
        }
    }
    #[test]
    fn same_pq_owner_signature_and_address() {
        let seed = Zeroizing::new(vault::random().unwrap());
        let phrase = Mnemonic::from_entropy(seed.as_ref()).unwrap();
        let restored = parse(&mut json!({"phrase":phrase.to_string().to_uppercase()})).unwrap();
        assert!(vault::public_key(&seed) == vault::public_key(&restored));
        assert_eq!(
            vault::predict(&vault::key_hash(&seed)),
            vault::predict(&vault::key_hash(&restored))
        );
        assert_eq!(vault::check(&restored).unwrap(), 3309);
    }
}
