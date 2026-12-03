import type { ProtocolDef, StreamState } from '../types';

export function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function defaultStream(): StreamState {
  return { network: 'tcp', security: 'none' };
}

const FINGERPRINTS = ['', 'chrome', 'firefox', 'safari', 'ios', 'android', 'edge', 'random', 'randomized'];

/**
 * 协议定义。字段与 Xray 官方 JSON 配置一一对应：
 * https://xtls.github.io/config/inbounds.html / outbounds.html
 */
export const PROTOCOL_DEFS: ProtocolDef[] = [
  // ---------------- 入站 ----------------
  {
    protocol: 'socks',
    kind: 'inbound',
    label: 'SOCKS',
    color: '#3b82f6',
    defaultPort: 10808,
    stream: false,
    fields: [
      { key: 'udp', label: '开启 UDP 转发', type: 'bool' },
      { key: 'auth', label: '认证方式', type: 'select', options: ['noauth', 'user'] },
    ],
    makeDefaults: () => ({ udp: true, auth: 'noauth' }),
  },
  {
    protocol: 'http',
    kind: 'inbound',
    label: 'HTTP',
    color: '#0ea5e9',
    defaultPort: 10809,
    stream: false,
    fields: [
      { key: 'allowTransparent', label: '允许透明代理', type: 'bool' },
    ],
    makeDefaults: () => ({ allowTransparent: false }),
  },
  {
    protocol: 'dokodemo-door',
    kind: 'inbound',
    label: 'Dokodemo (端口转发)',
    color: '#8b5cf6',
    defaultPort: 10000,
    stream: false,
    fields: [
      { key: 'address', label: '目标地址 address', type: 'text', placeholder: '127.0.0.1' },
      { key: 'port', label: '目标端口 port', type: 'number', placeholder: '22' },
      { key: 'network', label: '网络', type: 'select', options: ['tcp', 'udp', 'tcp,udp'] },
      { key: 'followRedirect', label: 'followRedirect', type: 'bool' },
    ],
    makeDefaults: () => ({ address: '127.0.0.1', port: 22, network: 'tcp', followRedirect: false }),
  },
  {
    protocol: 'vless',
    kind: 'inbound',
    label: 'VLESS 服务端',
    color: '#10b981',
    defaultPort: 443,
    stream: true,
    fields: [
      {
        key: 'clients',
        label: 'clients 客户端列表 (JSON)',
        type: 'json',
        help: '每个客户端: { "id": "UUID", "flow": "xtls-rprx-vision", "email": "name" }',
        placeholder: '[{"id":"UUID","flow":"xtls-rprx-vision"}]',
      },
      { key: 'decryption', label: 'decryption', type: 'text', placeholder: 'none' },
    ],
    makeDefaults: () => ({
      clients: [{ id: uuid(), flow: 'xtls-rprx-vision', email: 'user@example' }],
      decryption: 'none',
    }),
  },
  {
    protocol: 'vmess',
    kind: 'inbound',
    label: 'VMess 服务端',
    color: '#059669',
    defaultPort: 443,
    stream: true,
    fields: [
      {
        key: 'clients',
        label: 'clients 客户端列表 (JSON)',
        type: 'json',
        placeholder: '[{"id":"UUID","security":"auto"}]',
      },
    ],
    makeDefaults: () => ({ clients: [{ id: uuid(), security: 'auto' }] }),
  },
  {
    protocol: 'trojan',
    kind: 'inbound',
    label: 'Trojan 服务端',
    color: '#0d9488',
    defaultPort: 443,
    stream: true,
    fields: [
      {
        key: 'clients',
        label: 'clients 客户端列表 (JSON)',
        type: 'json',
        placeholder: '[{"password":"your-password"}]',
      },
    ],
    makeDefaults: () => ({ clients: [{ password: 'change-me' }] }),
  },
  {
    protocol: 'shadowsocks',
    kind: 'inbound',
    label: 'Shadowsocks 服务端',
    color: '#65a30d',
    defaultPort: 8388,
    stream: false,
    fields: [
      {
        key: 'clients',
        label: 'clients 客户端列表 (JSON)',
        type: 'json',
        placeholder: '[{"method":"aes-256-gcm","password":"pwd"}]',
      },
    ],
    makeDefaults: () => ({ clients: [{ method: 'aes-256-gcm', password: 'change-me' }] }),
  },

  // ---------------- 出站 ----------------
  {
    protocol: 'vless',
    kind: 'outbound',
    label: 'VLESS 节点',
    color: '#10b981',
    stream: true,
    fields: [
      {
        key: 'vnext',
        label: 'vnext 服务器列表 (JSON)',
        type: 'json',
        help: 'users[].flow 在 Reality+Vision 下填 xtls-rprx-vision',
        placeholder:
          '[{"address":"example.com","port":443,"users":[{"id":"UUID","flow":"xtls-rprx-vision"}]}]',
      },
    ],
    makeDefaults: () => ({
      vnext: [
        {
          address: 'example.com',
          port: 443,
          users: [{ id: uuid(), flow: 'xtls-rprx-vision', encryption: 'none' }],
        },
      ],
    }),
  },
  {
    protocol: 'vmess',
    kind: 'outbound',
    label: 'VMess 节点',
    color: '#059669',
    stream: true,
    fields: [
      {
        key: 'vnext',
        label: 'vnext 服务器列表 (JSON)',
        type: 'json',
        placeholder: '[{"address":"example.com","port":443,"users":[{"id":"UUID","security":"auto"}]}]',
      },
    ],
    makeDefaults: () => ({
      vnext: [{ address: 'example.com', port: 443, users: [{ id: uuid(), security: 'auto' }] }],
    }),
  },
  {
    protocol: 'trojan',
    kind: 'outbound',
    label: 'Trojan 节点',
    color: '#0d9488',
    stream: true,
    fields: [
      {
        key: 'servers',
        label: 'servers 服务器列表 (JSON)',
        type: 'json',
        placeholder: '[{"address":"example.com","port":443,"password":"pwd"}]',
      },
    ],
    makeDefaults: () => ({ servers: [{ address: 'example.com', port: 443, password: 'change-me' }] }),
  },
  {
    protocol: 'shadowsocks',
    kind: 'outbound',
    label: 'Shadowsocks 节点',
    color: '#65a30d',
    stream: false,
    fields: [
      {
        key: 'servers',
        label: 'servers 服务器列表 (JSON)',
        type: 'json',
        placeholder: '[{"address":"example.com","port":8388,"method":"aes-256-gcm","password":"pwd"}]',
      },
    ],
    makeDefaults: () => ({
      servers: [{ address: 'example.com', port: 8388, method: 'aes-256-gcm', password: 'change-me' }],
    }),
  },
  {
    protocol: 'freedom',
    kind: 'outbound',
    label: 'Freedom (直连)',
    color: '#f59e0b',
    stream: false,
    fields: [
      { key: 'domainStrategy', label: 'domainStrategy', type: 'select', options: ['', 'AsIs', 'UseIP', 'UseIPv4', 'UseIPv6'] },
      { key: 'redirect', label: 'redirect (重定向到)', type: 'text', placeholder: '127.0.0.1:3366' },
    ],
    makeDefaults: () => ({ domainStrategy: 'AsIs' }),
  },
  {
    protocol: 'blackhole',
    kind: 'outbound',
    label: 'Blackhole (黑洞)',
    color: '#6b7280',
    stream: false,
    fields: [
      { key: 'responseType', label: '响应类型', type: 'select', options: ['none', 'http'] },
    ],
    makeDefaults: () => ({ responseType: 'none' }),
  },
  {
    protocol: 'dns',
    kind: 'outbound',
    label: 'DNS 出站',
    color: '#d946ef',
    stream: false,
    fields: [
      {
        key: 'settingsJson',
        label: 'settings (JSON，可留空)',
        type: 'json',
        placeholder: '{"network":"tcp","address":"1.1.1.1"}',
      },
    ],
    makeDefaults: () => ({}),
  },
];

export function defOf(protocol: string, kind: NodeKindLite): ProtocolDef | undefined {
  return PROTOCOL_DEFS.find((d) => d.protocol === protocol && d.kind === kind);
}

type NodeKindLite = 'inbound' | 'outbound';

export { FINGERPRINTS };
