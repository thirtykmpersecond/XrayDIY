import { create } from 'zustand';
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type EdgeChange,
  type NodeChange,
} from '@xyflow/react';
import type {
  DocRole,
  Globals,
  RuleCondition,
  RuleEdge,
  XDocument,
  XNode,
  XNodeData,
} from '../types';
import { DEFAULT_GLOBALS } from '../xray/importer';
import { defaultStream, defOf, uuid } from '../xray/protocolDefs';

interface Snapshot {
  documents: XDocument[];
}

const HISTORY_LIMIT = 100;

interface BuilderState {
  documents: XDocument[];
  /** null = 显示全部文档 */
  activeDocId: string | null;
  past: Snapshot[];
  future: Snapshot[];

  // 文档管理
  addDocument: (doc: Omit<XDocument, 'id'> & { id?: string }, activate?: boolean) => string;
  removeDocument: (id: string) => void;
  renameDocument: (id: string, name: string) => void;
  setDocRole: (id: string, role: DocRole) => void;
  setActiveDoc: (id: string | null) => void;

  // 图操作（自动路由到节点所属文档）
  onNodesChange: (changes: NodeChange<XNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<RuleEdge>[]) => void;
  onConnect: (conn: Connection) => void;
  addNode: (kind: 'inbound' | 'outbound', protocol: string, position: { x: number; y: number }) => void;
  updateNode: (id: string, patch: Partial<XNodeData>) => void;
  removeNode: (id: string) => void;
  updateEdgeData: (id: string, patch: Partial<RuleCondition>) => void;
  setGlobals: (patch: Partial<Globals>, docId?: string) => void;
  clearAll: () => void;
  undo: () => void;
  redo: () => void;
  pushHistory: () => void;
}

/** 按 协议+类型 前缀计算最小可用编号，删除节点后编号会被复用 */
function nextTag(protocol: string, kind: 'inbound' | 'outbound', nodes: XNode[]): string {
  const prefix = `${protocol}-${kind === 'inbound' ? 'in' : 'out'}-`;
  const used = new Set<number>();
  for (const n of nodes) {
    if (n.data.protocol === protocol && n.data.kind === kind && n.data.tag.startsWith(prefix)) {
      const num = Number(n.data.tag.slice(prefix.length));
      if (Number.isInteger(num) && num > 0) used.add(num);
    }
  }
  let i = 1;
  while (used.has(i)) i++;
  return prefix + i;
}

