import type { DocRole } from '../types';
import { useStore } from '../store/useStore';

const ROLE_LABEL: Record<DocRole, string> = {
  server: '服务端',
  client: '客户端',
  mixed: '混合',
};

const ROLE_COLOR: Record<DocRole, string> = {
  server: '#ef4444',
  client: '#22c55e',
  mixed: '#9aa3b8',
};

export default function DocBar() {
  const { documents, activeDocId, setActiveDoc, setDocRole, removeDocument, renameDocument } = useStore();

  if (documents.length === 0) return null;

  const totalNodes = documents.reduce((n, d) => n + d.nodes.length, 0);
  const totalEdges = documents.reduce((n, d) => n + d.edges.length, 0);

  return (
    <div className="docbar">
      <button
        className={`doc-chip ${activeDocId === null ? 'active' : ''}`}
        onClick={() => setActiveDoc(null)}
        title="在同一画布显示全部配置文件"
      >
        全部视图
        <span className="doc-stat">{totalNodes} 节点 / {totalEdges} 路由</span>
      </button>

      {documents.map((d) => (
        <div key={d.id} className={`doc-chip ${activeDocId === d.id ? 'active' : ''}`} onClick={() => setActiveDoc(d.id)}>
          <span className="doc-dot" style={{ background: ROLE_COLOR[d.role] }} title={ROLE_LABEL[d.role]} />
          <input
            className="doc-name"
            value={d.name}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => renameDocument(d.id, e.target.value)}
          />
          <select
            className="doc-role"
            value={d.role}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setDocRole(d.id, e.target.value as DocRole)}
            title="配置角色"
          >
            <option value="server">服务端</option>
            <option value="client">客户端</option>
            <option value="mixed">混合</option>
          </select>
          <span className="doc-stat">{d.nodes.length}/{d.edges.length}</span>
          <button
            className="doc-del"
            title="从工作区移除该配置"
            onClick={(e) => {
              e.stopPropagation();
              if (window.confirm(`从工作区移除「${d.name}」？`)) removeDocument(d.id);
            }}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
