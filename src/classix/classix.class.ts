/** This module holds the implementation of classix instances
 */
import type { BasicMessage, JsonRpcNotification, JsonRpcRequest, JsonRpcResponse } from "../types/message.types.js";
import type { ExtendedWebSocket } from "../types/websocket.types.js";

//FIXME DO 17.04.2026: implement request cancellation
interface ScheduledRequest {
  message: JsonRpcRequest,
  onComplete: (response: JsonRpcResponse) => void;
};


export class ClassiX {
  private nextMessageId = 0;

  private currentRequest: ScheduledRequest | null = null;
  private queuedRequests: ScheduledRequest[] = [];

  constructor(private websocket: ExtendedWebSocket, public readonly id: number, public readonly nonce: string) {

    this.websocket.on('message', (data) => {
      this.handleResponse(JSON.parse(data.toString()));
    });

    //FIXME DO 17.04.2026: how to handle 'error' event?
  }


  send(message: BasicMessage) {
    this.websocket.send(JSON.stringify(message));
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

  private scheduleRequest(request: ScheduledRequest) {
    this.queuedRequests.push(request);
    this.trySendNextRequest();
  }


  private handleResponse(response: JsonRpcResponse | JsonRpcNotification) {
    if ('id' in response && response.id === this.currentRequest?.message.id) {
      // Current request completed
      this.currentRequest.onComplete(response);
      this.currentRequest = null;
      this.trySendNextRequest();
    } else {
      // ignore other responses
      console.warn(`Ignored json rpc response from classix: ${JSON.stringify(response)}`);
    }
  }


  private trySendNextRequest() {
    if (!this.currentRequest && this.queuedRequests.length > 0) {
      this.currentRequest = this.queuedRequests.shift()!;
      this.websocket.send(JSON.stringify(this.currentRequest.message));
    }
  }

  toString() {
    return `ClassiX ${this.id}`;
  }
}
