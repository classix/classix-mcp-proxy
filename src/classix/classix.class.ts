/** This module holds the implementation of classix instances
 */
import type { JsonRpcNotification, JsonRpcRequest, JsonRpcResponse, RegisteredMessage, RegisterMessage } from "../types/message.types.js";
import { JSONRPC_METHOD_NOT_FOUND, JSONRPC_PROXY_DISCONNECTED, jsonRpcError } from "../types/message.types.js";
import type { ExtendedWebSocket } from "../types/websocket.types.js";
import { Subject } from "rxjs";

//FIXME DO 17.04.2026: implement request cancellation
interface ScheduledRequest {
  message: JsonRpcRequest,
  onComplete: (response: JsonRpcResponse) => void; // onComplete is not set for JsonRpcNotification
};

interface ScheduledNotification {
  message: JsonRpcNotification;
}


/** Request methods which classix does not implement and which are answered by the proxy directly with "method not found" for older classix versions.
 *  Newer MCP clients (eg. Claude Code) start with "server/discover" and fall back to "initialize" on -32601.
 *  Old classix versions did not reply with the corresponding protocol error to such messages, which resulted in a timeout/failed connection.
 */
const UNSUPPORTED_METHODS = new Set(['server/discover']);

export class ClassiX {
  private nextMessageId = 0;

  private currentRequest: ScheduledRequest | null = null;
  private queuedRequests: (ScheduledRequest | ScheduledNotification)[] = [];

  /** All notifications sent from this classix instance are published on this subject
   */
  private notifications = new Subject<JsonRpcNotification>();

  /** Public notifications observable to subscribe to
   */
  public get notifications$() {
    return this.notifications.asObservable();
  }

  /** classix minor version of the connected classix instance
   */
  private minorVersion = 248708; // assume last classix version before 'registered' notification

  constructor(private websocket: ExtendedWebSocket, public readonly id: number, public readonly nonce: string) {

    this.websocket.on('message', (data) => {
      const message: JsonRpcResponse | JsonRpcNotification | RegisteredMessage = JSON.parse(data.toString());
      if ('type' in message) {
        // Register message
        this.minorVersion = parseInt(message.minor);
      } else {
        // JSONRPC request/notification
        this.handleResponse(message);
      }
    });

    // Fail all pending requests and complete the notifications observable if classix closes the connection.
    this.websocket.on('close', () => {
      this.failAllPending(JSONRPC_PROXY_DISCONNECTED, 'ClassiX closed the connection before answering the request');
      this.notifications.complete();
    });

    this.websocket.on('error', (err) => {
      console.warn(`${this}: websocket error: ${err.message}`);
    });
  }


  /** This method is only used by the classix module to send the register message to the connected classix instance
   */
  send(message: RegisterMessage) {
    this.websocket.send(JSON.stringify(message));
  }


  sendNotification(message: JsonRpcNotification) {
    this.scheduleRequest({message}); // notifications have no message id and no completion handler
  }


  async sendAwaitResponse(message: JsonRpcRequest): Promise<JsonRpcResponse> {
    // We replace the caller's request id with our own to ensure a unique value across all calls
    // in case we have multiple clients calling this endpoint.
    const originalRequestId = message.id;
    message.id = this.nextMessageId++;

    if (this.minorVersion < 248988 && UNSUPPORTED_METHODS.has(message.method)) {
      // Backwards compatibiliy: ClassiX ignored unsupported RPC requests instead of responding with the corresponding 
      //                         RPC eror, which for server/discover resulted in MCP connection timeouts.
      return jsonRpcError(originalRequestId, JSONRPC_METHOD_NOT_FOUND, `Method not found: ${message.method}`)
    }


    return new Promise((resolve, _reject) => {
      this.scheduleRequest({
        message,
        onComplete: response => {
          // Set the caller's original request id
          response.id = originalRequestId;
          resolve(response);
        }
      });
    });
  }

  private scheduleRequest(request: ScheduledRequest | ScheduledNotification) {
    this.queuedRequests.push(request);
    this.trySendNextRequest();
  }

  private failAllPending(code: number, message: string) {
    const pending = [
      ...(this.currentRequest ? [this.currentRequest] : []),
      ...this.queuedRequests.filter((r): r is ScheduledRequest => 'onComplete' in r)
    ];
    this.currentRequest = null;
    this.queuedRequests = [];
    for (const request of pending) {
      request.onComplete(jsonRpcError(request.message.id, code, message));
    }
  }


  private handleResponse(response: JsonRpcResponse | JsonRpcNotification) {
    if ('id' in response && this.currentRequest && response.id === this.currentRequest.message.id) {
      // Current request completed
      const request = this.currentRequest;
      this.currentRequest = null;
      request.onComplete(response);
      this.trySendNextRequest();
    } else if ('method' in response) {
      // A JSON notification -> notify all potentially listening clients
      this.notifications.next(response);
    } else {
      // ignore other responses
      console.warn(`${this}: ignored json rpc response from classix: ${JSON.stringify(response)}`);
    }
  }


  private trySendNextRequest() {
    while (!this.currentRequest && this.queuedRequests.length > 0) {
      const nextRequest = this.queuedRequests.shift()!;
      this.websocket.send(JSON.stringify(nextRequest.message));
      if ('onComplete' in nextRequest) {
        this.currentRequest = nextRequest;
      }
      // Notifications expect no response -> continue with the next message right after it
    }
  }

  toString() {
    return `ClassiX ${this.id}`;
  }
}
