// The wallet engine is IPC-only. The Nym gateway owns the network.
export class WebSocket {
  constructor(){throw Error("Direct WebSockets are disabled")}
}
export default WebSocket;
