import { WebSocket as WSWebSocket } from "ws";

export interface ExtendedWebSocket extends WSWebSocket {
  ip: string;
  path: string;
}
