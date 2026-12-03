import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  BezierEdge,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type IsValidConnection,
} from '@xyflow/react';
import { useStore } from './store/useStore';
import Palette, { DND_MIME } from './components/Palette';
import NodeCard from './components/NodeCard';
import Inspector from './components/Inspector';
import Toolbar from './components/Toolbar';
import JsonModal from './components/JsonModal';
import ImportModal from './components/ImportModal';
import type { RuleEdge, XNode } from './types';

const nodeTypes = { xnode: NodeCard };
const edgeTypes = { rule: BezierEdge };

export default function App() {
  const {
    nodes, edges,
    onNodesChange, onEdgesChange, onConnect, addNode, clearAll,
    undo, redo, pushHistory,
  } = useStore();

  // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y；输入框内保留原生文本撤销
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      e.preventDefault();
      if (key === 'y' || (key === 'z' && e.shiftKey)) redo();
      else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition } = useReactFlow();

  const [selectedNodeId, setSelectedNodeId] = useState<string>();
  const [selectedEdgeId, setSelectedEdgeId] = useState<string>();
  const [showJson, setShowJson] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2200);
  }, []);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId);

  const isValidConnection: IsValidConnection<RuleEdge> = useCallback(
    (conn) => {
      const source = nodes.find((n) => n.id === conn.source);
      const target = nodes.find((n) => n.id === conn.target);
      return source?.data.kind === 'inbound' && target?.data.kind === 'outbound';
    },
    [nodes],
  );

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const raw = e.dataTransfer.getData(DND_MIME);
      if (!raw) return;
      try {
        const { protocol, kind } = JSON.parse(raw);
        const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
        addNode(kind, protocol, position);
      } catch { /* 忽略非法拖拽数据 */ }
    },
    [screenToFlowPosition, addNode],
  );

  const defaultEdgeOptions = useMemo(
    () => ({
      markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: '#5b8def' },
      style: { strokeWidth: 2 },
    }),
    [],
  );

  return (
    <div className="app">
      <Toolbar
        nodeCount={nodes.length}
        edgeCount={edges.length}
        onImport={() => setShowImport(true)}
        onExport={() => setShowJson(true)}
        onClear={() => {
          if (nodes.length === 0 || window.confirm('确定清空画布上的所有节点和路由吗？')) {
            clearAll();
            setSelectedNodeId(undefined);
            setSelectedEdgeId(undefined);
          }
        }}
      />

      <div className="main">
        <Palette />

        <div className="canvas-wrap" ref={wrapperRef}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            isValidConnection={isValidConnection}
            onDrop={onDrop}
            onDragOver={onDragOver}
            defaultEdgeOptions={defaultEdgeOptions}
            onNodeDragStart={() => pushHistory()}
            onSelectionChange={({ nodes: sn, edges: se }) => {
              setSelectedNodeId(sn[0]?.id);
              setSelectedEdgeId(se[0]?.id);
            }}
            onPaneClick={() => {
              setSelectedNodeId(undefined);
              setSelectedEdgeId(undefined);
            }}
            fitView
            proOptions={{ hideAttribution: false }}
            colorMode="dark"
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1.4} />
            <Controls />
            <MiniMap
              nodeColor={(n) => {
                const node = n as XNode;
                return node.data?.protocol === 'freedom' ? '#f59e0b' : '#4f8cff';
              }}
              maskColor="rgba(15,17,23,0.7)"
            />
          </ReactFlow>
        </div>

        <Inspector selectedNode={selectedNode} selectedEdge={selectedEdge} />
      </div>

      {showJson && <JsonModal onClose={() => setShowJson(false)} onToast={showToast} />}
      {showImport && <ImportModal onClose={() => setShowImport(false)} onToast={showToast} />}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
