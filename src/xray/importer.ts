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

/** 解析支持 //、/* *\/ 注释与尾随逗号的 JSON / JSONC 文本 */
export function parseJsonc(text: string): unknown {
  let out = '';
  let inStr = false;
  let esc = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') {
      inStr = true;
      out += ch;
    } else if (ch === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (ch === '/' && text[i + 1] === '*') {
      i += 2;
      while (i + 1 < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
    } else {
      out += ch;
    }
  }
  return JSON.parse(out.replace(/,\s*([}\]])/g, '$1'));
}

function isUnconditionalEdge(e: RuleEdge): boolean {
  const d = e.data;
  if (!d || d.inferredKind === 'reverse-binding' || d.inferredKind === 'default-outbound') return false;
  return !(d.domainText || d.ipText || d.port || d.network || d.sniffProtocol || d.rawJson);
}

export function importConfig(raw: unknown): ImportResult {
  if (typeof raw !== 'object' || raw === null) throw new Error('配置根节点必须是 JSON 对象');
  const cfg = raw as Record<string, unknown>;
  const warnings: string[] = [];
  const nodes: XNode[] = [];
  const inTagToNodeId = new Map<string, string>();
  const outTagToNodeId = new Map<string, string>();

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
    (kind === 'inbound' ? inTagToNodeId : outTagToNodeId).set(tag, node.id);
    return node;
  };

  const rawInbounds = (cfg.inbounds as Record<string, unknown>[] | undefined) ?? [];
  const rawOutbounds = (cfg.outbounds as Record<string, unknown>[] | undefined) ?? [];
  for (const ib of rawInbounds) nodes.push(makeNode(ib, 'inbound'));
  for (const ob of rawOutbounds) nodes.push(makeNode(ob, 'outbound'));

  // 收集反向代理标签与 API 标签
  const apiTag = (cfg.api as { tag?: string } | undefined)?.tag;
  const reverseTags = new Set<string>();
  for (const ib of rawInbounds) {
    const clients = (ib.settings as { clients?: { reverse?: { tag?: string } }[] } | undefined)?.clients ?? [];
    for (const c of clients) if (c.reverse?.tag) reverseTags.add(c.reverse.tag);
  }
  for (const ob of rawOutbounds) {
    const revTag = (ob.settings as { reverse?: { tag?: string } } | undefined)?.reverse?.tag;
    if (revTag) reverseTags.add(revTag);
  }
  const reverseBlock = cfg.reverse as
    | { bridges?: { tag?: string }[]; portals?: { tag?: string }[] }
    | undefined;
  for (const b of reverseBlock?.bridges ?? []) if (b.tag) reverseTags.add(b.tag);
  for (const p of reverseBlock?.portals ?? []) if (p.tag) reverseTags.add(p.tag);

  // 为「被规则或反向代理引用但本文件未定义」的标签创建外部引用占位节点
  const ensureExternalNode = (
    tag: string,
    kind: 'inbound' | 'outbound',
    protocol: string,
    note: string,
  ): string => {
    const map = kind === 'inbound' ? inTagToNodeId : outTagToNodeId;
    const existing = map.get(tag);
    if (existing) return existing;
    const data: XNodeData = {
      kind,
      protocol,
      tag,
      settings: {},
      external: true,
      externalNote: note,
    };
    const node: XNode = { id: uuid(), type: 'xnode', position: place(kind), data };
    nodes.push(node);
    map.set(tag, node.id);
    return node.id;
  };

  const edges: RuleEdge[] = [];
  const pureReverseInbounds = new Set<string>();

  // 入站 clients[].reverse.tag → 外部反向代理出站连线（仅展示）
  rawInbounds.forEach((ib, idx) => {
    const ibNode = nodes[idx];
    const clients = (ib.settings as { clients?: { reverse?: { tag?: string } }[] } | undefined)?.clients ?? [];
    const revClients = clients.filter((c) => Boolean(c.reverse?.tag));
    if (clients.length > 0 && revClients.length === clients.length) {
      pureReverseInbounds.add(ibNode.id);
    }
    for (const c of revClients) {
      const rTag = c.reverse!.tag!;
      const target = ensureExternalNode(
        rTag,
        'outbound',
        'reverse',
        '反向代理引用：真实出站定义在隧道另一端的配置文件中，不会写入本配置的 outbounds',
      );
      edges.push({
        id: `e-rev-${idx}-${rTag}-${uuid().slice(0, 6)}`,
        source: ibNode.id,
        target,
        type: 'rule',
        label: '反向代理',
        style: { strokeDasharray: '5 5' },
        data: { inferredKind: 'reverse-binding' },
      });
    }
  });

  // 出站 settings.reverse.tag → 外部反向代理入站连线（客户端反向代理写法，仅展示）
  rawOutbounds.forEach((ob, idx) => {
    const obNode = nodes[rawInbounds.length + idx];
    const rTag = (ob.settings as { reverse?: { tag?: string } } | undefined)?.reverse?.tag;
    if (!rTag) return;
    const source = ensureExternalNode(
      rTag,
      'inbound',
      'reverse',
      '反向代理虚拟入站（由出站 settings.reverse.tag 注册，不会写入本配置的 inbounds）',
    );
    edges.push({
      id: `e-rev-out-${idx}-${rTag}-${uuid().slice(0, 6)}`,
      source,
      target: obNode.id,
      type: 'rule',
      label: '反向代理',
      style: { strokeDasharray: '5 5' },
      data: { inferredKind: 'reverse-binding' },
    });
  });

  // 路由规则 → 连线
  const globalRules: Record<string, unknown>[] = [];
  const routingObj = cfg.routing as {
    rules?: Record<string, unknown>[];
    balancers?: { tag?: string; selector?: string[] }[];
  } | undefined;
  const rules = routingObj?.rules ?? [];
  const balancers = routingObj?.balancers ?? [];
  const realOutTags = nodes.filter((n) => n.data.kind === 'outbound' && !n.data.external).map((n) => n.data.tag);

  const resolveTargetTags = (rule: Record<string, unknown>): string[] => {
    if (typeof rule.outboundTag === 'string' && rule.outboundTag) return [rule.outboundTag];
    if (typeof rule.balancerTag === 'string' && rule.balancerTag) {
      const bal = balancers.find((b) => b.tag === rule.balancerTag);
      const selectors = bal?.selector ?? [];
      return realOutTags.filter((t) => selectors.some((prefix) => t.startsWith(prefix)));
    }
    return [];
  };

  const ensureOutboundTarget = (outTag: string, idx: number): string => {
    if (outTagToNodeId.has(outTag)) return outTagToNodeId.get(outTag)!;
    const isSpecial = reverseTags.has(outTag) || outTag === apiTag;
    const id = ensureExternalNode(
      outTag,
      'outbound',
      outTag === apiTag ? 'api' : 'reverse',
      outTag === apiTag
        ? 'Xray API 内置出站（不会写入 outbounds）'
        : reverseTags.has(outTag)
          ? '反向代理引用：真实出站定义在隧道另一端的配置文件中，不会写入本配置的 outbounds'
          : '本配置未定义该出站，仅作引用占位，不会写入 outbounds',
    );
    if (!isSpecial) {
      warnings.push(`规则 #${idx + 1}: 出站标签 "${outTag}" 在本配置中没有对应 outbound，已创建外部引用占位节点`);
    }
    return id;
  };

  rules.forEach((rule, idx) => {
    const rawIn = rule.inboundTag;
    const inTags = Array.isArray(rawIn) ? (rawIn as string[]) : typeof rawIn === 'string' && rawIn ? [rawIn] : [];
    const targetTags = resolveTargetTags(rule);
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

    if (!targetTags.length) {
      globalRules.push(rule);
      return;
    }

    // 无 inboundTag 的全局规则：保留到 globalRules，同时在画布上连接到所有常规入站
    if (!inTags.length) {
      globalRules.push(rule);
      const routableInbounds = nodes.filter(
        (n) => n.data.kind === 'inbound' && !pureReverseInbounds.has(n.id) && n.data.tag !== apiTag,
      );
      targetTags.forEach((outTag, k) => {
        const target = ensureOutboundTarget(outTag, idx);
        routableInbounds.forEach((ibNode, j) => {
          edges.push({
            id: `e-global-${idx}-${j}-${k}-${uuid().slice(0, 6)}`,
            source: ibNode.id,
            target,
            type: 'rule',
            style: { strokeDasharray: '4 4' },
            data: { ...cond, inferredKind: 'global-rule' },
          });
        });
      });
      return;
    }

    let allMatched = true;
    inTags.forEach((inTag, j) => {
      if (!inTagToNodeId.has(inTag) && (reverseTags.has(inTag) || inTag === apiTag)) {
        ensureExternalNode(
          inTag,
          'inbound',
          inTag === apiTag ? 'api' : 'reverse',
          inTag === apiTag ? 'Xray API 虚拟入站' : '反向代理虚拟入站',
        );
      }
      const source = inTagToNodeId.get(inTag);
      targetTags.forEach((outTag, k) => {
        const target = ensureOutboundTarget(outTag, idx);
        if (!source || !target) {
          allMatched = false;
          warnings.push(`规则 #${idx + 1}: tag 未命中 (inbound="${inTag}" outbound="${outTag}")，已原样保留到全局规则`);
          return;
        }
        edges.push({
          id: `e-${idx}-${j}-${k}-${uuid().slice(0, 6)}`,
          source,
          target,
          type: 'rule',
          data: { ...cond },
        });
      });
    });
    if (!allMatched) globalRules.push(rule);
  });

  // 为没有无条件兜底规则的常规入站补齐到 outbounds[0] 的默认出站连线
  const defaultOutbound = nodes.find((n) => n.data.kind === 'outbound' && !n.data.external);
  if (defaultOutbound) {
    for (const ibNode of nodes) {
      if (ibNode.data.kind !== 'inbound' || ibNode.data.external) continue;
      if (pureReverseInbounds.has(ibNode.id) || ibNode.data.tag === apiTag) continue;
      const hasCatchAll = edges.some((e) => e.source === ibNode.id && isUnconditionalEdge(e));
      if (!hasCatchAll) {
        edges.push({
          id: `e-default-${ibNode.id.slice(0, 6)}-${uuid().slice(0, 6)}`,
          source: ibNode.id,
          target: defaultOutbound.id,
          type: 'rule',
          label: '默认出站',
          style: { strokeDasharray: '5 5' },
          data: { inferredKind: 'default-outbound' },
        });
      }
    }
  }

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
