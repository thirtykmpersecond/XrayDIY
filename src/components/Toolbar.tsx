interface Props {
  onImport: () => void;
  onExport: () => void;
  onClear: () => void;
  nodeCount: number;
  edgeCount: number;
}

export default function Toolbar({ onImport, onExport, onClear, nodeCount, edgeCount }: Props) {
  return (
    <header className="toolbar">
      <div className="logo">
        <span className="dot" />
        Xray DIY · 可视化配置生成器
      </div>
      <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>
        节点 {nodeCount} · 路由 {edgeCount}
      </span>
      <div className="spacer" />
      <div className="toolbar-group">
        <button onClick={onImport}>导入 JSON</button>
        <button className="primary" onClick={onExport}>生成 / 预览配置</button>
        <button className="danger ghost" onClick={onClear}>清空</button>
      </div>
    </header>
  );
}
