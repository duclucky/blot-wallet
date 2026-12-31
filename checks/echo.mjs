// Compares the source address a public echo service sees directly and through
// Nym. Uses the wallet's own tunnel settings. Prints no address. The shipped
// gateway refuses this host.
import path from "node:path";
import {pathToFileURL} from "node:url";
import {createRequire} from "node:module";
import fs from "node:fs";
const root=path.resolve(import.meta.dirname,".."),lab=path.join(root,"out/lab/echo");
fs.mkdirSync(lab,{recursive:true});
for(const f of ["nym-transport.mjs","smolmix_wasm_bg.wasm"])fs.copyFileSync(path.join(root,"vendor/nym",f),path.join(lab,f));
createRequire(path.join(root,"package.json"))("esbuild").buildSync({entryPoints:[path.join(root,"net/tunnel.mjs")],bundle:true,format:"esm",platform:"node",external:["./nym-transport.mjs"],outfile:path.join(lab,"tunnel.mjs")});
const {openTunnel,mixFetch}=await import(pathToFileURL(path.join(lab,"tunnel.mjs")).href);
const url="https://api.ipify.org/",read=async f=>(await (await f(url)).text()).trim();
const home=await read(fetch);await openTunnel(true);
const exits=[];for(let i=0;i<2;i++)exits.push(await read(mixFetch));
const valid=[home,...exits].every(a=>/^[0-9a-f.:]{7,45}$/i.test(a));
console.log(JSON.stringify({at:new Date().toISOString(),valid,differs:valid&&exits.every(a=>a!==home),sameExitWithinSession:exits[0]===exits[1]}));
process.exit(valid&&exits.every(a=>a!==home)?0:1);
