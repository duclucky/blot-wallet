//! Offline address and request codec. No URL resolution or automatic payment.
use qrcodegen::{QrCode, QrCodeEcc};
use serde_json::{Value, json};
use std::io::Read;

const PREFIX: &str = "quantum:97:cUSDCMock:";
const INVALID: &str = "Use one payment request or BSC address on testnet 97.";
const LIMIT: u64 = 4 * 1024 * 1024;

pub fn canonical(address: &str, own: &str) -> Result<String, &'static str> {
    if !crate::payments::valid_recipient(address, own) {
        return Err("Check address, checksum and recipient.");
    }
    Ok(crate::vault::checksum(
        &hex::decode(&address[2..]).map_err(|_| INVALID)?,
    ))
}

fn units(value: &str) -> Result<u64, &'static str> {
    if value.is_empty() || value.starts_with('0') || !value.bytes().all(|b| b.is_ascii_digit()) {
        return Err(INVALID);
    }
    value.parse().map_err(|_| INVALID)
}

pub fn encode(address: &str, amount: Option<&str>) -> Result<Vec<String>, &'static str> {
    let checked = canonical(address, "")?;
    let payload = match amount {
        None => checked,
        Some(n) => format!("{PREFIX}{checked}:{}", units(n)?),
    };
    let code = QrCode::encode_text(&payload, QrCodeEcc::Medium).map_err(|_| INVALID)?;
    Ok((0..code.size())
        .map(|y| {
            (0..code.size())
                .map(|x| if code.get_module(x, y) { '1' } else { '0' })
                .collect()
        })
        .collect())
}
fn parse(payload: &[u8]) -> Result<Value, &'static str> {
    let text = std::str::from_utf8(payload).map_err(|_| INVALID)?;
    if let Some(s) = text.strip_prefix(PREFIX) {
        let (to, n) = s.split_once(':').ok_or(INVALID)?;
        let addr = canonical(to, "")?;
        if addr != to {
            return Err(INVALID);
        }
        Ok(json!({"address":addr,"units":units(n)?.to_string()}))
    } else {
        Ok(json!({"address":canonical(text,"")?}))
    }
}

fn decode(bytes: &[u8]) -> Result<Value, &'static str> {
    if bytes.len() as u64 > LIMIT {
        return Err(INVALID);
    }
    let mut decoder = png::Decoder::new(bytes);
    decoder.set_limits(png::Limits {
        bytes: 32 * 1024 * 1024,
    });
    decoder.set_transformations(png::Transformations::normalize_to_color8());
    let mut reader = decoder.read_info().map_err(|_| INVALID)?;
    let info = reader.info();
    if info.animation_control.is_some()
        || !(64..=2048).contains(&info.width)
        || !(64..=2048).contains(&info.height)
    {
        return Err(INVALID);
    }
    let mut raw = vec![0; reader.output_buffer_size()];
    let frame = reader.next_frame(&mut raw).map_err(|_| INVALID)?;
    let gray: Vec<u8> = raw[..frame.buffer_size()]
        .chunks_exact(frame.color_type.samples())
        .map(|p| {
            let (l, a) = match p {
                [l] => (*l, 255),
                [l, a] => (*l, *a),
                [r, g, b, ..] => (
                    ((u16::from(*r) * 77 + u16::from(*g) * 150 + u16::from(*b) * 29) >> 8) as u8,
                    p.get(3).copied().unwrap_or(255),
                ),
                _ => (255, 255),
            };
            255 - ((255 - u16::from(l)) * u16::from(a) / 255) as u8
        })
        .collect();
    let mut scanner = quircs::Quirc::default();
    let mut codes = scanner.identify(frame.width as usize, frame.height as usize, &gray);
    let first = codes.next().ok_or(INVALID)?.map_err(|_| INVALID)?;
    if codes.next().is_some() {
        return Err(INVALID);
    }
    parse(&first.decode().map_err(|_| INVALID)?.payload)
}

pub fn read_png() {
    let mut data = Vec::new();
    if std::io::stdin()
        .take(LIMIT + 1)
        .read_to_end(&mut data)
        .is_ok()
        && let Ok(value) = decode(&data)
    {
        println!("{value}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const TO: &str = "0x1F7EAFfA7c35FE48043bA3969aa7Ab2E62693dC1";
    #[test]
    fn strict_request() {
        assert_eq!(parse(TO.as_bytes()).unwrap()["address"], TO);
        assert_eq!(
            parse(format!("{PREFIX}{TO}:10000").as_bytes()).unwrap()["units"],
            "10000"
        );
        for n in [
            "",
            "0",
            "01",
            "+1",
            "3:2",
            "1.0",
            "-1",
            "18446744073709551616",
        ] {
            assert!(encode(TO, Some(n)).is_err());
            assert!(parse(format!("{PREFIX}{TO}:{n}").as_bytes()).is_err());
        }
        for bad in [
            "https://example.org/",
            "quantum:56:cUSDCMock:",
            "quantum:97:BNB:",
            "ethereum:",
        ] {
            assert!(parse(format!("{bad}{TO}:1").as_bytes()).is_err());
        }
        assert!(canonical(TO, TO).is_err());
        assert!(parse(b"0x0000000000000000000000000000000000000000").is_err());
        assert!(decode(b"broken").is_err());
    }
    #[test]
    fn actual_pixels() {
        let qr = encode(TO, Some("10000")).unwrap();
        let width = (qr.len() + 8) * 6;
        for copies in [1, 2] {
            let mut img = vec![255u8; width * width * copies];
            for y in 0..width {
                for x in 0..width * copies {
                    let a = x % width / 6;
                    let b = y / 6;
                    if a >= 4
                        && b >= 4
                        && a < qr.len() + 4
                        && b < qr.len() + 4
                        && qr[b - 4].as_bytes()[a - 4] == b'1'
                    {
                        img[y * width * copies + x] = 0;
                    }
                }
            }
            let mut bytes = vec![];
            let mut encoder = png::Encoder::new(&mut bytes, (width * copies) as u32, width as u32);
            encoder.set_color(png::ColorType::Grayscale);
            encoder
                .write_header()
                .unwrap()
                .write_image_data(&img)
                .unwrap();
            if copies == 1 {
                assert_eq!(decode(&bytes).unwrap()["address"], TO);
            } else {
                assert!(decode(&bytes).is_err());
            }
        }
    }
}
