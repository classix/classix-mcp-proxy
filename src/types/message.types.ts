
export type BasicMessage = RegisterMessage | JsonRpcRequest;

/** Sent by the proxy to classix upon connecting to the proxy
 */
export interface RegisterMessage {
  type: 'register';
  klio_url: string;
  instance: number;
}

/** Sent by classix after registration (optional) to support version specific message handling
 */
export interface RegisteredMessage {
  type: 'registered';
  major: string; // Major classix version
  minor: string; // Minor classix version
}

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id: number;
  method: string;
  params: object;
}

export type JsonRpcResponse = JsonRpcResultResponse | JsonRpcErrorResponse;

export interface JsonRpcResultResponse {
  jsonrpc: '2.0';
  id: number;
  result: object;
}

export interface JsonRpcErrorResponse {
  jsonrpc: '2.0';
  id: number;
  error: {
    code: number;
    message: string;
    data?: unknown;
  };
}

/** Standard JSON-RPC error code for unknown methods */
export const JSONRPC_METHOD_NOT_FOUND = -32601;
/** Implementation defined server error codes (-32000 to -32099) used by the proxy */
export const JSONRPC_PROXY_DISCONNECTED = -32001;

export function jsonRpcError(id: number, code: number, message: string): JsonRpcErrorResponse {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

export interface JsonRpcNotification {
  jsonrpc: '2.0';
  method: string;
  params?: object;
}