
import { type JsonRpcNotification, type JsonRpcRequest, type JsonRpcResponse, type RegisterMessage } from "../types/message.types.js";
import type { ExtendedWebSocket } from "../types/websocket.types.js";
import { nonce } from "../utility/nonce.js";
import { ClassiX } from "./classix.class.js";
import type { IncomingMessage } from "http";
import { Observable } from "rxjs";
import { WebSocket } from "ws";

type McpResponse = JsonRpcResponse | {http_status: number, text?: string};

export class ClassiXModule {
  private instances = new Map<string, ClassiX>();
  private nextInstanceId = 0;

  /** 
   * @param klioUrl The URL which should be used by classix to connect to the correct KLIO chat instance.
   *                 This value is overwritten in server.ts
   * @param customId true = classix may select its own /mcp endpoint id instead of the auto generated nonce based endpoint
   */
  constructor(private klioUrl: string, private customId: boolean) {}


  connected(websocket: ExtendedWebSocket) {
    const cx = new ClassiX(websocket, ++this.nextInstanceId, this.getEndPointId(websocket.path) ?? nonce(this.instances));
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

  /** Extracts the endpoint id specified in the classix websocket endpoint path in custom endpoint id mode.
   *  Returns invalid if the path contains no id.
   */
  private getEndPointId(endPointPath: string) {
    // We allow almost all characters in the here
    return /^\/classix\/([^/?&#]+)$/.exec(endPointPath)?.[1];
  }

  /** Verify client function for the websocket server to use.
   */
  verifyWebsocketClient: WebSocket.VerifyClientCallbackAsync<IncomingMessage> = (info, cb) => {
    if (this.customId) {
      // classix MAY select an endpoint id by specfiying it as /classix/<id>
      const id = this.getEndPointId(info.req.url ?? '');
      if (id) {
        if (this.instances.has(id)) {
          // No two classix instances with the same endpoint id allowed
          console.warn(`Rejected incoming classix connection on ${info.req.url}. Endpoint is already in use.`);
          return cb(false, 409, `Endpoint id ${id} is already in use`);
        }
        // otherwise accept ws connection
        return cb(true);
      }
    }

    // in both default and custon endpoint mode we support the dynamic default endpoint
    if (info.req.url === "/classix") {
      return cb(true); // accept ws connection
    }

    // Reject all other endpoints
    return cb(false, 404, 'Unknown websocket endpoint');
  };
}