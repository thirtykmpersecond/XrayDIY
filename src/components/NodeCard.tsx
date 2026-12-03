import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { XNode } from '../types';
import { defOf } from '../xray/protocolDefs';

export default function NodeCard({ data, selected }: NodeProps<XNode>) {
  const def = defOf(data.protocol, data.kind);
  const color = data.external ? '#f59e0b' : (def?.color ?? '#888');
  const label = data.external ? '外部引用（反向代理）' : (def?.label ?? data.protocol);

  return (
    <div className={`xnode ${selected ? 'selected' : ''} ${data.external ? 'external' : ''}`}>
      <div className="head" style={{ background: `${color}22`, borderLeft: `3px solid ${color}` }}>
        <span className="kind-tag">{data.kind === 'inbound' ? '入站' : '出站'}</span>
        <span>{label}</span>
      </div>
      <div className="body">
        <div className="tag-line">{data.tag}</div>
        {data.external ? (
          <div className="meta" style={{ marginTop: 4 }}>
            {data.externalNote ?? '真实出站定义在其他配置文件中，不会写入本配置的 outbounds'}
          </div>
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
