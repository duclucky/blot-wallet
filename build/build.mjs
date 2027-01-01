// Builds Blot from this folder. Offline. Steps: check, bundle, core, desktop,
// package. "all" runs every step. Results go to out/.
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {createRequire} from "node:module";
import {deflateRawSync,crc32,gunzipSync} from "node:zlib";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";

const VERSION="0.18.4";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const at=(...p)=>path.join(root,...p),out=(...p)=>at("out",...p);
fs.mkdirSync(out(),{recursive:true});
const wanted=process.argv[2]??"all";
const logFile=out(wanted==="all"?"build.log":"build-"+wanted+".log");
fs.writeFileSync(logFile,"Blot "+VERSION+" "+new Date().toISOString()+"\n");
const log=(...a)=>{const line=a.join(" ");console.log(line);fs.appendFileSync(logFile,line+"\n")};
const hash=(data,kind="sha256")=>createHash(kind).update(data).digest("hex");
const need=(ok,why)=>{if(!ok)throw Error(why)};
function put(file,data){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  if(!fs.existsSync(file)||!fs.readFileSync(file).equals(Buffer.from(data)))fs.writeFileSync(file,data);
}
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
const rel=(dir,file)=>path.relative(dir,file).split(path.sep).join("/");
function run(command,args,options={}){
  log(">",path.basename(command),args.join(" ").slice(0,300));
  const r=spawnSync(command,args,{cwd:root,encoding:"utf8",maxBuffer:64<<20,windowsHide:true,...options});
  for(const text of [r.stdout,r.stderr])if(text?.trim())log(text.trim());
  need(!r.error&&r.status===0,path.basename(command)+" failed: "+(r.error?.message??"exit "+r.status));
}

// Pinned inputs. The Nym client and its WASM are vendored and not rebuilt here.
const PINS={
  "vendor/nym/nym-transport.mjs":"0132b527e57b05901ba47aeda063dae6dcc5a4d511c399bf4aafc0d3fe791a17",
  "vendor/nym/smolmix_wasm_bg.wasm":"59fa963e754783718badb375e0e5695a0b25a30da35642b82884fff4579c56a8",
  "vendor/zama/publicKeyBytes":"1e18dd0084362fbe7cf1be0bb8a867ed8d568e66d0915f6d57145998cc15b2ba",
  "vendor/zama/crsBytes":"23ea32659dc8e503e2c4d6381b9012ab1407a1b3f5aa13482c1280eff5434389",
};
const NODE_EXE="14319838b3f355e0398c13569a90270bce4fc68f25189f58c59b03dadae0e6d5";
const PARAMS=["publicKeyBytes","crsBytes"];
const STEP=49152,PART="part-f324b4de26428508f5dac71a258528af04664bc510bfc20d047685ea64d9cb1b-";

// Dependencies come from node_modules here, or from the folder in BLOT_MODULES.
const modules=[process.env.BLOT_MODULES,at("node_modules")]
  .filter(p=>p&&fs.existsSync(p));
const pkg=name=>{const dir=modules.map(m=>path.join(m,name)).find(p=>fs.existsSync(p));need(dir,"Missing package "+name+". Run npm install first.");return dir};
function esbuild(){
  try{return createRequire(at("package.json"))("esbuild")}catch{}
  throw Error("Missing esbuild. Run npm install first.");
}
const bundle=options=>{
  const r=esbuild().buildSync({absWorkingDir:root,bundle:true,format:"esm",metafile:true,nodePaths:modules,logLevel:"silent",...options});
  for(const w of r.warnings)log("warning",w.text,w.location?.file??"");
  return Object.keys(r.metafile.inputs);
};

