import { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '../store/useStore';
import { buildClientFromServer, buildServerFromClient } from '../xray/pairgen';
import type { XDocument, XNode } from '../types';

type Direction = 's2c' | 'c2s';

const PROXY_PROTOS = ['vless', 'vmess', 'trojan', 'shadowsocks'];

export default function PairGenModal({ onClose, onToast }: { onClose: () => void; onToast: (m: string) => void }) {
  const { documents, addDocument } = useStore(
    useShallow((s) => ({
      documents: s.documents,
      addDocument: s.addDocument,
    })),
  );
  const [direction, setDirection] = useState<Direction>('s2c');
  const [docId, setDocId] = useState('');
  const [nodeId, setNodeId] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState('');

  const source: XDocument | undefined = documents.find((d) => d.id === docId) ?? documents[0];

  const candidates: XNode[] = useMemo(() => {
    if (!source) return [];
    return source.nodes.filter((n) =>
      PROXY_PROTOS.includes(n.data.protocol) &&
      !n.data.external &&
      (direction === 's2c' ? n.data.kind === 'inbound' : n.data.kind === 'outbound'),
    );
  }, [source, direction]);

  const selectedNode = candidates.find((n) => n.id === nodeId) ?? candidates[0];

  const generate = () => {
    setError('');
    if (!source || !selectedNode) {
      setError('请先选择源文档和代理节点');
      return;
    }
    try {
      const result =
        direction === 's2c'
          ? buildClientFromServer(source, selectedNode.id, address)
          : buildServerFromClient(source, selectedNode.id);
      addDocument({
        name: result.document.name,
        role: result.document.role,
        nodes: result.document.nodes,
        edges: result.document.edges,
        globals: result.document.globals,
      });
      setNotes(result.notes);
      onToast(`已生成配对配置：${result.document.name}`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header>
          配对生成：server ⇄ client
          <span className="spacer" />
          <button className="ghost" onClick={onClose}>关闭</button>
        </header>
        <div className="body">
          {documents.length === 0 ? (
            <div className="empty-inspect">请先导入至少一份配置文件</div>
          ) : (
            <>
              <div className="field">
                <label>生成方向</label>
                <select value={direction} onChange={(e) => { setDirection(e.target.value as Direction); setNodeId(''); setNotes([]); }}>
                  <option value="s2c">服务端 → 客户端（从 VLESS/VMess/Trojan/SS 入站推导本地代理）</option>
                  <option value="c2s">客户端 → 服务端（从代理出站生成服务端骨架，私钥等需补全）</option>
                </select>
              </div>

              <div className="field">
                <label>源配置文件</label>
                <select value={source?.id ?? ''} onChange={(e) => { setDocId(e.target.value); setNodeId(''); }}>
                  {documents.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}（{d.role}，{d.nodes.length} 节点）</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>{direction === 's2c' ? '服务端入站节点' : '客户端出站节点'}</label>
                {candidates.length === 0 ? (
                  <div className="issue warn">该文档中没有符合条件的代理节点</div>
                ) : (
                  <select value={selectedNode?.id ?? ''} onChange={(e) => setNodeId(e.target.value)}>
                    {candidates.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.data.tag} · {n.data.protocol}
                        {n.data.kind === 'inbound' ? ` :${n.data.port ?? ''}` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {direction === 's2c' && (
                <div className="field">
                  <label>服务器地址（域名或 IP，对应客户端 vnext.address）</label>
                  <input type="text" placeholder="example.com" value={address} onChange={(e) => setAddress(e.target.value)} />
                </div>
              )}

              {error && <div className="issue error">✕ {error}</div>}
              {notes.length > 0 && (
                <div className="issues">
                  {notes.map((n, i) => <div key={i} className="issue warn">⚠ {n}</div>)}
                  <div className="issue ok">新配置已加入工作区，可在顶部文档条切换查看</div>
                </div>
              )}
            </>
          )}
        </div>
        <footer>
          <button className="primary" onClick={generate} disabled={documents.length === 0}>生成配对配置</button>
          <span style={{ color: 'var(--text-faint)', fontSize: 11.5 }}>
            生成结果是新文档，不会修改源配置；Reality 公钥可由私钥自动推导，反向生成时私钥以占位符给出
          </span>
        </footer>
      </div>
    </div>
  );
}
