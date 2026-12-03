import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

/** 渲染层兜底：任何子组件抛错都显示错误面板而不是整页黑掉 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Xray DIY 渲染错误:', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 40, maxWidth: 760, margin: '0 auto', lineHeight: 1.7 }}>
          <h2 style={{ color: '#fca5a5' }}>页面渲染出错了</h2>
          <p>你的图数据没有丢失，刷新页面即可恢复（画布状态保存在内存中，刷新后如需保留请先导出 JSON）。</p>
          <pre
            style={{
              background: '#0f1320',
              border: '1px solid #2a2f40',
              borderRadius: 10,
              padding: 14,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
              fontSize: 12,
            }}
          >
            {this.state.error.message}
            {'\n\n'}
            {this.state.error.stack}
          </pre>
          <button className="primary" onClick={() => window.location.reload()}>
            刷新页面
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