function check(){
  for(const [file,digest] of Object.entries(PINS))need(hash(fs.readFileSync(at(file)))===digest,"Changed input "+file);
  const pins=JSON.parse(fs.readFileSync(at("package.json"))).dependencies;
  for(const [name,version] of Object.entries(pins)){
    const found=JSON.parse(fs.readFileSync(path.join(pkg(name),"package.json"))).version;
    need(found===version,name+" is "+found+", expected "+version);
  }
  // Every place that shows the version must show this one.
  for(const [file,text] of [["package.json",`"version": "${VERSION}"`],["core/Cargo.toml",`version = "${VERSION}"`],["desktop/Shell.cs",`"Blot ${VERSION}"`],
    ["desktop/Wallet.cs",`"${VERSION}.0"`],["desktop/setup/Maintenance.cs",`"${VERSION}.0"`],["desktop/setup/Maintenance.cs",`Version ${VERSION} for Windows`],["desktop/setup/README.txt",`Blot ${VERSION} for Windows`]])
    need(fs.readFileSync(at(file),"utf8").includes(text),file+" does not name version "+VERSION);
  log("inputs match their pins");
}
function stageBundle(){
  const bin=out("bin"),prefixes={},keep=new Set();
  const stage=(name,data)=>{put(path.join(bin,name),data);keep.add(name)};
  for(const name of PARAMS){
    const raw=fs.readFileSync(at("vendor/zama",name));
    prefixes[name]=raw.subarray(0,STEP).toString("base64");
    for(let i=STEP;i<raw.length;i+=STEP)stage("public/"+PART+i,raw.subarray(i,i+STEP));
  }
  const inputs=bundle({
    define:{__PUBLIC_PREFIXES__:JSON.stringify(prefixes)},
    entryPoints:{engine:"net/entry.mjs",host:"net/host.mjs"},
    platform:"node",target:"node26",alias:{ws:at("net/deny-ws.mjs")},
    outdir:bin,outExtension:{".js":".mjs"},legalComments:"inline",
    banner:{js:'import {createRequire as makeNodeRequire} from "node:module";const require=makeNodeRequire(import.meta.url);'},
  });
  need(!inputs.some(f=>/node_modules\/ws\/|\.test\.mjs$|lockout-c/.test(f)),"Unexpected bundle input");
  for(const name of ["engine.mjs","host.mjs"]){
    keep.add(name);
    need(!/WS_ERR|permessage-deflate/.test(fs.readFileSync(path.join(bin,name),"utf8")),"Unexpected WebSocket code");
  }
  // The gateway is the only process with network permission. It loads the pinned
  // Nym client as a separate, unmodified file.
  const network=bundle({entryPoints:{gateway:"net/gateway.mjs"},external:["./nym-transport.mjs"],
    platform:"node",target:"node26",outdir:bin,outExtension:{".js":".mjs"},legalComments:"inline"}).filter(f=>!/^net\/(gateway|tunnel|directory|dns|policy|wire|owner-deployment)\.mjs$/.test(f));
  need(!network.length,"Unexpected gateway input: "+network.join(", "));
  keep.add("gateway.mjs");
  for(const name of ["nym-transport.mjs","smolmix_wasm_bg.wasm"])stage(name,fs.readFileSync(at("vendor/nym",name)));
  const wasm=path.join(pkg("@fhevm/sdk"),"_esm/wasm");
  for(const file of walk(wasm))if(/(\.wasm|tfhe-worker\.mjs)$/.test(file))stage(rel(wasm,file),fs.readFileSync(file));
  if(process.platform==="win32"){
    const node=fs.readFileSync(process.execPath);
    need(hash(node)===NODE_EXE,"Run this with the pinned Node 26.13.0 for Windows");
    stage("node.exe",node);
  }
  const extra=walk(bin).map(f=>rel(bin,f)).filter(f=>!keep.has(f));
  need(!extra.length,"Remove unexpected files from out/bin: "+extra.join(", "));
  log(keep.size,"worker files staged");
}
function windows(){need(process.platform==="win32","This step runs on Windows only")}
function core(){
  windows();
  const env={...process.env,CARGO_TARGET_DIR:out("target")};
  // Keep the builder's folders and user name out of the program.
  const cargoHome=path.resolve(env.CARGO_HOME??path.join(os.homedir(),".cargo"));
  env.CARGO_ENCODED_RUSTFLAGS=[[os.homedir(),"home"],[cargoHome,"cargo"],[root,"blot"]].map(([from,to])=>"--remap-path-prefix="+from+"="+to)
    // A new Windows has no Visual C++ runtime, so the core carries its own.
    .concat("-Ctarget-feature=+crt-static").join("\x1f");
  const cargo=[path.join(os.homedir(),".cargo/bin/cargo.exe"),"cargo"].find(p=>p==="cargo"||fs.existsSync(p));
  const flags=["--release","--locked"];
  run(cargo,["test",...flags],{cwd:at("core"),env});
  run(cargo,["build",...flags],{cwd:at("core"),env});
  const exe=fs.readFileSync(out("target/release/blot-core.exe"));
  need(!/(vcruntime|msvcp)\d+[_\d]*\.dll/i.test(exe.toString("latin1")),"The core needs a runtime that a new Windows does not have");
  for(const folder of [os.homedir(),root])need(!exe.toString("latin1").toLowerCase().includes(folder.toLowerCase()),"The core names a folder on this computer");
  for(const file of walk(out("bin")))need(!fs.readFileSync(file).toString("latin1").toLowerCase().includes(os.homedir().toLowerCase()),rel(out("bin"),file)+" names a folder on this computer");
  for(const file of walk(out("bin")))need(exe.includes(hash(fs.readFileSync(file),"sha3-256")),"The core does not pin "+rel(out("bin"),file));
  put(out("app/blot-core.exe"),exe);
  log("blot-core.exe",hash(exe));
}
// Public token events only, the same for every wallet.
function history(){
  const packed=fs.readFileSync(at("desktop/setup/transfers97.gz"));
  need(hash(packed)===fs.readFileSync(at("desktop/setup/transfers97.sha256"),"utf8").trim(),"Changed history snapshot");
  const s=JSON.parse(gunzipSync(packed)),START=143691546;
  need(s.version===1&&s.chain===97&&s.start===START&&s.rows.length>0&&s.rows.length<=250000,"Bad history snapshot");
  const digest=v=>{need(/^0x[0-9a-f]{64}$/.test(v),"Bad hash");return Buffer.from(v.slice(2),"hex")};
  const address=v=>{need(/^0x[0-9a-fA-F]{40}$/.test(v),"Bad address");return Buffer.from(v,"ascii")};
  const u32=(...n)=>{const b=Buffer.alloc(4*n.length);n.forEach((v,i)=>b.writeUInt32LE(v,4*i));return b};
  const parts=[Buffer.from("QW98"),u32(97,START,s.end),address("0xbD875FBC6048461f703691793049Da082CeF9e78"),digest(s.hash),u32(s.rows.length)];
  let last;const seen=new Set();
  for(const e of s.rows){
    need(Object.keys(e).sort().join()==="block,canonical,from,handle,hash,index,to","Unexpected history field");
    need(e.block>=START&&e.block<=s.end&&(!last||e.block<last.block||(e.block===last.block&&e.index<last.index))&&!seen.has(e.hash+e.index),"Unordered history");
    seen.add(e.hash+e.index);last=e;
    parts.push(u32(e.block,e.index),address(e.from),address(e.to),digest(e.hash),digest(e.canonical),digest(e.handle));
  }
  return Buffer.concat(parts);
}
const framework=()=>path.join(process.env.SystemRoot,"Microsoft.NET/Framework64/v4.0.30319");
const csc=(target,file,args)=>run(path.join(framework(),"csc.exe"),["/nologo","/platform:x64","/target:"+target,"/optimize+","/codepage:65001",
  "/win32icon:"+at("desktop/blot.ico"),"/out:"+file,...args]);