export const useStore = create<BuilderState>((set, get) => {
  // 同一事件循环内的多次 commit 合并为一条历史
  let pending = false;
  const commit = () => {
    if (pending) return;
    pending = true;
    const snap: Snapshot = { documents: get().documents };
    queueMicrotask(() => {
      pending = false;
      set((s) => ({
        past: [...s.past, snap].slice(-HISTORY_LIMIT),
        future: [],
      }));
    });
  };

  const findDocIndexByNode = (nodeId: string) =>
    get().documents.findIndex((d) => d.nodes.some((n) => n.id === nodeId));
  const findDocIndexByEdge = (edgeId: string) =>
    get().documents.findIndex((d) => d.edges.some((e) => e.id === edgeId));

  const mutateDoc = (docId: string, fn: (d: XDocument) => XDocument) =>
    set((s) => ({
      documents: s.documents.map((d) => (d.id === docId ? fn(d) : d)),
    }));

  return {
    documents: [],
    activeDocId: null,
    past: [],
    future: [],

    pushHistory: commit,

    undo: () =>
      set((s) => {
        if (!s.past.length) return s;
        const prev = s.past[s.past.length - 1];
        return {
          documents: prev.documents,
          activeDocId:
            s.activeDocId && prev.documents.some((d) => d.id === s.activeDocId) ? s.activeDocId : null,
          past: s.past.slice(0, -1),
          future: [{ documents: s.documents }, ...s.future].slice(0, HISTORY_LIMIT),
        };
      }),

    redo: () =>
      set((s) => {
        if (!s.future.length) return s;
        const next = s.future[0];
        return {
          documents: next.documents,
          activeDocId:
            s.activeDocId && next.documents.some((d) => d.id === s.activeDocId) ? s.activeDocId : null,
          future: s.future.slice(1),
          past: [...s.past, { documents: s.documents }].slice(-HISTORY_LIMIT),
        };
      }),

    addDocument: (doc, activate = true) => {
      const id = doc.id ?? uuid();
      const full: XDocument = { ...(doc as XDocument), id };
      // 给节点/连线补上所属文档 id
      full.nodes = full.nodes.map((n) => ({ ...n, data: { ...n.data, docId: id } }));
      full.edges = full.edges.map((e) => ({ ...e, docId: id } as RuleEdge));
      commit();
      set((s) => ({
        documents: [...s.documents, full],
        activeDocId: activate ? id : s.activeDocId,
      }));
      return id;
    },

    removeDocument: (id) => {
      commit();
      set((s) => ({
        documents: s.documents.filter((d) => d.id !== id),
        activeDocId: s.activeDocId === id ? null : s.activeDocId,
      }));
    },

    renameDocument: (id, name) => {
      commit();
      mutateDoc(id, (d) => ({ ...d, name }));
    },

    setDocRole: (id, role) => {
      commit();
      mutateDoc(id, (d) => ({ ...d, role }));
    },

    setActiveDoc: (id) => set({ activeDocId: id }),

    onNodesChange: (changes) => {
      if (changes.some((c) => c.type === 'remove')) commit();
      const byDoc = new Map<string, NodeChange<XNode>[]>();
      for (const c of changes) {
        if (!('id' in c)) continue; // add 类型变更携带 item 而非 id
        const idx = findDocIndexByNode(c.id);
        if (idx < 0) continue;
        const docId = get().documents[idx].id;
        byDoc.set(docId, [...(byDoc.get(docId) ?? []), c]);
      }
      set((s) => ({
        documents: s.documents.map((d) =>
          byDoc.has(d.id) ? { ...d, nodes: applyNodeChanges(byDoc.get(d.id)!, d.nodes) } : d,
        ),
      }));
    },

    onEdgesChange: (changes) => {
      if (changes.some((c) => c.type === 'remove')) commit();
      const byDoc = new Map<string, EdgeChange<RuleEdge>[]>();
      for (const c of changes) {
        if (!('id' in c)) continue;
        const idx = findDocIndexByEdge(c.id);
        if (idx < 0) continue;
        const docId = get().documents[idx].id;
        byDoc.set(docId, [...(byDoc.get(docId) ?? []), c]);
      }
      set((s) => ({
        documents: s.documents.map((d) =>
          byDoc.has(d.id) ? { ...d, edges: applyEdgeChanges(byDoc.get(d.id)!, d.edges) } : d,
        ),
      }));
    },

    onConnect: (conn) => {
      const srcIdx = findDocIndexByNode(conn.source);
      const dstIdx = findDocIndexByNode(conn.target);
      if (srcIdx < 0 || srcIdx !== dstIdx) return; // 不允许跨文档连线
      const doc = get().documents[srcIdx];
      commit();
      const edge: RuleEdge = {
        ...conn,
        id: `edge-${uuid()}`,
        type: 'rule',
        data: {},
        docId: doc.id,
      } as RuleEdge;
      mutateDoc(doc.id, (d) => ({ ...d, edges: addEdge(edge, d.edges) }));
    },

    addNode: (kind, protocol, position) => {
      const def = defOf(protocol, kind);
      if (!def) return;
      // 没有文档时自动创建一份
      let docId = get().activeDocId ?? get().documents[0]?.id;
      if (!docId) {
        docId = uuid();
        const fresh: XDocument = {
          id: docId,
          name: '未命名配置',
          role: 'mixed',
          nodes: [],
          edges: [],
          globals: { ...DEFAULT_GLOBALS },
        };
        set((s) => ({ documents: [...s.documents, fresh], activeDocId: docId! }));
      }
      commit();
      const doc = get().documents.find((d) => d.id === docId)!;
      const data: XNodeData = {
        kind,
        protocol,
        tag: nextTag(protocol, kind, doc.nodes),
        port: kind === 'inbound' ? def.defaultPort : undefined,
        listen: kind === 'inbound' ? '127.0.0.1' : undefined,
        settings: def.makeDefaults(),
        stream: def.stream ? defaultStream() : undefined,
        docId: doc.id,
      };
      const node: XNode = { id: uuid(), type: 'xnode', position, data };
      mutateDoc(doc.id, (d) => ({ ...d, nodes: [...d.nodes, node] }));
    },

    updateNode: (id, patch) => {
      const idx = findDocIndexByNode(id);
      if (idx < 0) return;
      const doc = get().documents[idx];
      commit();
      mutateDoc(doc.id, (d) => ({
        ...d,
        nodes: d.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)),
      }));
    },

    removeNode: (id) => {
      const idx = findDocIndexByNode(id);
      if (idx < 0) return;
      const doc = get().documents[idx];
      commit();
      mutateDoc(doc.id, (d) => ({
        ...d,
        nodes: d.nodes.filter((n) => n.id !== id),
        edges: d.edges.filter((e) => e.source !== id && e.target !== id),
      }));
    },

    updateEdgeData: (id, patch) => {
      const idx = findDocIndexByEdge(id);
      if (idx < 0) return;
      const doc = get().documents[idx];
      commit();
      mutateDoc(doc.id, (d) => ({
        ...d,
        edges: d.edges.map((e) =>
          e.id === id ? { ...e, data: { ...(e.data ?? {}), ...patch } } : e,
        ),
      }));
    },

    setGlobals: (patch, docId) => {
      const target = docId ?? get().activeDocId ?? get().documents[0]?.id;
      if (!target) return;
      commit();
      mutateDoc(target, (d) => ({ ...d, globals: { ...d.globals, ...patch } }));
    },

    clearAll: () => {
      commit();
      set({ documents: [], activeDocId: null });
    },
  };
});
