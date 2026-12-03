/**
 * 回归测试：导入真实配置后渲染 Inspector（点击节点/连线/全局三种状态）
 * 修复前此处会抛 "Maximum update depth exceeded"（zustand v5 + React 19）
 * 运行（容器内）: npx tsx scripts/inspector-smoke.tsx <input.json>
 */
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { importConfig } from '../src/xray/importer';
import { useStore } from '../src/store/useStore';
import Inspector from '../src/components/Inspector';

const input = process.argv[2] ?? '';
const raw = input
  ? JSON.parse(readFileSync(input, 'utf8'))
  : {
      log: { loglevel: 'warning' },
      inbounds: [
        { tag: 'socks-in', listen: '127.0.0.1', port: 10808, protocol: 'socks', settings: { udp: true } },
        {
          tag: 'vless-in', listen: '0.0.0.0', port: 443, protocol: 'vless',
          settings: { clients: [{ id: '11111111-1111-4111-8111-111111111111', flow: 'xtls-rprx-vision' }], decryption: 'none' },
          streamSettings: {
            network: 'tcp', security: 'reality',
            realitySettings: { dest: 'www.example.com:443', serverNames: ['www.example.com'], privateKey: 'REPLACE_WITH_xray_x25519_private_key', shortIds: ['0123abcd'] },
          },
        },
      ],
      outbounds: [
        {
          tag: 'vless-out', protocol: 'vless',
          settings: { vnext: [{ address: 'h.example.com', port: 443, users: [{ id: '22222222-2222-4222-8222-222222222222' }] }] },
          streamSettings: { network: 'tcp', security: 'reality', realitySettings: { serverName: 'www.example.com', publicKey: 'REPLACE_WITH_xray_x25519_public_key', shortId: '0123abcd', fingerprint: 'chrome' } },
        },
        { tag: 'direct', protocol: 'freedom', settings: { domainStrategy: 'AsIs' } },
      ],
      routing: { rules: [{ type: 'field', inboundTag: ['socks-in'], domain: ['geosite:google'], outboundTag: 'vless-out' }] },
    };

const result = importConfig(raw);
useStore.setState({ nodes: result.nodes, edges: result.edges, globals: result.globals });

// 1) 节点检查器：对每种协议节点各渲染一次
for (const node of result.nodes) {
  const html = renderToString(createElement(Inspector, { selectedNode: node }));
  if (!html.includes('tag')) throw new Error(`节点 ${node.data.tag} 检查器渲染异常`);
  console.log(`✓ 节点检查器: ${node.data.tag} (${node.data.protocol}/${node.data.kind})`);
}

// 2) 连线检查器
if (result.edges[0]) {
  const html = renderToString(createElement(Inspector, { selectedEdge: result.edges[0] }));
  if (!html.includes('路由规则')) throw new Error('连线检查器渲染异常');
  console.log(`✓ 连线检查器: ${result.edges.length} 条规则中的第一条`);
}

// 3) 全局检查器
const html = renderToString(createElement(Inspector, {}));
if (!html.includes('全局设置')) throw new Error('全局检查器渲染异常');
console.log('✓ 全局检查器');

console.log('\nInspector 全部渲染通过，无无限重渲染 ✓');
