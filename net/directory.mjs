// Nym's public directory, asked for early.
//
// The pinned Nym client downloads the same seven public files every time it
// opens a tunnel, mostly one after another. They name the gateways and exits
// that exist. They hold nothing about this wallet and cannot travel through a
// tunnel that is not open yet. Asking for them together saves a few seconds.
// The client still chooses its own gateway and exit, and checks what it reads.
const base="https://validator.nymtech.net/api/";
const binary="application/bincode",json="application/json";
export const files=Object.freeze([
  ["v2/unstable/nym-nodes/skimmed/entry-gateways?page=0&output=bincode",binary],
  ["v1/epoch/key-rotation-info",binary],
  ["v1/nym-nodes/rewarded-set",binary],
  ["v2/unstable/nym-nodes/skimmed/mixnodes/active?page=0",binary],
  ["v2/unstable/nym-nodes/skimmed/entry-gateways?page=0",binary],
  ["v2/nym-nodes/described?page=0",json],
  ["v2/unstable/nym-nodes/skimmed?page=0&output=bincode",json],
].map(([path,type])=>Object.freeze([base+path,type])));
// An early answer is used once, by the same request, and only while fresh.
// Anything else goes out exactly as the client asked for it.
export function directory(fetch,clock=()=>performance.now(),life=30000){
  const early=new Map(files.map(([url,type])=>{
    const answer=Promise.resolve().then(()=>fetch(url,{headers:{accept:type,"content-type":type}}));
    answer.catch(()=>{}); // The client asks again itself.
    return [url,{type,answer,at:clock()}];
  }));
  return async(input,options)=>{
    const url=String(input?.url??input),found=early.get(url);
    const method=String(options?.method??input?.method??"GET").toUpperCase();
    const type=new Headers(options?.headers??input?.headers).get("accept");
    if(!found||method!=="GET"||type!==found.type)return fetch(input,options);
    early.delete(url);
    try{
      const answer=await found.answer;
      if(answer.ok&&clock()-found.at<life)return answer;
    }catch{}
    return fetch(input,options);
  };
}
