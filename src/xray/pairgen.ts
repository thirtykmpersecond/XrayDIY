import { x25519 } from '@noble/curves/ed25519.js';
import type { DocRole, Globals, RuleEdge, StreamState, XDocument, XNode, XNodeData } from '../types';
import { DEFAULT_GLOBALS } from './importer';
import { defaultStream, uuid } from './protocolDefs';

/* ---------------- base64url 与 Reality 公钥推导 ---------------- */

function b64urlDecode(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64urlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Xray x25519 私钥 → 公钥；失败（占位符/非法长度）返回 null */
export function deriveX25519PublicKey(privateKey: string | undefined): string | null {
  if (!privateKey) return null;
  try {
    const priv = b64urlDecode(privateKey.trim());
    if (priv.length !== 32) return null;
    return b64urlEncode(x25519.getPublicKey(priv));
  } catch {
    return null;
  }
}

const firstLine = (text: string | undefined): string | undefined => text?.split(/\n/).map((s) => s.trim()).find(Boolean);

/* ---------------- 节点构造工具 ---------------- */

function makeNode(
  kind: 'inbound' | 'outbound',
  protocol: string,
  tag: string,
  settings: Record<string, unknown>,
  stream: StreamState | undefined,
  extra: Partial<XNodeData> = {},
): XNode {
  return {
    id: uuid(),
    type: 'xnode',
    position: kind === 'inbound' ? { x: 40, y: 80 } : { x: 820, y: 80 },
    data: {
      kind,
      protocol,
      tag,
      port: kind === 'inbound' ? extra.port : undefined,
      listen: kind === 'inbound' ? (extra.listen ?? '127.0.0.1') : undefined,
      settings,
      stream,
      docId: '',
      ...extra,
    },
  };
}

function edgeBetween(source: XNode, target: XNode): RuleEdge {
  return {
    id: `edge-${uuid()}`,
    source: source.id,
    target: target.id,
    type: 'rule',
    data: {},
  } as RuleEdge;
}

function doc(name: string, role: DocRole, nodes: XNode[], edges: RuleEdge[], globals: Globals = { ...DEFAULT_GLOBALS }): XDocument {
  return { id: uuid(), name, role, nodes, edges, globals };
}

/* ---------------- Stream 转换 ---------------- */

function serverStreamToClient(st: StreamState | undefined): StreamState | undefined {
  if (!st) return undefined;
  const out: StreamState = { ...defaultStream(), network: st.network, security: st.security };
  if (st.security === 'reality') {
    out.rServerName = firstLine(st.rServerNames) ?? '';
    out.rShortId = firstLine(st.rShortIds) ?? '';
    out.rFingerprint = 'chrome';
    const pub = deriveX25519PublicKey(st.rPrivateKey);
    out.rPublicKey = pub ?? 'REPLACE_WITH_xray_x25519_public_key';
  }
  if (st.security === 'tls') {
    out.tlsServerName = st.tlsServerName;
    out.tlsFingerprint = st.tlsFingerprint || 'chrome';
    out.tlsAlpn = st.tlsAlpn;
  }
  if (st.network === 'ws') {
    out.wsPath = st.wsPath;
    out.wsHost = st.wsHost;
  }
  if (st.network === 'grpc') {
    out.grpcServiceName = st.grpcServiceName;
    out.grpcMultiMode = st.grpcMultiMode;
  }
  return out;
}

function clientStreamToServer(st: StreamState | undefined): StreamState | undefined {
  if (!st) return undefined;
  const out: StreamState = { ...defaultStream(), network: st.network, security: st.security };
  if (st.security === 'reality') {
    const sni = st.rServerName ?? 'www.example.com';
    out.rDest = `${sni}:443`;
    out.rServerNames = sni;
    out.rShortIds = st.rShortId ?? '0123abcd';
    out.rPrivateKey = 'REPLACE_WITH_xray_x25519_private_key';
  }
  if (st.security === 'tls') {
    out.tlsServerName = st.tlsServerName;
    out.tlsCertsJson = '[\n  { "certificateFile": "/etc/xray/fullchain.pem", "keyFile": "/etc/xray/privkey.pem" }\n]';
  }
  if (st.network === 'ws') {
    out.wsPath = st.wsPath;
    out.wsHost = st.wsHost;
  }
  if (st.network === 'grpc') {
    out.grpcServiceName = st.grpcServiceName;
    out.grpcMultiMode = st.grpcMultiMode;
  }
  return out;
}

/* ---------------- Server → Client ---------------- */

export interface PairResult {
  document: XDocument;
  notes: string[];
}

export function buildClientFromServer(source: XDocument, inboundId: string, serverAddress: string): PairResult {
  const inbound = source.nodes.find((n) => n.id === inboundId);
  if (!inbound || inbound.data.kind !== 'inbound') throw new Error('请选择一个服务端入站节点');
  const proto = inbound.data.protocol;
  const proxyProtos = ['vless', 'vmess', 'trojan', 'shadowsocks'];
  if (!proxyProtos.includes(proto)) throw new Error(`暂不支持从 ${proto} 入站生成客户端`);

  const notes: string[] = [];
  const address = serverAddress.trim() || 'SERVER_ADDRESS（请填写服务器域名或 IP）';
  if (!serverAddress.trim()) notes.push('服务器地址为占位符，导出前请替换为真实域名或 IP');
  const port = inbound.data.port ?? 443;
  const s = inbound.data.settings;

  let proxySettings: Record<string, unknown> = {};
  if (proto === 'vless' || proto === 'vmess') {
    const clients = typeof s.clients === 'string' ? JSON.parse(s.clients) : (s.clients ?? []);
    const key = proto === 'vless' ? 'vnext' : 'vnext';
    proxySettings = {
      [key]: [
        {
          address,
          port,
          users: clients.map((c: Record<string, unknown>) => {
            const u: Record<string, unknown> = { id: c.id };
            if (proto === 'vless') {
              u.flow = c.flow ?? 'xtls-rprx-vision';
              u.encryption = c.encryption ?? 'none';
            } else {
              u.security = c.security ?? 'auto';
            }
            return u;
          }),
        },
      ],
    };
  } else if (proto === 'trojan') {
    const clients = typeof s.clients === 'string' ? JSON.parse(s.clients) : (s.clients ?? []);
    proxySettings = {
      servers: clients.map((c: Record<string, unknown>) => ({ address, port, password: c.password })),
    };
  } else if (proto === 'shadowsocks') {
    const clients = typeof s.clients === 'string' ? JSON.parse(s.clients) : (s.clients ?? []);
    proxySettings = {
      servers: clients.map((c: Record<string, unknown>) => ({
        address,
        port,
        method: c.method,
        password: c.password,
      })),
    };
  }

  const clientStream = serverStreamToClient(inbound.data.stream);
  if (clientStream?.security === 'reality' && clientStream.rPublicKey?.startsWith('REPLACE_')) {
    notes.push('服务端私钥为占位符，无法自动推导 Reality 公钥，请手动填写 publicKey');
  }

  const socksIn = makeNode('inbound', 'socks', 'socks-in', { udp: true, auth: 'noauth' }, undefined, {
    port: 10808,
    listen: '127.0.0.1',
  });
  const proxyOut = makeNode('outbound', proto, `${proto}-proxy`, proxySettings, clientStream);
  const directOut = makeNode('outbound', 'freedom', 'direct', { domainStrategy: 'AsIs' }, undefined);
  const edges = [edgeBetween(socksIn, proxyOut), edgeBetween(socksIn, directOut)];

  return {
    document: doc(`${source.name}-client`, 'client', [socksIn, proxyOut, directOut], edges),
    notes,
  };
}

/* ---------------- Client → Server ---------------- */

export function buildServerFromClient(source: XDocument, outboundId: string): PairResult {
  const outbound = source.nodes.find((n) => n.id === outboundId);
  if (!outbound || outbound.data.kind !== 'outbound') throw new Error('请选择一个客户端代理出站节点');
  const proto = outbound.data.protocol;
  const proxyProtos = ['vless', 'vmess', 'trojan', 'shadowsocks'];
  if (!proxyProtos.includes(proto)) throw new Error(`暂不支持从 ${proto} 出站生成服务端`);

  const notes: string[] = [];
  const s = outbound.data.settings;
  const firstServer = (): { address: string; port: number; raw: Record<string, unknown> } => {
    const list = (s.vnext as Record<string, unknown>[] | undefined) ?? (s.servers as Record<string, unknown>[] | undefined) ?? [];
    const first = list[0] ?? {};
    return {
      address: String(first.address ?? '0.0.0.0'),
      port: Number(first.port ?? 443),
      raw: first,
    };
  };
  const { port } = firstServer();

  let inboundSettings: Record<string, unknown> = {};
  if (proto === 'vless') {
    const vnext = s.vnext as { users?: Record<string, unknown>[] }[] | undefined;
    const users = vnext?.[0]?.users ?? [];
    inboundSettings = {
      clients: users.map((u) => ({ id: u.id, flow: u.flow ?? 'xtls-rprx-vision', email: u.email ?? 'user@example' })),
      decryption: 'none',
    };
  } else if (proto === 'vmess') {
    const vnext = s.vnext as { users?: Record<string, unknown>[] }[] | undefined;
    const users = vnext?.[0]?.users ?? [];
    inboundSettings = { clients: users.map((u) => ({ id: u.id, security: u.security ?? 'auto' })) };
  } else if (proto === 'trojan') {
    const servers = s.servers as { password?: string }[] | undefined;
    inboundSettings = { clients: (servers ?? []).map((sv) => ({ password: sv.password ?? 'change-me' })) };
  } else if (proto === 'shadowsocks') {
    const servers = s.servers as { method?: string; password?: string }[] | undefined;
    inboundSettings = {
      clients: (servers ?? []).map((sv) => ({ method: sv.method ?? 'aes-256-gcm', password: sv.password ?? 'change-me' })),
    };
  }

  const serverStream = clientStreamToServer(outbound.data.stream);
  if (serverStream?.security === 'reality') notes.push('Reality privateKey 为占位符，请用 xray x25519 生成后替换，并把对应公钥填回客户端');
  if (serverStream?.security === 'tls') notes.push('TLS 证书路径为占位符，请替换为真实证书');

  const proxyIn = makeNode('inbound', proto, `${proto}-in`, inboundSettings, serverStream, {
    port,
    listen: '0.0.0.0',
  });
  const directOut = makeNode('outbound', 'freedom', 'direct', { domainStrategy: 'AsIs' }, undefined);
  const edges = [edgeBetween(proxyIn, directOut)];

  return {
    document: doc(`${source.name}-server`, 'server', [proxyIn, directOut], edges),
    notes,
  };
}
