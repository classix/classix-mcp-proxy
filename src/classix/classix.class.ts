/** This module holds the implementation of classix instances
 */
import type { BasicMessage } from "../types/message.types.js";
import type { ExtendedWebSocket } from "../types/websocket.types.js";

export class ClassiX {
  private nextMessageId = 0;

  constructor(private websocket: ExtendedWebSocket, public readonly id: number, public readonly nonce: string) {}


  send(message: BasicMessage) {
    message.id = ++this.nextMessageId;
    this.websocket.send(JSON.stringify(message));
  }




  toString() {
    return `ClassiX ${this.id}`;
  }
}
