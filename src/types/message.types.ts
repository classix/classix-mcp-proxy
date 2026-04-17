
export enum MessageTypeEnum {
  REGISTER = 'register',
  QUERY_TOOLS = 'query_tools'
};

export type MessageType = `${MessageTypeEnum}`;


export interface BasicMessage {
  type: MessageType;
  id?: any;
}

export interface QueryToolsRequest {
  type: `${MessageTypeEnum.QUERY_TOOLS}`;
}

export interface RegisterMessage {
  type: `${MessageTypeEnum.REGISTER}`;
  klio_url: string;
  instance: number;
}


