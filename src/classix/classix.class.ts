/** This module holds the implementation of classix instances
 */
import type { JsonRpcNotification, JsonRpcRequest, JsonRpcResponse, RegisterMessage } from "../types/message.types.js";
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

  constructor(private websocket: ExtendedWebSocket, public readonly id: number, public readonly nonce: string) {

    this.websocket.on('message', (data) => {
      this.handleResponse(JSON.parse(data.toString()));
    });

    // Complete the notifications observable if classix closes the connection.
    this.websocket.on('close', () => {
      this.notifications.complete();
    });

    //FIXME DO 17.04.2026: how to handle 'error' event?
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


  private handleResponse(response: JsonRpcResponse | JsonRpcNotification) {
    if ('id' in response && response.id === this.currentRequest?.message.id) {
      // Current request completed
      this.currentRequest.onComplete(response);
      this.currentRequest = null;
      this.trySendNextRequest();
    } else if ('method' in response) {
      // A JSON notification -> notify all potentially listening clients
      this.notifications.next(response);
    } else {
      // ignore other responses
      console.warn(`Ignored json rpc response from classix: ${JSON.stringify(response)}`);
    }
  }


  private trySendNextRequest() {
    if (!this.currentRequest && this.queuedRequests.length > 0) {
      let nextRequest = this.queuedRequests.shift()!;
      this.websocket.send(JSON.stringify(nextRequest.message));
      if ('onComplete' in nextRequest) {
        this.currentRequest = nextRequest;
      } else {
        // We sent a notification which expects to response -> try to send the next message right after it
        this.trySendNextRequest();
      }
    }
  }

  toString() {
    return `ClassiX ${this.id}`;
  }
}