function desktop(){
  windows();
  const app=out("app");
  for(const file of walk(out("bin")))put(path.join(app,"bin",rel(out("bin"),file)),fs.readFileSync(file));
  for(const file of walk(at("desktop/fonts")))put(path.join(app,"fonts",path.basename(file)),fs.readFileSync(file));
  const snapshot=history();put(out("history97.bin"),snapshot);
  const up=data=>hash(data).toUpperCase();
  put(out("Wallet.cs"),fs.readFileSync(at("desktop/Wallet.cs"),"utf8").replace("INDEX_DIGEST",up(snapshot)).replace("CORE_DIGEST",up(fs.readFileSync(path.join(app,"blot-core.exe")))));
  const sources=["HistoryIndex","Ink","Shell","Pages","Privacy","Payments","Recovery","Inbox","Recipients","Assets","Proof"].map(n=>at("desktop",n+".cs"));
  const refs=["/r:System.Security.dll","/r:System.Web.Extensions.dll","/r:System.Xaml.dll",
    ...["WindowsBase","PresentationCore","PresentationFramework"].map(n=>"/r:"+path.join(framework(),"WPF",n+".dll")),
    "/resource:"+out("history97.bin")+",history97.bin",out("Wallet.cs"),...sources];
  csc("winexe",path.join(app,"Blot.exe"),refs);
  // Draw every page to PNG for review. The preview program is not packaged.
  const preview=out("preview-app");
  for(const file of walk(at("desktop/fonts")))put(path.join(preview,"fonts",path.basename(file)),fs.readFileSync(file));
  csc("exe",path.join(preview,"BlotPreview.exe"),["/main:PreviewProgram",...refs,at("desktop/Preview.cs")]);
  fs.mkdirSync(out("preview-profile"),{recursive:true});
  run(path.join(preview,"BlotPreview.exe"),[out("preview")],{env:{SystemRoot:process.env.SystemRoot,windir:process.env.SystemRoot,TEMP:out("preview-profile"),TMP:out("preview-profile"),LOCALAPPDATA:out("preview-profile")},timeout:180000});
}
function zip(entries){
  const local=[],central=[];let offset=0;
  for(const [name,data] of entries){
    const body=deflateRawSync(data,{level:6}),n=Buffer.from(name),h=Buffer.alloc(30),c=Buffer.alloc(46),crc=crc32(data);
    h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(20,4);h.writeUInt16LE(0x800,6);h.writeUInt16LE(8,8);h.writeUInt16LE(0x21,12);
    h.writeUInt32LE(crc,14);h.writeUInt32LE(body.length,18);h.writeUInt32LE(data.length,22);h.writeUInt16LE(n.length,26);
    c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);h.copy(c,6,4,30);c.writeUInt32LE(offset,42);
    local.push(h,n,body);central.push(c,n);offset+=30+n.length+body.length;
  }
  const size=central.reduce((a,b)=>a+b.length,0),e=Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50,0);e.writeUInt16LE(entries.length,8);e.writeUInt16LE(entries.length,10);e.writeUInt32LE(size,12);e.writeUInt32LE(offset,16);
  return Buffer.concat([...local,...central,e]);
}
function pack(){
  windows();
  const app=out("app"),names=["Blot.exe","blot-core.exe",...["bin","fonts"].flatMap(d=>walk(path.join(app,d)).map(f=>rel(app,f)))];
  const files=names.map(n=>[n,fs.readFileSync(path.join(app,n))]);
  const list=Buffer.from(files.map(([n,d])=>hash(d)+"  "+n+"\n").join(""));
  const readme=fs.readFileSync(at("desktop/setup/README.txt"));
  const payload=zip([...files,["FILES.sha256",list],["LICENSE.txt",fs.readFileSync(at("LICENSE"))],["README.txt",readme],
    ["THIRD-PARTY.txt",Buffer.concat(["THIRD-PARTY.txt","Apache-2.0.txt"].map(n=>fs.readFileSync(at("vendor/licenses",n))))]]);
  put(out("wallet.zip"),payload);
  put(out("Setup.cs"),fs.readFileSync(at("desktop/setup/Maintenance.cs"),"utf8").replace("ZIP_DIGEST",hash(payload)).replace("FILE_COUNT",String(files.length+4)));
  const setup=out("release","Blot Setup.exe");
  fs.mkdirSync(path.dirname(setup),{recursive:true});
  csc("winexe",setup,["/r:System.IO.Compression.dll","/r:Microsoft.CSharp.dll","/resource:"+out("wallet.zip")+",wallet.zip",out("Setup.cs")]);
  put(out("release/README.txt"),readme);
  put(out("release/SHA256SUMS.txt"),["Blot Setup.exe","README.txt"].map(n=>hash(fs.readFileSync(out("release",n)))+"  "+n+"\n").join(""));
  log("Blot Setup.exe",hash(fs.readFileSync(setup)));
}
const steps={check,bundle:stageBundle,core,desktop,package:pack};
try{
  need(wanted==="all"||steps[wanted],"Unknown step "+wanted);
  for(const [name,step] of Object.entries(steps))if(wanted==="all"||wanted===name){
    const t=Date.now();log("\n== "+name);step();log("== "+name+" done in "+Math.round((Date.now()-t)/1000)+" s");
  }
  log("\nBuild finished.");
}catch(e){log("\nBUILD STOPPED:",e.message);if(e.errors)log(JSON.stringify(e.errors.slice(0,5)));process.exitCode=1}
