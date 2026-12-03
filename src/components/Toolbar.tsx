import { useStore } from '../store/useStore';

interface Props {
  onImport: () => void;
  onExport: () => void;
  onPair: () => void;
  onClear: () => void;
  nodeCount: number;
  edgeCount: number;
}

export default function Toolbar({ onImport, onExport, onPair, onClear, nodeCount, edgeCount }: Props) {
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const docCount = useStore((s) => s.documents.length);

  return (
    <header className="toolbar">
      <div className="logo">
        <span className="dot" />
        Xray DIY · 可视化配置生成器
      </div>
      <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>
        文档 {docCount} · 节点 {nodeCount} · 路由 {edgeCount}
      </span>
      <div className="spacer" />
      <div className="toolbar-group">
        <button onClick={undo} disabled={!canUndo} title="撤销 (Ctrl+Z)">↶ 撤销</button>
        <button onClick={redo} disabled={!canRedo} title="重做 (Ctrl+Shift+Z / Ctrl+Y)">↷ 重做</button>
        <button onClick={onImport}>导入配置</button>
        <button onClick={onPair} title="从服务端入站生成客户端，或从客户端出站生成服务端骨架">配对生成</button>
        <button className="primary" onClick={onExport}>生成 / 预览配置</button>
        <button className="danger ghost" onClick={onClear}>清空</button>
      </div>
    </header>
  );
}
