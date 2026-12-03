import { create } from 'zustand';
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type EdgeChange,
  type NodeChange,
} from '@xyflow/react';
import type { Globals, RuleCondition, RuleEdge, XNode, XNodeData } from '../types';
import { DEFAULT_GLOBALS } from '../xray/importer';
import { defaultStream, defOf, uuid } from '../xray/protocolDefs';

interface Snapshot {
  nodes: XNode[];
  edges: RuleEdge[];
  globals: Globals;
}

const HISTORY_LIMIT = 100;

interface BuilderState {
  nodes: XNode[];
  edges: RuleEdge[];
  globals: Globals;
  past: Snapshot[];
  future: Snapshot[];
  onNodesChange: (changes: NodeChange<XNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<RuleEdge>[]) => void;
  onConnect: (conn: Connection) => void;
  addNode: (kind: 'inbound' | 'outbound', protocol: string, position: { x: number; y: number }) => void;
  updateNode: (id: string, patch: Partial<XNodeData>) => void;
  removeNode: (id: string) => void;
  updateEdgeData: (id: string, patch: Partial<RuleCondition>) => void;
  setGlobals: (patch: Partial<Globals>) => void;
  loadGraph: (nodes: XNode[], edges: RuleEdge[], globals: Globals) => void;
  clearAll: () => void;
  undo: () => void;
  redo: () => void;
  /** 手动开启一个历史节点（用于节点拖拽开始时） */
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
  // 同一事件循环内的多次 commit 合并为一条历史（如删除节点时 RF 同时触发节点和连线变更）
  let pendingSnap: Snapshot | null = null;
  const commit = () => {
    if (pendingSnap) return;
    const { nodes, edges, globals } = get();
    // 状态均为不可变更新，保存顶层引用即可，无需深拷贝
    pendingSnap = { nodes, edges, globals };
    queueMicrotask(() => {
      const snap = pendingSnap;
      pendingSnap = null;
      if (!snap) return;
      set((s) => ({
        past: [...s.past, snap].slice(-HISTORY_LIMIT),
        future: [],
      }));
    });
  };

  return {
    nodes: [],
    edges: [],
    globals: { ...DEFAULT_GLOBALS },
    past: [],
    future: [],

    pushHistory: commit,

    undo: () =>
      set((s) => {
        if (!s.past.length) return s;
        const prev = s.past[s.past.length - 1];
        return {
          ...prev,
          past: s.past.slice(0, -1),
          future: [{ nodes: s.nodes, edges: s.edges, globals: s.globals }, ...s.future].slice(0, HISTORY_LIMIT),
        };
      }),

    redo: () =>
      set((s) => {
        if (!s.future.length) return s;
        const next = s.future[0];
        return {
          ...next,
          future: s.future.slice(1),
          past: [...s.past, { nodes: s.nodes, edges: s.edges, globals: s.globals }].slice(-HISTORY_LIMIT),
        };
      }),

    onNodesChange: (changes) => {
      // 仅结构性删除进历史；位置/尺寸/选中态等高频变化不进
      if (changes.some((c) => c.type === 'remove')) commit();
      set({ nodes: applyNodeChanges(changes, get().nodes) });
    },

    onEdgesChange: (changes) => {
      if (changes.some((c) => c.type === 'remove')) commit();
      set({ edges: applyEdgeChanges(changes, get().edges) });
    },

    onConnect: (conn) => {
      commit();
      const edge: RuleEdge = {
        ...conn,
        id: `edge-${uuid()}`,
        type: 'rule',
        data: {},
      };
      set({ edges: addEdge(edge, get().edges) });
    },

    addNode: (kind, protocol, position) => {
      const def = defOf(protocol, kind);
      if (!def) return;
      commit();
      const data: XNodeData = {
        kind,
        protocol,
        tag: nextTag(protocol, kind, get().nodes),
        port: kind === 'inbound' ? def.defaultPort : undefined,
        listen: kind === 'inbound' ? '127.0.0.1' : undefined,
        settings: def.makeDefaults(),
        stream: def.stream ? defaultStream() : undefined,
      };
      const node: XNode = { id: uuid(), type: 'xnode', position, data };
      set({ nodes: [...get().nodes, node] });
    },

    updateNode: (id, patch) => {
      commit();
      set({
        nodes: get().nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)),
      });
    },

    removeNode: (id) => {
      commit();
      set({
        nodes: get().nodes.filter((n) => n.id !== id),
        edges: get().edges.filter((e) => e.source !== id && e.target !== id),
      });
    },

    updateEdgeData: (id, patch) => {
      commit();
      set({
        edges: get().edges.map((e) =>
          e.id === id ? { ...e, data: { ...(e.data ?? {}), ...patch } } : e,
        ),
      });
    },

    setGlobals: (patch) => {
      commit();
      set({ globals: { ...get().globals, ...patch } });
    },

    loadGraph: (nodes, edges, globals) =>
      // 载入新文档：重置历史，不占用撤销栈
      set({ nodes, edges, globals, past: [], future: [] }),

    clearAll: () => {
      commit();
      set({ nodes: [], edges: [], globals: { ...DEFAULT_GLOBALS } });
    },
  };
});
