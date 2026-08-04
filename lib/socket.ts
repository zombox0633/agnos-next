import { io, type Socket } from "socket.io-client";

// ponytail: singleton ต่อ same-origin — ทุกหน้าแชร์ connection เดียว, reconnect อัตโนมัติโดย socket.io
let socket: Socket | undefined;

export function getSocket(): Socket {
  socket ??= io();
  return socket;
}
