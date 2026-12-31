//! Fixed BSC 97 signing policy. Only the pinned tokens, account and factory are eligible.
use crate::vault;
use serde_json::Value;
use sha3::{Digest, Keccak256};
type Word = [u8; 32];
#[cfg(test)]
pub const PM: &str = "0x7c562F28922582387feb51cfe4A4771A232BdB18";
pub const EP: &str = "4337084D9E255Ff0702461CF8895CE9E3b5Ff108";
pub const SELF_TOKEN: &str = "0x595437f3C7a8AAdd0579f955561917632077b185";
const TOKEN: &str = "bD875FBC6048461f703691793049Da082CeF9e78";
const VERIFY: &str = "5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478";
fn hash(bytes: impl AsRef<[u8]>) -> Word {
    Keccak256::digest(bytes).into()
}
fn word(n: u64) -> Word {
    let mut b = [0; 32];
    b[24..].copy_from_slice(&n.to_be_bytes());
    b
}
fn addr(a: &str) -> Option<Word> {
    let raw = hex::decode(a.strip_prefix("0x").unwrap_or(a)).ok()?;
    if raw.len() != 20 {
        return None;
    }
    let mut b = [0; 32];
    b[12..].copy_from_slice(&raw);
    Some(b)
}
fn bytes(v: &Value) -> Option<Vec<u8>> {
    hex::decode(v.as_str()?.strip_prefix("0x")?).ok()
}
fn blob(data: &[u8]) -> Vec<u8> {
    let mut b = word(data.len() as u64).to_vec();
    b.extend(data);
    b.resize(b.len().next_multiple_of(32), 0);
    b
}
fn call(abi: &str, data: &[u8]) -> Vec<u8> {
    [&hash(abi)[..4], data].concat()
}
fn typed(name: &str, contract: &str, body: &[u8]) -> Option<Word> {
    let domain=hash([hash("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),hash(name),hash("1"),word(97),addr(contract)?].concat());
    Some(hash([&[25u8, 1][..], &domain, &hash(body)].concat()))
}
pub fn permit(msg: &Value, account: &str, now: u64, owner_only: bool) -> Option<Word> {
    let sender = addr(account)?;
    let start = msg["start"].as_u64()?;
    let key = bytes(&msg["key"])?;
    let extra = bytes(&msg["extra"])?;
    if key.is_empty()
        || key.len() > 16384
        || extra.len() > 1024
        || start > now + 30
        || start + 86400 <= now
    {
        return None;
    }
    let ty = "UserDecryptRequestVerification(address userAddress,bytes publicKey,address[] allowedContracts,uint256 startTimestamp,uint256 durationSeconds,bytes extraData)";
    let content = hash(
        [
            hash(ty),
            sender,
            hash(key),
            hash(addr(if owner_only { SELF_TOKEN } else { TOKEN })?),
            word(start),
            word(86400),
            hash(extra),
        ]
        .concat(),
    );
    let nested = format!(
        "TypedDataSign(UserDecryptRequestVerification contents,string name,string version,uint256 chainId,address verifyingContract,bytes32 salt){ty}"
    );
    typed(
        "Decryption",
        VERIFY,
        &[
            hash(nested),
            content,
            hash("MLDSA65Account"),
            hash("1"),
            word(97),
            sender,
            word(0),
        ]
        .concat(),
    )
}
pub fn creation(owner: &Word) -> Vec<u8> {
    call("create(bytes32)", owner)
}
pub struct Operation {
    head: [Word; 9],
    #[cfg(test)]
    init: Vec<u8>,
    #[cfg(test)]
    data: Vec<u8>,
}
impl Operation {
    pub fn new(review: &Value, owner: Word, input: &Value) -> Option<Self> {
        let sender = addr(&vault::predict(&owner))?;
        let dest = addr(review["to"].as_str()?)?;
        let handle: Word = bytes(&input[0])?.try_into().ok()?;
        let proof = bytes(&input[1])?;
        if proof.is_empty() || proof.len() > 16384 {
            return None;
        }
        let pay = call(
            "confidentialTransfer(address,bytes32,bytes)",
            &[[dest, handle, word(96)].concat(), blob(&proof)].concat(),
        );
        Self::execute(review,owner,sender,TOKEN,pay)
    }
    // A withdrawal may only recover the surplus to the same active account.
    // No target, arbitrary bytes, value or gas configuration comes from the UI.
    pub fn withdrawal(review: &Value,owner:Word)->Option<Self>{
        let address=vault::predict(&owner);
        let sender=addr(&address)?;
        let amount=review["withdrawn"].as_str()?;
        let n=amount.parse::<u128>().ok()?;
        if n==0 || n.to_string()!=amount || review["sender"]!=address
            || review["chain"]!=97 || review["cap"]!="64000000000000"
            || review["deposit"]!=n.checked_add(64_000_000_000_000u128)?.to_string()
            || review["active"]!=true || !review["to"].is_null()
            || review["sponsored"]==true { return None; }
        let mut units=word(0);
        units[16..].copy_from_slice(&n.to_be_bytes());
        let data=call("withdrawTo(address,uint256)",&[sender,units].concat());
        let mut op=Self::execute(review,owner,sender,EP,data)?.self_paid(false);
        op.head[4]=word(120000);
        op.head[4][8..16].copy_from_slice(&320000u64.to_be_bytes());
        Some(op)
    }
    fn execute(review:&Value,owner:Word,sender:Word,target:&str,pay:Vec<u8>)->Option<Self>{
        Self::batch(review,owner,sender,vec![(addr(target)?,word(0),pay)])
    }
    pub fn asset(r:&Value,owner:Word)->Option<Self>{
        let me=vault::predict(&owner);
        let sender=addr(&me)?;
        let dest=r["to"].as_str()?;
        let owner_only = match r.get("ownerOnly") {
            None => false,
            Some(value) => value.as_bool()?,
        };
        if owner_only && !matches!(r["kind"].as_str(), Some("shield" | "unshield" | "finalize")) {
            return None;
        }
        let token=addr(if owner_only { SELF_TOKEN } else { TOKEN })?;
        let usd=addr("F468c93b4F9c5Fc72698d0674B7C5c61ceD124DC")?;
        let units=r["units"].as_str()?.parse::<u128>().ok()?;
        let kind=r["kind"].as_str()?;
        let active=r["active"].as_bool()?;
        let payout=owner_only && matches!(kind,"unshield"|"finalize");
        let cap=if payout {crate::payments::finish::CAP}else{"225000000000000"};
        if units==0 || r["units"]!=units.to_string() || r["chain"]!=97 || r["sender"]!=me ||
            r["cap"]!=cap || r["sponsored"]==true || (!active && r["nonce"]!="0") ||
            (kind!="bnb" && units>u64::MAX as u128) {return None}
        let zero=word(0);
        let mut n=zero;
        n[16..].copy_from_slice(&units.to_be_bytes());
        let calls=match kind {
            "bnb"|"usd" if crate::payments::valid_recipient(dest,&me) => {
                let to=addr(dest)?;
                if to[..30]==[0;30] {return None}
                if kind=="bnb"{vec![(to,n,vec![])]}
                else{vec![(usd,zero,call("transfer(address,uint256)",&[to,n].concat()))]}
            },
            // Free test tokens, made private in the same step. One fixed amount.
            "fund" if dest==me && units==100_000_000 =>vec![
                (usd,zero,call("mint(address,uint256)",&[sender,n].concat())),
                (usd,zero,call("approve(address,uint256)",&[token,n].concat())),
                (token,zero,call("wrap(address,uint256)",&[sender,n].concat()))],
            "shield" if dest==me =>vec![
                (usd,zero,call("approve(address,uint256)",&[token,n].concat())),
                (token,zero,call("wrap(address,uint256)",&[sender,n].concat()))],
            "unshield"|"finalize" if active && dest==me => {
                let id:Word=bytes(&r["handle"])?.try_into().ok()?;
                let proof=bytes(&r["proof"])?;
                if id==zero || proof.is_empty() || proof.len()>16384{return None}
                let data=if kind=="unshield"{
                    call("unwrap(address,address,bytes32,bytes)",&[[sender,sender,id,word(128)].concat(),blob(&proof)].concat())
                }else{
                    call("finalizeUnwrap(bytes32,uint64,bytes)",&[[id,n,word(96)].concat(),blob(&proof)].concat())
                };
                vec![(token,zero,data)]
            },
            _=>return None
        };
        let mut op=Self::batch(r,owner,sender,calls)?.self_paid(false);
        if payout {
            op.head[4]=word(1_300_000);
            op.head[4][8..16].copy_from_slice(&500000u64.to_be_bytes());
        }
        Some(op)
    }
    fn batch(review:&Value,owner:Word,sender:Word,calls:Vec<(Word,Word,Vec<u8>)>)->Option<Self>{
        let len=calls.len() as u64;
        let mut batch=[word(32),word(len)].concat();
        let mut body=Vec::new();
        for (to,amount,payload) in calls{
            batch.extend(word(32*len+body.len() as u64));
            body.extend([to,amount,word(96)].concat());
            body.extend(blob(&payload));
        }
        batch.extend(body);
        let mut mode = word(0);
        mode[0] = 1;
        let data = call(
            "execute(bytes32,bytes)",
            &[[mode, word(64)].concat(), blob(&batch)].concat(),
        );
        let init = if review["active"].as_bool()? {
            vec![]
        } else {
            [hex::decode(vault::FACTORY).ok()?, creation(&owner)].concat()
        };
        let mut limits = word(1550000);
        limits[8..16].copy_from_slice(&850000u64.to_be_bytes());
        let nonce = word(review["nonce"].as_str()?.parse().ok()?);
        Some(Self {
            head: [
                sender,
                nonce,
                hash(&init),
                hash(&data),
                limits,
                word(155000),
                word(0),
                hash([]),
                word(0),
            ],
            #[cfg(test)]
            init,
            #[cfg(test)]
            data,
        })
    }
    // Ends an unresolved payment. The same nonce means EntryPoint executes either
    // this no-op or the original, never both. No target, value or data from outside.
    pub fn cancel(details: &Value, owner: Word) -> Option<Self> {
        let raw = details["nonce"].as_str()?;
        let nonce = raw.parse::<u64>().ok()?;
        let active = details["active"].as_bool()?;
        if nonce.to_string() != raw || (!active && nonce != 0) {
            return None;
        }
        let mut op = Self::activate(owner)?.self_paid(true);
        // 20 percent above a payment, so a bundler accepts the replacement.
        op.head[6] = word(120000000);
        op.head[6][8..16].copy_from_slice(&120000000u64.to_be_bytes());
        op.head[1] = word(nonce);
        if active {
            op.head[2] = hash([]);
            #[cfg(test)]
            op.init.clear();
        }
        Some(op)
    }
    pub fn activate(owner: Word) -> Option<Self> {
        let init = [hex::decode(vault::FACTORY).ok()?, creation(&owner)].concat();
        let data = call("ownerKeyHash()", &[]);
        let mut limits = word(1550000);
        limits[8..16].copy_from_slice(&850000u64.to_be_bytes());
        Some(Self {
            head: [
                addr(&vault::predict(&owner))?,
                word(0),
                hash(&init),
                hash(&data),
                limits,
                word(155000),
                word(0),
                hash([]),
                word(0),
            ],
            #[cfg(test)]
            init,
            #[cfg(test)]
            data,
        })
    }
    #[cfg(test)]
    pub fn sponsored(mut self, until: u64, now: u64) -> Option<Self> {
        if until <= now + 10 || until > now + 300 || until >= 1u64 << 48 {
            return None;
        }
        let mut fees = word(100000000);
        fees[8..16].copy_from_slice(&100000000u64.to_be_bytes());
        self.head[6] = fees;
        self.head[7] = hash(
            [
                &addr(PM)?[12..],
                &100000u128.to_be_bytes(),
                &0u128.to_be_bytes(),
                &until.to_be_bytes()[2..],
            ]
            .concat(),
        );
        Some(self)
    }
    pub fn digest(&self) -> Option<Word> {
        let ty = "PackedUserOperation(address sender,uint256 nonce,bytes initCode,bytes callData,bytes32 accountGasLimits,uint256 preVerificationGas,bytes32 gasFees,bytes paymasterAndData)";
        typed(
            "ERC4337",
            EP,
            &[hash(ty).to_vec(), self.head[..8].concat()].concat(),
        )
    }
    // The account pays EntryPoint directly. Rebuild the exact caps locally.
    pub fn self_paid(mut self, activation: bool) -> Self {
        let mut fees = word(100000000);
        fees[8..16].copy_from_slice(&100000000u64.to_be_bytes());
        self.head[6] = fees;
        self.head[5] = word(200000);
        self.head[4] = word(if activation {60000} else {1550000});
        self.head[4][8..16].copy_from_slice(&500000u64.to_be_bytes());
        self
    }
    #[cfg(test)]
    pub fn outer(&self, signature: &[u8], payer: &str) -> Option<Vec<u8>> {
        let mut head = self.head;
        let mut body = vec![];
        for (i, val) in [
            (2, self.init.as_slice()),
            (3, self.data.as_slice()),
            (7, &[][..]),
            (8, signature),
        ] {
            head[i] = word(288 + body.len() as u64);
            body.extend(blob(val));
        }
        let prefix = [word(64), addr(payer)?, word(1), word(32)].concat();
        Some(call(
            "handleOps((address,uint256,bytes,bytes,bytes32,uint256,bytes32,bytes,bytes)[],address)",
            &[prefix, head.concat(), body].concat(),
        ))
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn ethers_reference_single_operation_and_factory() {
        let owner = [0x12; 32];
        let input = json!([format!("0x{}", hex::encode(owner)), "0x1100"]);
        let payer = format!("0x{}", "33".repeat(20));
        for (active, digest, call) in [
            (
                false,
                "e7a0302491402b8775f98285015e01012c74a4c574c3a79a5b80b1bbaa232283",
                "2463b4987e941c145fd286ebde80be1d0fe8e2089ab9a88504d61a98a7d11ec7",
            ),
            (
                true,
                "4db3f568ab19d06c629698687381d84bbb1e98adbd3e17fdd4cf7e3ebb4d94bc",
                "3e591f32579de716470dc445dfc17b1450d16e62aaa496f72599cdf4a92c37ab",
            ),
        ] {
            let mut r = json!({"active":active,"to":format!("0x{}","44".repeat(20)),"nonce":"0"});
            let op = Operation::new(&r, owner, &input).unwrap();
            assert_eq!(hex::encode(op.digest().unwrap()), digest);
            assert_eq!(
                hex::encode(hash(op.outer(&[0x12, 0x34], &payer).unwrap())),
                call
            );
            r["to"] = json!(payer);
            assert_ne!(
                Operation::new(&r, owner, &input).unwrap().digest(),
                op.digest()
            );
        }
    }
    #[test]
    fn ethers_sponsor_hashes_expiry_and_operation_scope() {
        let owner = [0x12; 32];
        let input = json!([format!("0x{}", hex::encode(owner)), "0x1100"]);
        let review = json!({"active":true,"to":format!("0x{}","44".repeat(20)),"nonce":"1"});
        let activation = || Operation::activate(owner).unwrap();
        let send = || Operation::new(&review, owner, &input).unwrap();
        assert!(activation().sponsored(1010, 1000).is_none());
        assert!(send().sponsored(1301, 1000).is_none());
        assert_eq!(
            hex::encode(
                activation()
                    .sponsored(1200, 1000)
                    .unwrap()
                    .digest()
                    .unwrap()
            ),
            "aff19272edcfcb49552f264002c6ae3c51f4b45354614970223c94b95c4c831e"
        );
        assert_eq!(
            hex::encode(send().sponsored(1200, 1000).unwrap().digest().unwrap()),
            "e8636ca75a281b6b612615703699391edbddc44607be14ef91bd72eb87e54e53"
        );
        assert_ne!(
            send().digest(),
            send().sponsored(1200, 1000).unwrap().digest()
        );
    }
    #[test]
    fn permit_is_bound_to_recipient_key_and_time() {
        let msg = json!({"start":1000,"key":"0xaabb","extra":"0x"});
        let a = format!("0x{}", "11".repeat(20));
        let b = format!("0x{}", "22".repeat(20));
        let digest = permit(&msg, &a, 1001, false).unwrap();
        assert_ne!(Some(digest), permit(&msg, &a, 1001, true));
        assert_ne!(Some(digest), permit(&msg, &b, 1001, false));
        assert_eq!(permit(&msg, &a, 87400, false), None);
        assert_eq!(permit(&msg, &a, 500, false), None);
    }
}

#[test]
fn native_fee_policy() {
    let owner=[0x12;32];
    for activation in [true,false] {
        let op=Operation::activate(owner).unwrap().self_paid(activation);
        let mut limits=word(if activation{60000}else{1550000});
        limits[8..16].copy_from_slice(&500000u64.to_be_bytes());
        assert_eq!(op.head[4],limits);
        assert_eq!(op.head[5],word(200000));
        assert_eq!(op.head[6],[100000000u128.to_be_bytes();2].concat().as_slice());
        assert_eq!(op.head[7],hash([]));
    }
}

#[test]
fn cancel_matches_the_worker_and_moves_nothing() {
    use serde_json::json;
    let owner = [0x12; 32];
    let digest = |v: Value| Operation::cancel(&v, owner).map(|op| hex::encode(op.digest().unwrap()));
    // Independent references from net/network.mjs cancelOperation via ethers.
    assert_eq!(
        digest(json!({"nonce":"7","active":true})).unwrap(),
        "53012ce705ef81bd82923addcaa7389f546eb58806a430f08fe8f860a2dcc0b4"
    );
    assert_eq!(
        digest(json!({"nonce":"0","active":false})).unwrap(),
        "f359af825b364ff4073c86b0471e418d565fb69dfc6816a05153216c50fde369"
    );
    let op = Operation::cancel(&json!({"nonce":"7","active":true}), owner).unwrap();
    assert_eq!(op.data, call("ownerKeyHash()", &[]));
    assert_eq!(op.head[7], hash([]));
    for bad in [
        json!({"nonce":"1","active":false}),
        json!({"nonce":"07","active":true}),
        json!({"nonce":7,"active":true}),
        json!({"nonce":"7"}),
        json!({"nonce":"-1","active":true}),
    ] {
        assert!(digest(bad).is_none());
    }
}

#[test]
fn withdrawal_is_fixed_to_the_wallet_and_surplus(){
    let owner=[17;32];
    let v=serde_json::json!({"chain":97,"active":true,"sender":vault::predict(&owner),"withdrawn":"100","deposit":"64000000000100","cap":"64000000000000","nonce":"1"});
    let op=Operation::withdrawal(&v,owner).unwrap();
    assert!(op.init.is_empty());
    assert!(op.data.windows(20).any(|w|w==&addr(EP).unwrap()[12..]));
    assert_eq!(op.head[7],hash([]));
    for k in ["sender","withdrawn","deposit","cap","chain","active","to"]{
        let mut bad=v.clone();
        bad[k]=serde_json::json!("0");
        assert!(Operation::withdrawal(&bad,owner).is_none());
    }
    assert!(Operation::withdrawal(&v,[18;32]).is_none());
}

#[test]
fn test_money_matches_the_engine_and_is_one_fixed_amount(){
    let owner=[0x12;32];let me=vault::predict(&owner);
    let plan=|active:bool|serde_json::json!({"chain":97,"active":active,"sender":me,"to":me,"units":"100000000","kind":"fund","cap":"225000000000000","nonce":"0"});
    let digest=|v:&Value|Operation::asset(v,owner).and_then(|op|op.digest()).map(hex::encode);
    assert_eq!(digest(&plan(false)).unwrap(),"543d286f7e76730d32b10fcdc5a316f4ec81bcb42b214d107d99e345edbe2bb4");
    assert_eq!(digest(&plan(true)).unwrap(),"9666202ec257a30da1a4c67d752347949bf25fdd100a8d4e0411c15fad48cd90");
    for (key,value) in [("units",serde_json::json!("100000001")),("ownerOnly",serde_json::json!(true)),
        ("to",serde_json::json!(format!("0x{}","22".repeat(20))))] {
        let mut bad=plan(true);bad[key]=value;
        assert!(digest(&bad).is_none(),"{key}");
    }
}
