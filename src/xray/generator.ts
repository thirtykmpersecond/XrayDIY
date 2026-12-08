import type {
  Globals,
  StreamState,
  ValidationIssue,
  XNode,
  XNodeData,
  RuleEdge,
} from '../types';

/** 递归清理：去掉 undefined / null / 空字符串 / 空数组 / 空对象，保留 false 和 0 */
export function clean<T>(value: T): T | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') return (value.trim() === '' ? undefined : value) as T;
  if (Array.isArray(value)) {
    const arr = value.map(clean).filter((v) => v !== undefined);
    return (arr.length ? arr : undefined) as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const c = clean(v);
      if (c !== undefined) out[k] = c;
    }
    return (Object.keys(out).length ? out : undefined) as T;
  }
  return value;
}

export function tryParseJson(text: string | undefined, label: string, issues: ValidationIssue[]): unknown | undefined {
  if (!text || !text.trim()) return undefined;
  try {
    return JSON.parse(text);
  } catch (e) {
    issues.push({ level: 'error', message: `${label} JSON 解析失败: ${(e as Error).message}` });
    return undefined;
  }
}

function splitLines(text: string | undefined): string[] | undefined {
  if (!text) return undefined;
  const arr = text.split(/[\n,，]/).map((s) => s.trim()).filter(Boolean);
  return arr.length ? arr : undefined;
}

function buildStream(s: StreamState, kind: 'inbound' | 'outbound'): Record<string, unknown> {
  const out: Record<string, unknown> = { network: s.network, security: s.security };

  if (s.security === 'tls') {
    const tls: Record<string, unknown> = {
      serverName: s.tlsServerName,
      allowInsecure: s.tlsAllowInsecure,
      minVersion: s.tlsMinVersion,
      fingerprint: s.tlsFingerprint,
      alpn: splitLines(s.tlsAlpn),
    };
    out.tlsSettings = tls;
  }

  if (s.security === 'reality') {
    if (kind === 'inbound') {
      out.realitySettings = {
        dest: s.rDest,
        serverNames: splitLines(s.rServerNames),
        privateKey: s.rPrivateKey,
        shortIds: splitLines(s.rShortIds),
      };
    } else {
      out.realitySettings = {
        serverName: s.rServerName,
        publicKey: s.rPublicKey,
        shortId: s.rShortId,
        fingerprint: s.rFingerprint,
        spiderX: s.rSpiderX,
      };
    }
  }

  if (s.network === 'ws') {
    out.wsSettings = {
      path: s.wsPath,
      ...(s.wsHost ? { headers: { Host: s.wsHost } } : {}),
    };
  }

  if (s.network === 'grpc') {
    out.grpcSettings = {
      serviceName: s.grpcServiceName,
      multiMode: s.grpcMultiMode,
    };
  }

  return clean(out) as Record<string, unknown>;
}

/** 协议特有的 settings 结构归一化 */
function normalizeSettings(data: XNodeData, issues: ValidationIssue[]): Record<string, unknown> {
  const s = { ...data.settings };

  if (data.protocol === 'blackhole') {
    const t = s.responseType as string | undefined;
    return t && t !== 'none' ? { response: { type: t } } : {};
  }
  if (data.protocol === 'dns') {
    const raw = s.settingsJson as string | undefined;
    return (tryParseJson(raw, `节点 ${data.tag} 的 dns settings`, issues) as Record<string, unknown>) ?? {};
  }
  // 其余协议：json 类型字段在 Inspector 里可能以文本形式暂存，这里统一转换
  for (const [k, v] of Object.entries(s)) {
    const t = typeof v === 'string' ? v.trim() : '';
    if (t.startsWith('{') || t.startsWith('[')) {
      const parsed = tryParseJson(t, `节点 ${data.tag} 的 ${k}`, issues);
      if (parsed !== undefined) s[k] = parsed;
    }
  }
  return s;
}

function buildInbound(node: XNode, issues: ValidationIssue[]): Record<string, unknown> {
  const d = node.data;
  const obj: Record<string, unknown> = {
    tag: d.tag,
    ...(d.listen ? { listen: d.listen } : {}),
    port: d.port,
    protocol: d.protocol,
    settings: clean(normalizeSettings(d, issues)) ?? {},
  };
  if (d.stream) obj.streamSettings = buildStream(d.stream, 'inbound');
  return obj;
}

function buildOutbound(node: XNode, issues: ValidationIssue[]): Record<string, unknown> {
  const d = node.data;
  const obj: Record<string, unknown> = {
    tag: d.tag,
    protocol: d.protocol,
    settings: clean(normalizeSettings(d, issues)) ?? {},
  };
  if (d.stream) obj.streamSettings = buildStream(d.stream, 'outbound');
  return obj;
}

