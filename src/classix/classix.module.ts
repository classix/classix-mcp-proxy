
import { type JsonRpcNotification, type JsonRpcRequest, type JsonRpcResponse, type RegisterMessage } from "../types/message.types.js";
import type { ExtendedWebSocket } from "../types/websocket.types.js";
import { nonce } from "../utility/nonce.js";
import { ClassiX } from "./classix.class.js";
import { Observable } from "rxjs";

type McpResponse = JsonRpcResponse | {http_status: number, text?: string};

class ClassiXModule {
  private instances = new Map<string, ClassiX>();
  private nextInstanceId = 0;

  /** The URL which should be used by classix to connect to the correct KLIO chat instance
   */
  public klioUrl = "http://localhost/api/";

  connected(websocket: ExtendedWebSocket) {
    const cx = new ClassiX(websocket, ++this.nextInstanceId, nonce(this.instances));
    this.instances.set(cx.nonce, cx);
    console.log(`${cx} connected from ${websocket.ip} - URL: ${this.klioUrl}${cx.nonce}`);

    const registerMessage: RegisterMessage = {
      type: 'register',
      instance: cx.id,
      klio_url: `${this.klioUrl}${cx.nonce}`
    };

    websocket.on('close', () => {
      console.log(`Connection to ${cx} closed`);
      this.instances.delete(cx.nonce);
    });

    cx.send(registerMessage);
  }



  async handleMcpPostRequest(nonce: string, requestBody: JsonRpcRequest | JsonRpcNotification) : Promise<McpResponse> {
    const cx = this.instances.get(nonce);
    if (!cx) {
      return {http_status: 404, text: "No such classix instance"};
    }

    if (!('id' in requestBody)){
      if (requestBody.method.startsWith("notifications/")) {
        // A notification -> we don't expect a response from classix, so no await here
        cx.sendNotification(requestBody);
        return {http_status: 202}; // Return 202 ACCEPTED for client->server notifications as specified
      } else {
        // An RPC request without an id?
        console.warn(`Ignored invalid rpc request: ${JSON.stringify(requestBody)}`);
        return {http_status: 400};
      }
    }

    // A regular jsonrpc request
    return await cx.sendAwaitResponse(requestBody);
  }

  /** Returns the notifications observable for the instance associated with the given nonce
   */
  handleMcpNotifications(nonce: string) : Observable<JsonRpcNotification> {
    const cx = this.instances.get(nonce);
    if (!cx) {
      throw new Error("No such classix instance");
    }

    return cx.notifications$;
  }
  
}

export const classixModule = new ClassiXModule();
