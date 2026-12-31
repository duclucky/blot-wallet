use sha3::{Digest, Sha3_256};
use std::{fs, path::Path};
// Embed the hash of every worker file. The core refuses to start a changed one.
fn collect(root: &Path, p: &Path, files: &mut Vec<String>) {
    for e in fs::read_dir(p).unwrap() {
        let path = e.unwrap().path();
        if path.is_dir() {
            collect(root, &path, files)
        } else {
            let name = path.strip_prefix(root).unwrap().to_str().unwrap().replace('\\', "/");
            println!("cargo:rerun-if-changed={}", path.display());
            let digest = Sha3_256::digest(fs::read(&path).unwrap());
            files.push(format!("({:?},\"{:x}\"),", name, digest));
        }
    }
}
fn main() {
    let root = Path::new("../out/bin");
    println!("cargo:rerun-if-changed={}", root.display());
    let mut files = Vec::new();
    collect(root, root, &mut files);
    files.sort();
    assert!(files.len() > 100, "Run build/build.mjs first to stage the workers");
    fs::write(
        Path::new(&std::env::var("OUT_DIR").unwrap()).join("manifest.rs"),
        format!("&[{}]", files.join("\n")),
    )
    .unwrap();
}
