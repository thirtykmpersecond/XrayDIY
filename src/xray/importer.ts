import type { DocRole, Globals, RuleEdge, RuleCondition, StreamState, XNode, XNodeData } from '../types';
import { defaultStream, uuid } from './protocolDefs';

export interface ImportResult {
  nodes: XNode[];
  edges: RuleEdge[];
  globals: Globals;
  warnings: string[];
}

export const DEFAULT_GLOBALS: Globals = {
  loglevel: 'warning',
  errorLog: '',
  accessLog: '',
  dnsLog: false,
  routingDomainStrategy: '',
  dnsJson: '',
  reverseJson: '',
  globalRulesJson: '',
};

const JSON_FIELDS = new Set(['clients', 'vnext', 'servers', 'settingsJson']);

function reverseSettings(protocol: string, settings: Record<string, unknown> | undefined): Record<string, unknown> {
  const s: Record<string, unknown> = { ...(settings ?? {}) };
  if (protocol === 'blackhole') {
    const resp = s.response as { type?: string } | undefined;
    return { responseType: resp?.type ?? 'none' };
  }
  if (protocol === 'dns') {
    return Object.keys(s).length ? { settingsJson: JSON.stringify(s, null, 2) } : {};
  }
  for (const [k, v] of Object.entries(s)) {
    if (JSON_FIELDS.has(k) && (typeof v === 'object')) s[k] = JSON.stringify(v, null, 2);
  }
  return s;
}

function reverseStream(ss: Record<string, unknown> | undefined, kind: 'inbound' | 'outbound'): StreamState | undefined {
  if (!ss) return undefined;
  const st: StreamState = {
    ...defaultStream(),
    network: (ss.network as StreamState['network']) ?? 'tcp',
    security: (ss.security as StreamState['security']) ?? 'none',
  };
  const tls = ss.tlsSettings as Record<string, unknown> | undefined;
  if (tls) {
    st.tlsServerName = tls.serverName as string;
    st.tlsFingerprint = tls.fingerprint as string;
    st.tlsAllowInsecure = tls.allowInsecure as boolean;
    st.tlsMinVersion = tls.minVersion as string;
    st.tlsAlpn = Array.isArray(tls.alpn) ? (tls.alpn as string[]).join('\n') : undefined;
    st.tlsCertsJson = tls.certificates ? JSON.stringify(tls.certificates, null, 2) : undefined;
  }
  const reality = ss.realitySettings as Record<string, unknown> | undefined;
  if (reality && kind === 'inbound') {
    st.rDest = reality.dest as string;
    st.rServerNames = Array.isArray(reality.serverNames) ? (reality.serverNames as string[]).join('\n') : undefined;
    st.rPrivateKey = reality.privateKey as string;
    st.rShortIds = Array.isArray(reality.shortIds) ? (reality.shortIds as string[]).join('\n') : undefined;
  } else if (reality) {
    st.rServerName = reality.serverName as string;
    st.rPublicKey = reality.publicKey as string;
    st.rShortId = reality.shortId as string;
    st.rFingerprint = reality.fingerprint as string;
    st.rSpiderX = reality.spiderX as string;
  }
  const ws = ss.wsSettings as Record<string, unknown> | undefined;
  if (ws) {
    st.wsPath = ws.path as string;
    st.wsHost = (ws.headers as Record<string, string> | undefined)?.Host;
  }
  const grpc = ss.grpcSettings as Record<string, unknown> | undefined;
  if (grpc) {
    st.grpcServiceName = grpc.serviceName as string;
    st.grpcMultiMode = grpc.multiMode as boolean;
  }
  return st;
}

const MODELED_RULE_KEYS = new Set(['type', 'inboundTag', 'outboundTag', 'domain', 'ip', 'port', 'network', 'protocol']);