export function buildConfig(nodes: XNode[], edges: RuleEdge[], globals: Globals): Record<string, unknown> {
  const issues: ValidationIssue[] = [];
  // 外部引用节点（反向代理标签、API 虚拟节点等）只参与连线展示，不写入 inbounds / outbounds
  const inbounds = nodes
    .filter((n) => n.data.kind === 'inbound' && !n.data.external)
    .map((n) => buildInbound(n, issues));
  const outbounds = nodes
    .filter((n) => n.data.kind === 'outbound' && !n.data.external)
    .map((n) => buildOutbound(n, issues));

  const tagOf = (id: string) => nodes.find((n) => n.id === id)?.data.tag;

  const rules: Record<string, unknown>[] = [];
  for (const e of edges) {
    if (e.data?.inferredKind) continue;
    const inTag = tagOf(e.source);
    const outTag = tagOf(e.target);
    if (!inTag || !outTag) continue;
    const rule: Record<string, unknown> = {
      type: 'field',
      inboundTag: [inTag],
      outboundTag: outTag,
      domain: splitLines(e.data?.domainText),
      ip: splitLines(e.data?.ipText),
      port: e.data?.port,
      network: e.data?.network || undefined,
      protocol: splitLines(e.data?.sniffProtocol),
    };
    const extra = tryParseJson(e.data?.rawJson, `连线 ${inTag} → ${outTag} 的扩展条件`, issues);
    if (extra && typeof extra === 'object') Object.assign(rule, extra);
    rules.push(clean(rule) as Record<string, unknown>);
  }

  const globalRules = tryParseJson(globals.globalRulesJson, '全局路由规则', issues);
  if (Array.isArray(globalRules)) rules.push(...globalRules);

  const config: Record<string, unknown> = {
    log: clean({
      error: globals.errorLog,
      access: globals.accessLog,
      loglevel: globals.loglevel,
      dnsLog: globals.dnsLog,
    }) ?? { loglevel: globals.loglevel },
    inbounds,
    outbounds,
  };

  const dns = tryParseJson(globals.dnsJson, 'DNS 配置', issues);
  if (dns) config.dns = dns;

  const reverse = tryParseJson(globals.reverseJson, 'reverse 反向代理配置', issues);
  if (reverse) config.reverse = reverse;

  if (rules.length) {
    config.routing = clean({
      domainStrategy: globals.routingDomainStrategy || undefined,
      rules,
    });
  }

  return config;
}

export function validate(nodes: XNode[], edges: RuleEdge[], globals: Globals): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!nodes.some((n) => n.data.kind === 'inbound')) issues.push({ level: 'warn', message: '没有任何入站节点' });
  if (!nodes.some((n) => n.data.kind === 'outbound' && !n.data.external)) {
    issues.push({ level: 'error', message: '没有任何真实出站节点（外部引用节点不会写入 outbounds，Xray 至少需要一个 outbound）' });
  }

  const tags = new Map<string, number>();
  const ports = new Map<number, string>();
  for (const n of nodes) {
    const d = n.data;
    if (!d.tag?.trim()) issues.push({ level: 'error', message: '存在未命名 (tag 为空) 的节点' });
    tags.set(d.tag, (tags.get(d.tag) ?? 0) + 1);

    if (d.kind === 'inbound' && !d.external) {
      if (!d.port || d.port < 1 || d.port > 65535) {
        issues.push({ level: 'error', message: `入站 ${d.tag} 端口非法 (1-65535)` });
      } else {
        const prev = ports.get(d.port);
        if (prev) issues.push({ level: 'error', message: `端口冲突: ${prev} 与 ${d.tag} 都使用 ${d.port}` });
        ports.set(d.port, d.tag);
      }
    }

    // 检查 settings 内的 JSON 文本字段
    for (const [k, v] of Object.entries(d.settings)) {
      const t = typeof v === 'string' ? v.trim() : '';
      if (t.startsWith('{') || t.startsWith('[')) {
        try { JSON.parse(t); } catch (e) {
          issues.push({ level: 'error', message: `节点 ${d.tag} 的 ${k} 不是合法 JSON: ${(e as Error).message}` });
        }
      }
    }
    if (d.stream?.tlsCertsJson?.trim()) {
      try { JSON.parse(d.stream.tlsCertsJson); } catch (e) {
        issues.push({ level: 'error', message: `节点 ${d.tag} 的 TLS certificates JSON 非法: ${(e as Error).message}` });
      }
    }
  }
  for (const [tag, count] of tags) if (count > 1) issues.push({ level: 'error', message: `tag 重复: "${tag}" 出现 ${count} 次` });

  // 连线方向校验
  for (const e of edges) {
    const src = nodes.find((n) => n.id === e.source);
    const dst = nodes.find((n) => n.id === e.target);
    if (!src || !dst) continue;
    if (src.data.kind !== 'inbound' || dst.data.kind !== 'outbound') {
      issues.push({ level: 'error', message: `连线方向错误: ${src.data.tag} → ${dst.data.tag}（只允许 入站 → 出站）` });
    }
    if (e.data?.rawJson?.trim()) {
      try { JSON.parse(e.data.rawJson); } catch (err) {
        issues.push({ level: 'error', message: `连线 ${src.data.tag} → ${dst.data.tag} 扩展条件 JSON 非法: ${(err as Error).message}` });
      }
    }
  }

  // 孤立节点提示
  const connected = new Set(edges.flatMap((e) => [e.source, e.target]));
  for (const n of nodes) {
    if (!connected.has(n.id)) {
      issues.push({
        level: 'warn',
        message: n.data.external
          ? `外部引用节点 ${n.data.tag} 没有任何连线，不会出现在生成的配置中`
          : `节点 ${n.data.tag} 没有任何连线（不会产生路由规则，出站节点仍可作为默认出口）`,
      });
    }
  }

  if (globals.dnsJson?.trim()) {
    try { JSON.parse(globals.dnsJson); } catch (e) {
      issues.push({ level: 'error', message: `DNS 配置 JSON 非法: ${(e as Error).message}` });
    }
  }
  if (globals.globalRulesJson?.trim()) {
    try {
      const v = JSON.parse(globals.globalRulesJson);
      if (!Array.isArray(v)) issues.push({ level: 'error', message: '全局路由规则必须是规则数组 [ {...}, {...} ]' });
    } catch (e) {
      issues.push({ level: 'error', message: `全局路由规则 JSON 非法: ${(e as Error).message}` });
    }
  }
  if (globals.reverseJson?.trim()) {
    try { JSON.parse(globals.reverseJson); } catch (e) {
      issues.push({ level: 'error', message: `reverse 反向代理配置 JSON 非法: ${(e as Error).message}` });
    }
  }
  return issues;
}
