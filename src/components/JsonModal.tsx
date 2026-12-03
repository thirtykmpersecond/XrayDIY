import { useMemo, useState } from 'react';
import { useStore } from '../store/useStore';
import { buildConfig, validate } from '../xray/generator';
import type { XDocument } from '../types';

function DocPane({ doc }: { doc: XDocument }) {
  const [copied, setCopied] = useState(false);
  const issues = useMemo(() => validate(doc.nodes, doc.edges, doc.globals), [doc]);
  const json = useMemo(() => JSON.stringify(buildConfig(doc.nodes, doc.edges, doc.globals), null, 2), [doc]);
  const hasError = issues.some((i) => i.level === 'error');

  const copy = async () => {
    await navigator.clipboard.writeText(json);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const download = () => {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${doc.name || 'xray-config'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="issues">
        {issues.length === 0 && <div className="issue ok">✓ 结构校验通过，未发现问题</div>}
        {issues.map((i, idx) => (
          <div key={idx} className={`issue ${i.level}`}>
            {i.level === 'error' ? '✕ 错误' : '⚠ 提醒'}：{i.message}
          </div>
        ))}
      </div>
      <textarea readOnly value={json} style={{ minHeight: 340 }} />
      <div className="cmd-box">
        官方校验命令（本地有 xray 二进制时执行）：<br />
        <strong style={{ color: 'var(--text)' }}>xray -test -config {doc.name || 'xray-config'}.json</strong>
        {hasError && <div style={{ color: '#fca5a5', marginTop: 6 }}>当前存在错误项，配置大概率无法通过 xray -test</div>}
      </div>
      <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
        <button className="primary" onClick={copy}>{copied ? '已复制 ✓' : '复制 JSON'}</button>
        <button onClick={download}>下载 .json</button>
      </div>
    </>
  );
}

export default function JsonModal({ onClose }: { onClose: () => void; onToast: (m: string) => void }) {
  const documents = useStore((s) => s.documents);
  const [tab, setTab] = useState(0);
  const doc = documents[Math.min(tab, Math.max(0, documents.length - 1))];

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <header>
          生成的 Xray 配置（按文档分别导出）
          <span className="spacer" />
          <button className="ghost" onClick={onClose}>关闭</button>
        </header>
        <div className="body">
          {documents.length === 0 ? (
            <div className="empty-inspect">工作区没有可导出的配置</div>
          ) : (
            <>
              <div className="docbar" style={{ padding: '0 0 12px', borderBottom: 'none' }}>
                {documents.map((d, i) => (
                  <button key={d.id} className={`doc-chip ${i === tab ? 'active' : ''}`} onClick={() => setTab(i)}>
                    {d.name}
                    <span className="doc-stat">{d.role}</span>
                  </button>
                ))}
              </div>
              {doc && <DocPane doc={doc} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
