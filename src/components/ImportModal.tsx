import { useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { importConfig } from '../xray/importer';
import { CLIENT_EXAMPLE, SERVER_EXAMPLE } from '../examples';

export default function ImportModal({ onClose, onToast }: { onClose: () => void; onToast: (m: string) => void }) {
  const loadGraph = useStore((s) => s.loadGraph);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const doImport = (rawText: string) => {
    setError('');
    setWarnings([]);
    try {
      const parsed = JSON.parse(rawText);
      const result = importConfig(parsed);
      loadGraph(result.nodes, result.edges, result.globals);
      setWarnings(result.warnings);
      if (result.warnings.length === 0) {
        onToast(`导入成功：${result.nodes.length} 个节点，${result.edges.length} 条路由`);
        onClose();
      }
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const onFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const t = String(reader.result ?? '');
      setText(t);
      doImport(t);
    };
    reader.readAsText(file);
  };

  const loadExample = (ex: unknown) => {
    const t = JSON.stringify(ex, null, 2);
    setText(t);
    doImport(t);
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header>
          导入现有 Xray 配置
          <span className="spacer" />
          <button className="ghost" onClick={onClose}>关闭</button>
        </header>
        <div className="body">
          <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <button onClick={() => fileRef.current?.click()}>选择文件…</button>
            <button onClick={() => loadExample(CLIENT_EXAMPLE)}>载入客户端示例</button>
            <button onClick={() => loadExample(SERVER_EXAMPLE)}>载入服务端示例</button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
            />
          </div>
          <textarea
            placeholder='粘贴完整 Xray config.json（含 inbounds / outbounds / routing）…'
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {error && <div className="issue error" style={{ marginTop: 10 }}>✕ {error}</div>}
          {warnings.length > 0 && (
            <div style={{ marginTop: 10 }} className="issues">
              {warnings.map((w, i) => <div key={i} className="issue warn">⚠ {w}</div>)}
              <div className="issue ok">已导入画布（带告警），可继续编辑</div>
            </div>
          )}
        </div>
        <footer>
          <button className="primary" onClick={() => doImport(text)}>解析并导入</button>
          <span style={{ color: 'var(--text-faint)', fontSize: 11.5 }}>
            入站/出站会还原为节点，routing.rules 还原为连线，无法图形化的规则进入右侧「全局路由规则」
          </span>
        </footer>
      </div>
    </div>
  );
}
