// Preloaded into a test copy of the gateway. Reports every TCP connection the
// process opens and can cut them all, as a lost network would. Never shipped.
import dc from "node:diagnostics_channel";
import net from "node:net";
const open=new Set();let cut=false;
const connect=net.Socket.prototype.connect;
net.Socket.prototype.connect=function(...a){
  const o=net._normalizeArgs?.(a)?.[0]??a[0]?.[0]??a[0]??{};
  if(o.path){return connect.apply(this,a)}
  process.send?.({socket:String(o.servername||o.host||"?"),port:Number(o.port)||0});
  if(cut){queueMicrotask(()=>this.destroy(Object.assign(Error("network cut"),{code:"ENETUNREACH"})));return this}
  open.add(this);this.once("close",()=>open.delete(this));
  return connect.apply(this,a);
};
dc.subscribe("net.client.socket",({socket})=>process.send?.({diagnostic:true,remote:String(socket?._host??"")}));
process.on("message",m=>{if(m.cut!==undefined){cut=m.cut;if(cut)for(const s of open)s.destroy()}});
