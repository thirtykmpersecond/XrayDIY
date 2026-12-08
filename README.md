# Xray DIY · 可视化配置生成器

[![CI](https://github.com/thirtykmpersecond/XrayDIY/actions/workflows/ci.yml/badge.svg)](https://github.com/thirtykmpersecond/XrayDIY/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/thirtykmpersecond/XrayDIY/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/thirtykmpersecond/XrayDIY/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

拖拽式的 [Xray-core](https://xtls.github.io/) 配置构建工具：把入站/出站协议拖到画布上、
连线定义路由规则、在右侧面板编辑属性，一键生成符合官方规范的 `config.json`。
**纯前端应用，运行时零后端**，也可以把现有配置导入反向生成拓扑图。

> 数据安全：所有配置数据只存在于浏览器内存中，不经过任何服务器；
> 仓库内的示例均为占位符（`00000000-...`、`REPLACE_WITH_...`），不含任何真实密钥。
> 请勿将自己的 `config.json`、私钥、UUID 提交到版本库。

版本变更记录见 [CHANGELOG.md](CHANGELOG.md)。

## 功能

- **节点画布**：React Flow 驱动，支持拖拽、缩放、小地图、自动布局
- **协议库**：
  - 入站：socks / http / dokodemo-door / vless / vmess / trojan / shadowsocks
  - 出站：vless / vmess / trojan / shadowsocks / freedom / blackhole / dns
- **可视化路由**：入站 → 出站 的每条连线就是一条 `routing.rules` 规则，
  可在连线上编辑 domain / ip / port / network / 嗅探协议 / 原始 JSON 扩展
- **传输层编辑**：tcp / ws / grpc × none / tls / reality（服务端、客户端字段分别适配）
- **多文档工作区**：同时加载 server / client 多份配置，全部视图中跨文件解析反向代理标签，拓扑完整可见
- **配对生成**：服务端入站 ⇄ 客户端出站双向生成；Reality 公钥由私钥在浏览器本地推导（与 `xray x25519` 一致）
- **双向转换**：导入现有 `config.json` / `.jsonc`（支持注释与尾随逗号）自动还原为节点图（含 VLESS-Reality、dokodemo、反向代理 reverse 场景；
  自动补齐默认兜底出站 `outbounds[0]`、无 `inboundTag` 全局规则、`clients[].reverse.tag` 绑定、`balancerTag` 与 `api` 虚拟节点连线，
  跨配置文件的 reverse 标签以虚线「外部引用节点」呈现，推断连线仅作展示、不污染导出的 `outbounds` 与 `routing.rules`）
- **撤销 / 重做**：工具栏按钮或 `Ctrl+Z` / `Ctrl+Shift+Z`（`Ctrl+Y`），删除节点、连线、属性修改均可回退；节点默认编号在删除后自动复用最小可用序号
- **校验**：tag 重复、端口冲突、JSON 合法性、连线方向、孤立节点等检查
- **导出**：复制 / 下载 JSON，空字段自动剔除，并给出 `xray -test` 校验命令

## 容器化运行（无需本机安装 Node）

依赖：podman（本机已用 rootful podman 4.9 验证）。

```bash
./dev.sh          # 构建镜像并启动开发服务器，访问 http://localhost:5173
./build.sh        # 生产构建，纯静态产物输出到 dist/
./stop.sh         # 停止并删除容器
```

`node_modules` 存放在 podman 命名卷 `xray-diy-node-modules` 中，源码 bind mount，
修改源码实时热更新。

## 方式二：GitHub Pages 一键部署（零服务器）

仓库已自带 `.github/workflows/deploy-pages.yml`，推送到 `main` 即自动构建并部署。
首次使用需在仓库 **Settings → Pages → Build and deployment → Source** 选择
**GitHub Actions**，之后每次推送都会更新 Pages 站点。

## 方式三：任意静态托管 / 本地预览

所有能力（建模、序列化、反序列化、校验）都在浏览器内完成，不依赖任何后端。
`dist/` 可直接扔给 nginx / Caddy / OSS，或：

```bash
python3 -m http.server -d dist 8080
```

唯一无法在浏览器内完成的是调用本机 `xray -test`，面板会生成好命令供手动执行。

## 自测脚本

```bash
# 容器内执行：配置往返（导入→生成→再导入）一致性检查
npx tsx scripts/selftest.ts <你的config.json> ./out
# Inspector 渲染回归（防止无限重渲染类问题）
npx tsx scripts/inspector-smoke.tsx <你的config.json>
# 编号复用与撤销/重做状态管理测试
npx tsx scripts/history-test.ts
```

## 目录结构

```
.github/workflows/           # CI 构建 + GitHub Pages 自动部署
scripts/
├── selftest.ts              # 配置往返一致性自测
└── inspector-smoke.tsx      # Inspector 渲染回归测试
src/
├── types.ts                 # 图数据模型 / Xray 配置编辑态类型
├── xray/
│   ├── protocolDefs.ts      # 各协议的字段定义与默认值（对照官方文档）
│   ├── generator.ts         # 图 → Xray config.json + 校验
│   ├── importer.ts          # config.json → 图（含角色识别、外部引用节点）
│   └── pairgen.ts           # server ⇄ client 配对生成、x25519 公钥推导
├── store/useStore.ts        # zustand 全局状态
├── components/              # 画布节点 / 协议面板 / 检查器 / 弹窗 / 错误边界
└── examples.ts              # 内置客户端、服务端示例（全部为占位数据）
```

## 技术栈

React 19 + TypeScript + Vite 6 + @xyflow/react (React Flow) + zustand + @noble/curves，
容器运行时为 Node 22，无任何后端服务依赖。
