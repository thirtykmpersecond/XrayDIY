# 更新日志

本项目遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 规范，版本号遵循语义化版本。

## [0.4.1] - 2026-12-08

### 新增
- 导入支持 JSONC（`//`、`/* */` 注释与尾随逗号），可直接导入 `XTLS/Xray-examples` 中的 `.jsonc` 示例文件
- 补齐导入时的拓扑自动连线：
  - 入站 `clients[].reverse.tag` 自动连向对应反向代理外部出站节点（虚线「反向代理」绑定边）
  - 无显式兜底规则的常规入站自动连向默认第一个出站 `outbounds[0]`（虚线「默认出站」边）
  - 省略 `inboundTag` 的全局规则在画布上连接到所有常规入站（同时保留原规则于全局路由规则中）
  - 支持 `balancerTag` 负载均衡规则匹配，以及 `reverse.bridges`/`portals`、`api` 作为 `inboundTag` 时的按需外部入站占位

### 修复
- 分离入站与出站 tag 索引映射，避免同名 tag（如 `api`）互相覆盖
- 自动推断的展示连线（`inferredKind`）在导出 JSON 时自动跳过，避免污染 `routing.rules`

## [0.4.0] - 2026-12-03

### 新增
- 多文档工作区：可同时加载 server / client 等多份配置文件，顶部文档条支持切换、筛选、重命名、角色标注与移除
- 全部视图下跨文档解析反向代理标签：外部引用节点若在另一份配置中有真实定义，显示「✓ 真实定义在…」
- 配对生成：从服务端 VLESS/VMess/Trojan/Shadowsocks 入站一键生成客户端配置（socks 入站 + 代理出站 + freedom 兜底），
  或从客户端代理出站反向生成服务端骨架；Reality 的 SNI、shortId、传输层参数自动映射
- Reality 公钥推导：基于 @noble/curves，由 x25519 私钥在浏览器本地推导公钥，与 `xray x25519` 输出一致；
  反向生成服务端时私钥以占位符给出并提示补全
- JSON 导出按文档分页，各自独立校验、复制与下载

### 变更
- 状态模型重构为文档列表，撤销/重做覆盖文档级操作（导入、移除、切换）
- 不允许跨配置文件连线，避免生成语义错误的路由规则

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
