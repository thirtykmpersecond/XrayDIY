import { useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { detectRole, importConfig, parseJsonc } from '../xray/importer';
import { CLIENT_EXAMPLE, SERVER_EXAMPLE } from '../examples';

interface LoadedDoc {
  name: string;
  nodes: number;
  edges: number;
  warnings: string[];
}

export default function ImportModal({ onClose, onToast }: { onClose: () => void; onToast: (m: string) => void }) {
  const addDocument = useStore((s) => s.addDocument);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [lastWarnings, setLastWarnings] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<LoadedDoc[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const doImport = (rawText: string, name: string) => {
    setError('');
    try {
      const parsed = parseJsonc(rawText);
      const result = importConfig(parsed);
      const role = detectRole(parsed);
      addDocument({ name, role, nodes: result.nodes, edges: result.edges, globals: result.globals });
      setLastWarnings(result.warnings);
      setLoaded((l) => [
        ...l,
        { name, nodes: result.nodes.length, edges: result.edges.length, warnings: result.warnings },
      ]);
      onToast(`已加入工作区：${name}（${result.nodes.length} 节点 / ${result.edges.length} 路由）`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const onFiles = (files: FileList) => {
    Array.from(files).forEach((file, i) => {
      const reader = new FileReader();
      reader.onload = () => {
        const t = String(reader.result ?? '');
        setText(t);
        doImport(t, file.name.replace(/\.json$/i, ''));
      };
      reader.readAsText(file);
      void i;
    });
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header>
          导入 Xray 配置（可连续添加 server / client 多份文件）
          <span className="spacer" />
          <button className="ghost" onClick={onClose}>关闭</button>
        </header>
        <div className="body">
          <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
            <button className="primary" onClick={() => fileRef.current?.click()}>选择文件（可多选）…</button>
            <button onClick={() => doImport(JSON.stringify(CLIENT_EXAMPLE, null, 2), 'client-example')}>
              载入客户端示例
            </button>
            <button onClick={() => doImport(JSON.stringify(SERVER_EXAMPLE, null, 2), 'server-example')}>
              载入服务端示例
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => e.target.files && onFiles(e.target.files)}
            />
          </div>

          {loaded.length > 0 && (
            <div className="issues" style={{ marginBottom: 12 }}>
              {loaded.map((d, i) => (
                <div key={i} className="issue ok">
                  ✓ {d.name}：{d.nodes} 节点 / {d.edges} 路由
                  {d.warnings.length > 0 && `（${d.warnings.length} 条提醒）`}
                </div>
              ))}
            </div>
          )}

          <textarea
            placeholder='也可以直接粘贴完整 Xray config.json，点下方按钮加入工作区…'
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {error && <div className="issue error" style={{ marginTop: 10 }}>✕ {error}</div>}
          {lastWarnings.length > 0 && (
            <div style={{ marginTop: 10 }} className="issues">
              {lastWarnings.map((w, i) => <div key={i} className="issue warn">⚠ {w}</div>)}
            </div>
          )}
        </div>
        <footer>
          <button className="primary" onClick={() => text.trim() && doImport(text, `pasted-${Date.now().toString(36)}`)}>
            解析并加入工作区
          </button>
          <span style={{ color: 'var(--text-faint)', fontSize: 11.5 }}>
            每份文件成为一个独立文档，顶部文档条可切换/筛选；反向代理标签会在全部视图中自动跨文档解析
          </span>
        </footer>
      </div>
    </div>
  );
}
