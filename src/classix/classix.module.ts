
import { MessageTypeEnum, type RegisterMessage } from "../types/message.types.js";
import type { ExtendedWebSocket } from "../types/websocket.types.js";
import { nonce } from "../utility/nonce.js";
import { ClassiX } from "./classix.class.js";


class ClassiXModule {
  private instances = new Map<string, ClassiX>();
  private nextInstanceId = 0;

  public apiEndpoint = "http://localhost/api";

  connected(websocket: ExtendedWebSocket) {
    const cx = new ClassiX(websocket, ++this.nextInstanceId, nonce(this.instances));
    this.instances.set(cx.nonce, cx);
    console.log(`${cx} connected from ${websocket.ip}`);

    const registerMessage: RegisterMessage = {
      type: MessageTypeEnum.REGISTER,
      instance: cx.id,
      klio_url: `${this.apiEndpoint}/${cx.nonce}`
    };

    websocket.on('close', () => {
      console.log(`Connection to ${cx} closed`);
      this.instances.delete(cx.nonce);
    });

    cx.send(registerMessage);
  }

}

export const classixModule = new ClassiXModule();
