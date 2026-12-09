import { useShallow } from 'zustand/react/shallow';
import type { FieldDef, Globals, RuleCondition, RuleEdge, StreamState, XNode } from '../types';
import { useStore } from '../store/useStore';
import { defOf, FINGERPRINTS } from '../xray/protocolDefs';

function JsonHint({ value }: { value: unknown }) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    JSON.parse(value);
    return <div className="json-ok">✓ JSON 合法</div>;
  } catch (e) {
    return <div className="json-bad">✕ {(e as Error).message}</div>;
  }
}

function Field({
  def,
  value,
  onChange,
}: {
  def: FieldDef;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  if (def.type === 'bool') {
    return (
      <div className="field checkbox">
        <input
          id={`f-${def.key}`}
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
        />
        <label htmlFor={`f-${def.key}`}>{def.label}</label>
      </div>
    );
  }

  const strVal = typeof value === 'object' && value !== null ? JSON.stringify(value, null, 2) : (value as string) ?? '';

  return (
    <div className="field">
      <label>{def.label}</label>
      {def.type === 'select' ? (
        <select value={String(strVal)} onChange={(e) => onChange(e.target.value)}>
          {(def.options ?? []).map((o) => (
            <option key={o || '(空)'} value={o}>{o || '(空)'}</option>
          ))}
        </select>
      ) : def.type === 'json' || def.type === 'textlist' ? (
        <>
          <textarea
            value={strVal}
            placeholder={def.placeholder}
            onChange={(e) => onChange(e.target.value)}
            style={{ minHeight: def.type === 'json' ? 110 : 64 }}
          />
          {def.type === 'json' && <JsonHint value={strVal} />}
        </>
      ) : (
        <input
          type={def.type === 'number' ? 'number' : 'text'}
          value={strVal}
          placeholder={def.placeholder}
          onChange={(e) =>
            onChange(def.type === 'number' ? (e.target.value === '' ? undefined : Number(e.target.value)) : e.target.value)
          }
        />
      )}
      {def.help && <div className="help">{def.help}</div>}
    </div>
  );
}

function StreamEditor({ node }: { node: XNode }) {
  const updateNode = useStore((s) => s.updateNode);
  const st = node.data.stream!;
  const patch = (p: Partial<StreamState>) => updateNode(node.id, { stream: { ...st, ...p } });
  const isIn = node.data.kind === 'inbound';

  return (
    <>
      <h4>传输层 streamSettings</h4>
      <div className="row2">
        <div className="field">
          <label>传输协议 network</label>
          <select value={st.network} onChange={(e) => patch({ network: e.target.value as StreamState['network'] })}>
            {['tcp', 'ws', 'grpc', 'kcp', 'http'].map((n) => <option key={n}>{n}</option>)}
          </select>
        </div>
        <div className="field">
          <label>安全 security</label>
          <select value={st.security} onChange={(e) => patch({ security: e.target.value as StreamState['security'] })}>
            <option value="none">none</option>
            <option value="tls">tls</option>
            <option value="reality">reality</option>
          </select>
        </div>
      </div>

      {st.security === 'tls' && (
        <>
          <div className="field">
            <label>serverName / SNI</label>
            <input type="text" value={st.tlsServerName ?? ''} onChange={(e) => patch({ tlsServerName: e.target.value })} />
          </div>
          <div className="row2">
            <div className="field">
              <label>uTLS fingerprint</label>
              <select value={st.tlsFingerprint ?? ''} onChange={(e) => patch({ tlsFingerprint: e.target.value })}>
                {FINGERPRINTS.map((f) => <option key={f || '(空)'} value={f}>{f || '(空)'}</option>)}
              </select>
            </div>
            <div className="field">
              <label>minVersion</label>
              <input type="text" placeholder="1.2" value={st.tlsMinVersion ?? ''} onChange={(e) => patch({ tlsMinVersion: e.target.value })} />
            </div>
          </div>
          <div className="field">
            <label>ALPN（逗号或换行分隔）</label>
            <textarea value={st.tlsAlpn ?? ''} onChange={(e) => patch({ tlsAlpn: e.target.value })} style={{ minHeight: 50 }} />
          </div>
          <div className="field checkbox">
            <input id="allowInsecure" type="checkbox" checked={Boolean(st.tlsAllowInsecure)} onChange={(e) => patch({ tlsAllowInsecure: e.target.checked })} />
            <label htmlFor="allowInsecure">allowInsecure（允许不安全连接，仅调试用）</label>
          </div>
          {isIn && (
            <div className="field">
              <label>certificates 证书 (JSON 数组)</label>
              <textarea value={st.tlsCertsJson ?? ''} placeholder='[{"certificateFile":"...","keyFile":"..."}]' onChange={(e) => patch({ tlsCertsJson: e.target.value })} />
              <JsonHint value={st.tlsCertsJson} />
            </div>
          )}
        </>
      )}

      {st.security === 'reality' && isIn && (
        <>
          <div className="field">
            <label>dest（目标伪装站）</label>
            <input type="text" placeholder="www.example.com:443" value={st.rDest ?? ''} onChange={(e) => patch({ rDest: e.target.value })} />
          </div>
          <div className="field">
            <label>serverNames（换行分隔）</label>
            <textarea value={st.rServerNames ?? ''} onChange={(e) => patch({ rServerNames: e.target.value })} style={{ minHeight: 50 }} />
          </div>
          <div className="field">
            <label>privateKey（xray x25519 生成）</label>
            <input type="text" value={st.rPrivateKey ?? ''} onChange={(e) => patch({ rPrivateKey: e.target.value })} />
          </div>
          <div className="field">
            <label>shortIds（换行分隔）</label>
            <textarea value={st.rShortIds ?? ''} onChange={(e) => patch({ rShortIds: e.target.value })} style={{ minHeight: 50 }} />
          </div>
        </>
      )}

      {st.security === 'reality' && !isIn && (
        <>
          <div className="field">
            <label>serverName / SNI</label>
            <input type="text" placeholder="www.example.com" value={st.rServerName ?? ''} onChange={(e) => patch({ rServerName: e.target.value })} />
          </div>
          <div className="field">
            <label>publicKey</label>
            <input type="text" value={st.rPublicKey ?? ''} onChange={(e) => patch({ rPublicKey: e.target.value })} />
          </div>
          <div className="row2">
            <div className="field">
              <label>shortId</label>
              <input type="text" value={st.rShortId ?? ''} onChange={(e) => patch({ rShortId: e.target.value })} />
            </div>
            <div className="field">
              <label>fingerprint</label>
              <select value={st.rFingerprint ?? ''} onChange={(e) => patch({ rFingerprint: e.target.value })}>
                {FINGERPRINTS.map((f) => <option key={f || '(空)'} value={f}>{f || '(空)'}</option>)}
              </select>
            </div>
          </div>
          <div className="field">
            <label>spiderX</label>
            <input type="text" placeholder="/" value={st.rSpiderX ?? ''} onChange={(e) => patch({ rSpiderX: e.target.value })} />
          </div>
        </>
      )}

      {st.network === 'ws' && (
        <div className="row2">
          <div className="field">
            <label>ws path</label>
            <input type="text" placeholder="/ws" value={st.wsPath ?? ''} onChange={(e) => patch({ wsPath: e.target.value })} />
          </div>
          <div className="field">
            <label>Host 头</label>
            <input type="text" value={st.wsHost ?? ''} onChange={(e) => patch({ wsHost: e.target.value })} />
          </div>
        </div>
      )}

      {st.network === 'grpc' && (
        <div className="row2">
          <div className="field">
            <label>serviceName</label>
            <input type="text" value={st.grpcServiceName ?? ''} onChange={(e) => patch({ grpcServiceName: e.target.value })} />
          </div>
          <div className="field checkbox">
            <input id="grpcMulti" type="checkbox" checked={Boolean(st.grpcMultiMode)} onChange={(e) => patch({ grpcMultiMode: e.target.checked })} />
            <label htmlFor="grpcMulti">multiMode</label>
          </div>
        </div>
      )}
    </>
  );
}

function NodeInspector({ node }: { node: XNode }) {
  const { updateNode, removeNode } = useStore(
    useShallow((s) => ({ updateNode: s.updateNode, removeNode: s.removeNode })),
  );
  const def = defOf(node.data.protocol, node.data.kind);
  const d = node.data;
  const setSetting = (key: string, v: unknown) => updateNode(node.id, { settings: { ...d.settings, [key]: v } });

  return (
    <>
      <h2>{def?.label ?? d.protocol}</h2>
      <div className="sub">{d.kind === 'inbound' ? '入站节点 Inbound' : '出站节点 Outbound'} · 类型 {d.protocol}</div>

      <div className="field">
        <label>tag（唯一标识，路由规则靠它关联）</label>
        <input type="text" value={d.tag} onChange={(e) => updateNode(node.id, { tag: e.target.value })} />
      </div>

      {d.external && (
        <div className="issue warn" style={{ marginBottom: 8 }}>
          外部引用节点：{d.externalNote ?? '真实出站定义在其他配置文件中'}。
          它只用于展示连线关系，不会被写入本配置的 outbounds；修改 tag 需同步修改另一端配置。
        </div>
      )}

      {d.kind === 'inbound' && (
        <div className="row2">
          <div className="field">
            <label>listen 监听地址</label>
            <input type="text" value={d.listen ?? ''} placeholder="0.0.0.0" onChange={(e) => updateNode(node.id, { listen: e.target.value })} />
          </div>
          <div className="field">
            <label>port 端口</label>
            <input type="number" value={d.port ?? ''} onChange={(e) => updateNode(node.id, { port: e.target.value === '' ? undefined : Number(e.target.value) })} />
          </div>
        </div>
      )}

      {!d.external && (
        <>
          <h4>协议设置 settings</h4>
          {def?.fields.map((f) => (
            <Field key={f.key} def={f} value={d.settings[f.key]} onChange={(v) => setSetting(f.key, v)} />
          ))}

          {d.stream && <StreamEditor node={node} />}
        </>
      )}

      <button className="danger del-btn" onClick={() => removeNode(node.id)}>删除节点</button>
    </>
  );
}

function EdgeInspector({ edge }: { edge: RuleEdge }) {
  const { updateEdgeData, documents } = useStore(
    useShallow((s) => ({
      updateEdgeData: s.updateEdgeData,
      documents: s.documents,
    })),
  );
  const allNodes = documents.flatMap((d) => d.nodes);
  const src = allNodes.find((n) => n.id === edge.source)?.data.tag ?? edge.source;
  const dst = allNodes.find((n) => n.id === edge.target)?.data.tag ?? edge.target;
  const data = edge.data ?? {};

  return (
    <>
      <h2>路由规则</h2>
      <div className="sub">
        <strong>{src}</strong> → <strong>{dst}</strong>
      </div>
      {data.inferredKind && (
        <div className="issue warn" style={{ marginBottom: 10 }}>
          {data.inferredKind === 'default-outbound' && '自动推断：默认兜底出站（Xray 隐式发往第一个 outbound，导出时不写入 routing.rules）'}
          {data.inferredKind === 'global-rule' && '自动推断：来自无 inboundTag 的全局规则（原规则已保留在全局路由规则中，导出时不重复生成）'}
          {data.inferredKind === 'reverse-binding' && '自动推断：反向代理绑定（来自入站 clients[].reverse.tag，导出时不写入 routing.rules）'}
        </div>
      )}
      <div className="field">
        <label>domain 域名匹配（换行分隔，支持 geosite:、domain:、full:、keyword:）</label>
        <textarea value={data.domainText ?? ''} placeholder={'geosite:google\ndomain:example.com'} onChange={(e) => updateEdgeData(edge.id, { domainText: e.target.value })} />
      </div>
      <div className="field">
        <label>ip IP 匹配（换行分隔，支持 geoip:、cidr）</label>
        <textarea value={data.ipText ?? ''} placeholder={'geoip:cn\n192.168.0.0/16'} onChange={(e) => updateEdgeData(edge.id, { ipText: e.target.value })} />
      </div>
      <div className="row2">
        <div className="field">
          <label>port 端口</label>
          <input type="text" placeholder="443 或 1000-2000" value={data.port ?? ''} onChange={(e) => updateEdgeData(edge.id, { port: e.target.value })} />
        </div>
        <div className="field">
          <label>network</label>
          <select value={data.network ?? ''} onChange={(e) => updateEdgeData(edge.id, { network: e.target.value as RuleCondition['network'] })}>
            <option value="">(全部)</option>
            <option value="tcp">tcp</option>
            <option value="udp">udp</option>
            <option value="tcp,udp">tcp,udp</option>
          </select>
        </div>
      </div>
      <div className="field">
        <label>protocol 嗅探协议（逗号分隔：http/tls/bittorrent/quic…）</label>
        <input type="text" value={data.sniffProtocol ?? ''} onChange={(e) => updateEdgeData(edge.id, { sniffProtocol: e.target.value })} />
      </div>
      <div className="field">
        <label>扩展条件（原始 JSON，会合并进规则，可放 sourceTag/user/balancerTag 等）</label>
        <textarea value={data.rawJson ?? ''} placeholder='{"user":["alice@example"]}' onChange={(e) => updateEdgeData(edge.id, { rawJson: e.target.value })} />
        <JsonHint value={data.rawJson} />
      </div>
    </>
  );
}

function GlobalsInspector() {
  const { documents, activeDocId, setActiveDoc, setGlobals } = useStore(
    useShallow((s) => ({
      documents: s.documents,
      activeDocId: s.activeDocId,
      setActiveDoc: s.setActiveDoc,
      setGlobals: s.setGlobals,
    })),
  );
  const doc = documents.find((d) => d.id === activeDocId) ?? documents[0];
  if (!doc) {
    return (
      <div className="empty-inspect">
        工作区还没有配置文件。<br />点击左上角「导入配置」，或从左侧拖入节点开始构建。
      </div>
    );
  }
  const globals = doc.globals;
  return (
    <>
      <h2>全局设置</h2>
      <div className="sub">对应 {doc.name} 的 log / dns / reverse / routing 顶层块</div>
      {documents.length > 1 && (
        <div className="field">
          <label>正在编辑的配置文件</label>
          <select value={doc.id} onChange={(e) => setActiveDoc(e.target.value)}>
            {documents.map((d) => (
              <option key={d.id} value={d.id}>{d.name}（{d.role}）</option>
            ))}
          </select>
        </div>
      )}
      <h4>日志 log</h4>
      <div className="row2">
        <div className="field">
          <label>loglevel</label>
          <select value={globals.loglevel} onChange={(e) => setGlobals({ loglevel: e.target.value as Globals['loglevel'] })}>
            {['debug', 'info', 'warning', 'error', 'none'].map((l) => <option key={l}>{l}</option>)}
          </select>
        </div>
        <div className="field checkbox">
          <input id="dnsLog" type="checkbox" checked={globals.dnsLog} onChange={(e) => setGlobals({ dnsLog: e.target.checked })} />
          <label htmlFor="dnsLog">dnsLog</label>
        </div>
      </div>
      <div className="field">
        <label>error 日志路径</label>
        <input type="text" value={globals.errorLog} placeholder="/var/log/xray/error.log" onChange={(e) => setGlobals({ errorLog: e.target.value })} />
      </div>
      <div className="field">
        <label>access 日志路径</label>
        <input type="text" value={globals.accessLog} placeholder="/var/log/xray/access.log" onChange={(e) => setGlobals({ accessLog: e.target.value })} />
      </div>

      <h4>路由 routing</h4>
      <div className="field">
        <label>domainStrategy</label>
        <select value={globals.routingDomainStrategy} onChange={(e) => setGlobals({ routingDomainStrategy: e.target.value as Globals['routingDomainStrategy'] })}>
          {['', 'AsIs', 'UseIP', 'UseIPv4', 'UseIPv6'].map((l) => <option key={l || '(空)'} value={l}>{l || '(空)'}</option>)}
        </select>
      </div>
      <div className="field">
        <label>全局路由规则（无法用连线表达的规则，JSON 数组）</label>
        <textarea value={globals.globalRulesJson} placeholder='[{"type":"field","ip":["geoip:cn"],"outboundTag":"direct"}]' onChange={(e) => setGlobals({ globalRulesJson: e.target.value })} />
        <JsonHint value={globals.globalRulesJson} />
      </div>

      <h4>DNS（高级）</h4>
      <div className="field">
        <label>dns 完整配置块（JSON，留空则不输出）</label>
        <textarea value={globals.dnsJson} placeholder='{"servers":["1.1.1.1","localhost"]}' onChange={(e) => setGlobals({ dnsJson: e.target.value })} />
        <JsonHint value={globals.dnsJson} />
      </div>

      <h4>反向代理 reverse（高级）</h4>
      <div className="field">
        <label>顶层 reverse 配置块（JSON，留空则不输出；用于 bridges/portals 隧道）</label>
        <textarea value={globals.reverseJson} placeholder='{"bridges":[{"tag":"bridge"}],"portals":[]}' onChange={(e) => setGlobals({ reverseJson: e.target.value })} />
        <JsonHint value={globals.reverseJson} />
      </div>
    </>
  );
}

export default function Inspector({ selectedNode, selectedEdge }: { selectedNode?: XNode; selectedEdge?: RuleEdge }) {
  return (
    <aside className="inspector">
      {selectedNode ? (
        <NodeInspector node={selectedNode} />
      ) : selectedEdge ? (
        <EdgeInspector edge={selectedEdge} />
      ) : (
        <GlobalsInspector />
      )}
    </aside>
  );
}
