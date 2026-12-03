import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '../store/useStore';
import { buildConfig, validate } from '../xray/generator';

export default function JsonModal({ onClose, onToast }: { onClose: () => void; onToast: (m: string) => void }) {
  const { nodes, edges, globals } = useStore(
    useShallow((s) => ({ nodes: s.nodes, edges: s.edges, globals: s.globals })),
  );
  const issues = useMemo(() => validate(nodes, edges, globals), [nodes, edges, globals]);
  const json = useMemo(() => JSON.stringify(buildConfig(nodes, edges, globals), null, 2), [nodes, edges, globals]);
  const [copied, setCopied] = useState(false);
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
    a.download = 'xray-config.json';
    a.click();
    URL.revokeObjectURL(url);
    onToast('已下载 xray-config.json');
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <header>
          生成的 Xray 配置
          <span className="spacer" />
          <button className="ghost" onClick={onClose}>关闭</button>
        </header>
        <div className="body">
          <div className="issues">
            {issues.length === 0 && <div className="issue ok">✓ 结构校验通过，未发现问题</div>}
            {issues.map((i, idx) => (
              <div key={idx} className={`issue ${i.level}`}>
                {i.level === 'error' ? '✕ 错误' : '⚠ 提醒'}：{i.message}
              </div>
            ))}
          </div>
          <textarea readOnly value={json} style={{ minHeight: 380 }} />
          <div className="cmd-box">
            官方校验命令（本地有 xray 二进制时执行）：<br />
            <strong style={{ color: 'var(--text)' }}>xray -test -config xray-config.json</strong>
            {hasError && <div style={{ color: '#fca5a5', marginTop: 6 }}>当前存在错误项，配置大概率无法通过 xray -test</div>}
          </div>
        </div>
        <footer>
          <button className="primary" onClick={copy}>{copied ? '已复制 ✓' : '复制 JSON'}</button>
          <button onClick={download}>下载 .json</button>
          <span className="spacer" style={{ flex: 1 }} />
          <span style={{ color: 'var(--text-faint)', fontSize: 11.5 }}>输出严格遵循 Xray 官方 JSON 结构，空字段已自动剔除</span>
        </footer>
      </div>
    </div>
  );
}
