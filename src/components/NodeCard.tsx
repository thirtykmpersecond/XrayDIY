import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { XNode } from '../types';
import { useStore } from '../store/useStore';
import { defOf } from '../xray/protocolDefs';

const DOC_COLORS = ['#4f8cff', '#22c55e', '#f59e0b', '#d946ef', '#06b6d4', '#f97316', '#84cc16'];

export function docColor(docId: string, docIds: string[]): string {
  const idx = Math.max(0, docIds.indexOf(docId));
  return DOC_COLORS[idx % DOC_COLORS.length];
}

export default function NodeCard({ data, selected }: NodeProps<XNode>) {
  const documents = useStore((s) => s.documents);
  const def = defOf(data.protocol, data.kind);
  const color = data.external ? '#f59e0b' : (def?.color ?? '#888');
  const label = data.external ? '外部引用（反向代理）' : (def?.label ?? data.protocol);
  const owner = documents.find((d) => d.id === data.docId);

  // 跨文档解析：外部引用标签是否在另一份配置里有真实定义
  let resolvedIn: string | undefined;
  if (data.external) {
    for (const d of documents) {
      if (d.id === data.docId) continue;
      if (d.nodes.some((n) => !n.data.external && n.data.tag === data.tag)) {
        resolvedIn = d.name;
        break;
      }
    }
  }

  return (
    <div className={`xnode ${selected ? 'selected' : ''} ${data.external ? 'external' : ''}`}>
      <div className="head" style={{ background: `${color}22`, borderLeft: `3px solid ${color}` }}>
        <span className="kind-tag">{data.kind === 'inbound' ? '入站' : '出站'}</span>
        <span>{label}</span>
        {owner && (
          <span
            className="doc-badge"
            style={{
              borderColor: docColor(owner.id, documents.map((d) => d.id)),
              color: docColor(owner.id, documents.map((d) => d.id)),
            }}
            title={`属于配置文件：${owner.name}`}
          >
            {owner.name}
          </span>
        )}
      </div>
      <div className="body">
        <div className="tag-line">{data.tag}</div>
        {data.external ? (
          <>
            <div className="meta" style={{ marginTop: 4 }}>
              {resolvedIn
                ? `✓ 真实定义在「${resolvedIn}」中`
                : (data.externalNote ?? '真实出站定义在其他配置文件中，不会写入本配置的 outbounds')}
            </div>
          </>
        ) : (
          <>
            {data.kind === 'inbound' && (
              <div className="meta">
                {data.listen ?? '0.0.0.0'}:{data.port ?? '—'}
              </div>
            )}
            {data.kind === 'outbound' && data.protocol === 'vless' && (
              <div className="meta">{extractRemote(data.settings)}</div>
            )}
            {data.stream && (
              <div className="stream-badge">
                {data.stream.network} · {data.stream.security === 'none' ? '无加密' : data.stream.security}
              </div>
            )}
          </>
        )}
      </div>

      {data.kind === 'inbound' && (
        <Handle type="source" position={Position.Right} id="out" />
      )}
      {data.kind === 'outbound' && (
        <Handle type="target" position={Position.Left} id="in" />
      )}
    </div>
  );
}

function extractRemote(settings: Record<string, unknown>): string {
  try {
    const vnext = settings.vnext as { address?: string; port?: number }[] | undefined;
    if (Array.isArray(vnext) && vnext[0]) return `${vnext[0].address}:${vnext[0].port ?? ''}`;
  } catch { /* ignore */ }
  return '';
}