export function importConfig(raw: unknown): ImportResult {
  if (typeof raw !== 'object' || raw === null) throw new Error('配置根节点必须是 JSON 对象');
  const cfg = raw as Record<string, unknown>;
  const warnings: string[] = [];
  const nodes: XNode[] = [];
  const tagToNodeId = new Map<string, string>();

  let inY = 0;
  let outY = 0;
  const place = (kind: 'inbound' | 'outbound') =>
    kind === 'inbound' ? { x: 40, y: (inY++ * 170) } : { x: 820, y: (outY++ * 170) };

  const makeNode = (item: Record<string, unknown>, kind: 'inbound' | 'outbound'): XNode => {
    const protocol = String(item.protocol ?? 'unknown');
    const tag = String(item.tag ?? `${protocol}-${kind === 'inbound' ? 'in' : 'out'}-${uuid().slice(0, 4)}`);
    const data: XNodeData = {
      kind,
      protocol,
      tag,
      listen: item.listen as string | undefined,
      port: typeof item.port === 'number' ? item.port : undefined,
      settings: reverseSettings(protocol, item.settings as Record<string, unknown> | undefined),
      stream: reverseStream(item.streamSettings as Record<string, unknown> | undefined, kind),
    };
    const node: XNode = { id: uuid(), type: 'xnode', position: place(kind), data };
    tagToNodeId.set(tag, node.id);
    return node;
  };

  const rawInbounds = (cfg.inbounds as Record<string, unknown>[] | undefined) ?? [];
  const rawOutbounds = (cfg.outbounds as Record<string, unknown>[] | undefined) ?? [];
  for (const ib of rawInbounds) nodes.push(makeNode(ib, 'inbound'));
  for (const ob of rawOutbounds) nodes.push(makeNode(ob, 'outbound'));

  // 收集反向代理标签：入站 clients[].reverse.tag，以及顶层 reverse 块中的 bridge/portal tag
  const reverseTags = new Set<string>();
  for (const ib of rawInbounds) {
    const clients = (ib.settings as { clients?: { reverse?: { tag?: string } }[] } | undefined)?.clients ?? [];
    for (const c of clients) if (c.reverse?.tag) reverseTags.add(c.reverse.tag);
  }
  const reverseBlock = cfg.reverse as
    | { bridges?: { tag?: string }[]; portals?: { tag?: string }[] }
    | undefined;
  for (const b of reverseBlock?.bridges ?? []) if (b.tag) reverseTags.add(b.tag);
  for (const p of reverseBlock?.portals ?? []) if (p.tag) reverseTags.add(p.tag);

  // 为「被规则引用但本文件未定义」的出站标签创建外部引用节点（典型：reverse 反向代理）
  const ensureExternalNode = (tag: string, note: string): string => {
    const existing = tagToNodeId.get(tag);
    if (existing) return existing;
    const data: XNodeData = {
      kind: 'outbound',
      protocol: 'reverse',
      tag,
      settings: {},
      external: true,
      externalNote: note,
    };
    const node: XNode = { id: uuid(), type: 'xnode', position: place('outbound'), data };
    nodes.push(node);
    tagToNodeId.set(tag, node.id);
    return node.id;
  };

  // 路由规则 → 连线
  const edges: RuleEdge[] = [];
  const globalRules: Record<string, unknown>[] = [];
  const rules = (cfg.routing as { rules?: Record<string, unknown>[] } | undefined)?.rules ?? [];
  rules.forEach((rule, idx) => {
    const inTags = (rule.inboundTag as string[] | undefined) ?? [];
    const outTag = rule.outboundTag as string | undefined;
    const cond: RuleCondition = {
      domainText: Array.isArray(rule.domain) ? (rule.domain as string[]).join('\n') : undefined,
      ipText: Array.isArray(rule.ip) ? (rule.ip as string[]).join('\n') : undefined,
      port: rule.port as string | undefined,
      network: (rule.network as RuleCondition['network']) ?? undefined,
      sniffProtocol: Array.isArray(rule.protocol) ? (rule.protocol as string[]).join('\n') : undefined,
    };
    const extra: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rule)) if (!MODELED_RULE_KEYS.has(k)) extra[k] = v;
    if (Object.keys(extra).length) cond.rawJson = JSON.stringify(extra, null, 2);

    if (!(inTags.length && outTag)) {
      globalRules.push(rule);
      return;
    }

    // 出站标签在本文件没有对应 outbound：若是反向代理标签则静默建外部引用节点，否则告警并建占位节点
    if (!tagToNodeId.has(outTag)) {
      const isReverse = reverseTags.has(outTag);
      ensureExternalNode(
        outTag,
        isReverse
          ? '反向代理引用：真实出站定义在隧道另一端的配置文件中，不会写入本配置的 outbounds'
          : '本配置未定义该出站，仅作引用占位，不会写入 outbounds',
      );
      if (!isReverse) {
        warnings.push(
          `规则 #${idx + 1}: 出站标签 "${outTag}" 在本配置中没有对应 outbound，已创建外部引用占位节点`,
        );
      }
    }

    let allMatched = true;
    inTags.forEach((inTag, j) => {
      const source = tagToNodeId.get(inTag);
      const target = tagToNodeId.get(outTag);
      if (!source || !target) {
        allMatched = false;
        warnings.push(
          `规则 #${idx + 1}: tag 未命中 (inbound="${inTag}" outbound="${outTag}")，已原样保留到全局规则`,
        );
        return;
      }
      edges.push({
        id: `e-${idx}-${j}-${uuid().slice(0, 6)}`,
        source,
        target,
        type: 'rule',
        data: { ...cond },
      });
    });
    if (!allMatched) globalRules.push(rule);
  });

  const log = (cfg.log as Record<string, unknown> | undefined) ?? {};
  const routing = (cfg.routing as Record<string, unknown> | undefined) ?? {};
  const globals: Globals = {
    ...DEFAULT_GLOBALS,
    loglevel: (log.loglevel as Globals['loglevel']) ?? 'warning',
    errorLog: log.error as string ?? '',
    accessLog: log.access as string ?? '',
    dnsLog: Boolean(log.dnsLog),
    routingDomainStrategy: (routing.domainStrategy as Globals['routingDomainStrategy']) ?? '',
    dnsJson: cfg.dns ? JSON.stringify(cfg.dns, null, 2) : '',
    reverseJson: cfg.reverse ? JSON.stringify(cfg.reverse, null, 2) : '',
    globalRulesJson: globalRules.length ? JSON.stringify(globalRules, null, 2) : '',
  };

  return { nodes, edges, globals, warnings };
}

/** 启发式判断配置角色：client（本地代理入站+代理出站）/ server（对外入站）/ mixed */
export function detectRole(raw: unknown): DocRole {
  if (typeof raw !== 'object' || raw === null) return 'mixed';
  const cfg = raw as Record<string, unknown>;
  const inbounds = (cfg.inbounds as { protocol?: string }[] | undefined) ?? [];
  const outbounds = (cfg.outbounds as { protocol?: string }[] | undefined) ?? [];
  const inProtos = inbounds.map((i) => i.protocol ?? '');
  const outProtos = outbounds.map((o) => o.protocol ?? '');
  const proxyProtos = ['vless', 'vmess', 'trojan', 'shadowsocks'];

  const hasLocalProxyIn = inProtos.some((p) => p === 'socks' || p === 'http');
  const hasProxyOut = outProtos.some((p) => proxyProtos.includes(p));
  const hasServerIn = inProtos.some((p) => proxyProtos.includes(p));
  const hasReverse = Boolean(cfg.reverse);

  if (hasLocalProxyIn && (hasProxyOut || hasReverse)) return 'client';
  if (hasServerIn || hasReverse) return 'server';
  if (hasProxyOut) return 'client';
  return 'mixed';
}
