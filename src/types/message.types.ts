
export type BasicMessage = RegisterMessage | JsonRpcRequest;

export interface RegisterMessage {
  type: 'register';
  klio_url: string;
  instance: number;
}

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id: number;
  method: string;
  params: object;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: number;
  result: object;
}

export interface JsonRpcNotification {
  jsonrpc: '2.0';
  method: string;
  params?: object;
}