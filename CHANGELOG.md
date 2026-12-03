# 更新日志

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 规范，版本号遵循语义化版本。

## [0.3.0] - 2026-12-03

### 新增
- 反向代理（reverse）场景支持：导入时自动识别 clients `reverse.tag` 与顶层 `reverse` 块引用的标签，
  为「本文件未定义的出站标签」创建虚线样式的外部引用节点并正常连线，不再产生「tag 未命中」告警
- 外部引用节点只参与拓扑展示，不会被写入生成配置的 outbounds，规则中的标签引用原样保留
- 全局设置新增顶层 `reverse` 配置块（bridges/portals）的导入、编辑与导出
- 外部引用节点在右侧检查器中展示专门说明，校验逻辑区分真实出站与引用占位

## [0.2.0] - 2026-12-03

### 新增
- 撤销 / 重做：工具栏按钮与快捷键 `Ctrl+Z`、`Ctrl+Shift+Z`、`Ctrl+Y`，覆盖节点增删、连线、属性编辑与全局设置
- 节点拖拽、删除等联动操作合并为单条历史，撤销可一次完整回退；历史上限 100 步
- 新增 `scripts/history-test.ts` 状态管理测试

### 变更
- 节点默认编号改为按现有节点计算最小可用序号，删除节点后编号自动复用，不再只增不减
- dokodemo-door 入站默认起始端口由 66xx 段调整为 10000
- 导入新配置时重置撤销栈

### 修复
- 修复 zustand v5 与 React 19 下对象 selector 导致的无限重渲染（点击节点页面崩溃）问题，统一改用 `useShallow`
- 新增 ErrorBoundary，渲染异常时显示错误面板而非整页白屏

## [0.1.0] - 2026-12-03

### 新增
- React Flow 可视化画布：入站/出站节点拖拽、连线即路由规则
- 协议支持：socks、http、dokodemo-door、vless、vmess、trojan、shadowsocks、freedom、blackhole、dns
- 传输层编辑：tcp/ws/grpc 与 none/tls/reality，服务端与客户端字段分别适配
- 现有 `config.json` 导入并反向还原拓扑图，无法图形化的规则保留为全局规则
- 结构校验：tag 重复、端口冲突、JSON 合法性、连线方向、孤立节点
- 配置导出（复制 / 下载），空字段自动剔除，附 `xray -test` 校验命令
- 容器化开发环境（Containerfile + Podman 脚本）、CI 与 GitHub Pages 自动部署工作流
