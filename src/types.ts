import type { Edge, Node } from '@xyflow/react';

export type NodeKind = 'inbound' | 'outbound';

export type DocRole = 'server' | 'client' | 'mixed';

/** 工作区中的一份独立 Xray 配置文件 */
export interface XDocument {
  id: string;
  name: string;
  role: DocRole;
  nodes: XNode[];
  edges: RuleEdge[];
  globals: Globals;
}

export type FieldType = 'text' | 'number' | 'bool' | 'select' | 'textlist' | 'json';

export interface FieldDef {
  /** 配置 JSON 中的 key（位于 settings 内） */
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  placeholder?: string;
  help?: string;
}

export interface ProtocolDef {
  protocol: string;
  kind: NodeKind;
  label: string;
  /** 节点主题色 */
  color: string;
  /** 入站默认端口 */
  defaultPort?: number;
  /** 是否支持 streamSettings */
  stream: boolean;
  fields: FieldDef[];
  /** 生成全新默认 settings（每次调用返回新对象） */
  makeDefaults: () => Record<string, unknown>;
}

/** streamSettings 的编辑态（列表一律用文本编辑，生成时再拆分为数组） */
export interface StreamState {
  network: 'tcp' | 'ws' | 'grpc' | 'kcp' | 'http';
  security: 'none' | 'tls' | 'reality';
  // tls 通用
  tlsServerName?: string;
  tlsFingerprint?: string;
  tlsAlpn?: string;
  tlsAllowInsecure?: boolean;
  tlsMinVersion?: string;
  tlsCertsJson?: string;
  // reality 客户端
  rServerName?: string;
  rPublicKey?: string;
  rShortId?: string;
  rFingerprint?: string;
  rSpiderX?: string;
  // reality 服务端
  rDest?: string;
  rServerNames?: string;
  rPrivateKey?: string;
  rShortIds?: string;
  // ws
  wsPath?: string;
  wsHost?: string;
  // grpc
  grpcServiceName?: string;
  grpcMultiMode?: boolean;
}

export interface XNodeData extends Record<string, unknown> {
  kind: NodeKind;
  protocol: string;
  tag: string;
  listen?: string;
  port?: number;
  settings: Record<string, unknown>;
  stream?: StreamState;
  /**
   * 外部引用节点：标签被路由规则引用，但真实出站定义在其他配置文件中
   * （典型场景：Xray 反向代理的 reverse.tag）。参与连线展示，但不会被序列化进 outbounds。
   */
  external?: boolean;
  externalNote?: string;
  /** 所属文档 id（加入工作区时由 store 补全） */
  docId?: string;
}

export type XNode = Node<XNodeData, 'xnode'>;

/** 边 = 一条 routing 规则，条件直接挂在 edge data 上 */
export interface RuleCondition extends Record<string, unknown> {
  domainText?: string;
  ipText?: string;
  port?: string;
  network?: '' | 'tcp' | 'udp' | 'tcp,udp';
  sniffProtocol?: string;
  rawJson?: string;
  /** 自动推断的展示连线（不写入 routing.rules） */
  inferredKind?: 'default-outbound' | 'global-rule' | 'reverse-binding';
}

export type RuleEdge = Edge<RuleCondition, 'rule'> & { docId?: string };

export interface Globals {
  loglevel: 'debug' | 'info' | 'warning' | 'error' | 'none';
  errorLog: string;
  accessLog: string;
  dnsLog: boolean;
  routingDomainStrategy: '' | 'AsIs' | 'UseIP' | 'UseIPv4' | 'UseIPv6';
  /** 完整 dns 配置块（高级，JSON 文本） */
  dnsJson: string;
  /** 顶层 reverse 反向代理配置块（JSON 文本，留空则不输出） */
  reverseJson: string;
  /** 无法用连线表达的全局路由规则（无 inboundTag 的规则），JSON 文本 */
  globalRulesJson: string;
}

export interface ValidationIssue {
  level: 'error' | 'warn';
  message: string;
}
