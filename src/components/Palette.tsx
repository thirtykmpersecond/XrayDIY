import { PROTOCOL_DEFS } from '../xray/protocolDefs';

export const DND_MIME = 'application/x-xray-proto';

export default function Palette() {
  const inbounds = PROTOCOL_DEFS.filter((d) => d.kind === 'inbound');
  const outbounds = PROTOCOL_DEFS.filter((d) => d.kind === 'outbound');

  const onDragStart = (e: React.DragEvent, protocol: string, kind: 'inbound' | 'outbound') => {
    e.dataTransfer.setData(DND_MIME, JSON.stringify({ protocol, kind }));
    e.dataTransfer.effectAllowed = 'move';
  };

  const renderItem = (protocol: string, kind: 'inbound' | 'outbound', label: string, color: string) => (
    <div
      key={`${kind}-${protocol}`}
      className="palette-item"
      draggable
      onDragStart={(e) => onDragStart(e, protocol, kind)}
      style={{ borderLeftColor: color }}
      title={`拖拽到画布，或双击添加 ${label}`}
    >
      <span className="swatch" style={{ background: color }} />
      <span className="name">{label}</span>
      <span className="proto">{protocol}</span>
    </div>
  );

  return (
    <aside className="palette">
      <h3>入站 Inbounds</h3>
      {inbounds.map((d) => renderItem(d.protocol, d.kind, d.label, d.color))}
      <h3>出站 Outbounds</h3>
      {outbounds.map((d) => renderItem(d.protocol, d.kind, d.label, d.color))}
      <div className="palette-hint">
        拖拽节点到画布；从入站节点右侧圆点拖线到出站节点左侧圆点，即可创建一条路由规则。
      </div>
    </aside>
  );
}
