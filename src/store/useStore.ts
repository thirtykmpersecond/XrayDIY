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

interface BuilderState {
  nodes: XNode[];
  edges: RuleEdge[];
  globals: Globals;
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
}

let seq = 1;

export const useStore = create<BuilderState>((set, get) => ({
  nodes: [],
  edges: [],
  globals: { ...DEFAULT_GLOBALS },

  onNodesChange: (changes) => set({ nodes: applyNodeChanges(changes, get().nodes) }),
  onEdgesChange: (changes) => set({ edges: applyEdgeChanges(changes, get().edges) }),

  onConnect: (conn) => {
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
    const tag = `${protocol}-${kind === 'inbound' ? 'in' : 'out'}-${seq++}`;
    const data: XNodeData = {
      kind,
      protocol,
      tag,
      port: kind === 'inbound' ? def.defaultPort : undefined,
      listen: kind === 'inbound' ? '127.0.0.1' : undefined,
      settings: def.makeDefaults(),
      stream: def.stream ? defaultStream() : undefined,
    };
    const node: XNode = { id: uuid(), type: 'xnode', position, data };
    set({ nodes: [...get().nodes, node] });
  },

  updateNode: (id, patch) =>
    set({
      nodes: get().nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)),
    }),

  removeNode: (id) =>
    set({
      nodes: get().nodes.filter((n) => n.id !== id),
      edges: get().edges.filter((e) => e.source !== id && e.target !== id),
    }),

  updateEdgeData: (id, patch) =>
    set({
      edges: get().edges.map((e) =>
        e.id === id ? { ...e, data: { ...(e.data ?? {}), ...patch } } : e,
      ),
    }),

  setGlobals: (patch) => set({ globals: { ...get().globals, ...patch } }),

  loadGraph: (nodes, edges, globals) => set({ nodes, edges, globals }),

  clearAll: () => set({ nodes: [], edges: [], globals: { ...DEFAULT_GLOBALS } }),
}));
