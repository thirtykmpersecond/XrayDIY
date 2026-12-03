/**
 * 状态管理单元测试：多文档工作区、节点编号复用、撤销/重做、配对生成
 * 运行（容器内）: npx tsx scripts/history-test.ts
 */
import { useStore } from '../src/store/useStore';
import { importConfig } from '../src/xray/importer';
import { buildClientFromServer, buildServerFromClient } from '../src/xray/pairgen';
import { deriveX25519PublicKey } from '../src/xray/pairgen';

const flush = () => Promise.resolve().then(() => Promise.resolve());
const s = () => useStore.getState();
const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error('断言失败: ' + msg);
  console.log('✓', msg);
};

// ---------- 多文档与编号 ----------
s().clearAll();
await flush();
useStore.setState({ past: [], future: [] });

const docA = importConfig({
  log: { loglevel: 'warning' },
  inbounds: [{ tag: 'socks-in', listen: '127.0.0.1', port: 10808, protocol: 'socks', settings: { udp: true } }],
  outbounds: [{ tag: 'direct', protocol: 'freedom', settings: {} }],
  routing: { rules: [{ type: 'field', inboundTag: ['socks-in'], outboundTag: 'direct' }] },
});
const idA = s().addDocument({ name: 'docA', role: 'client', ...docA }, false);
await flush();
const docB = importConfig({
  log: { loglevel: 'warning' },
  inbounds: [
    {
      listen: '0.0.0.0', port: 443, protocol: 'vless', tag: 'vless-in',
      settings: { clients: [{ id: '11111111-1111-4111-8111-111111111111', flow: 'xtls-rprx-vision' }], decryption: 'none' },
      streamSettings: {
        network: 'tcp', security: 'reality',
        realitySettings: {
          dest: 'www.example.com:443', serverNames: ['www.example.com'],
          privateKey: 'REPLACE_WITH_xray_x25519_private_key', shortIds: ['0123abcd'],
        },
      },
    },
  ],
  outbounds: [{ tag: 'direct', protocol: 'freedom', settings: {} }],
  routing: { rules: [{ type: 'field', inboundTag: ['vless-in'], outboundTag: 'direct' }] },
});
const idB = s().addDocument({ name: 'docB', role: 'server', ...docB }, false);
await flush();

assert(s().documents.length === 2, '工作区可同时容纳两份配置');
assert(s().documents.flatMap((d) => d.nodes).every((n) => n.data.docId), '所有节点都带有 docId');

// 节点添加进入当前活动文档
s().setActiveDoc(idA);
s().addNode('inbound', 'vless', { x: 0, y: 0 });
await flush();
assert(s().documents.find((d) => d.id === idA)!.nodes.some((n) => n.data.protocol === 'vless'), '新节点进入活动文档');
const tags = s().documents.find((d) => d.id === idA)!.nodes.filter((n) => n.data.protocol === 'vless').map((n) => n.data.tag);
assert(tags.includes('vless-in-1'), `编号从 1 开始: ${tags.join(',')}`);

// 编号复用
const victim = s().documents.find((d) => d.id === idA)!.nodes.find((n) => n.data.tag === 'vless-in-1')!;
s().removeNode(victim.id);
await flush();
s().addNode('inbound', 'vless', { x: 0, y: 0 });
await flush();
assert(
  s().documents.find((d) => d.id === idA)!.nodes.some((n) => n.data.tag === 'vless-in-1'),
  '删除后编号复用',
);

// ---------- 撤销/重做 ----------
const before = s().documents.flatMap((d) => d.nodes).length;
s().undo();
assert(s().documents.flatMap((d) => d.nodes).length === before - 1, '撤销添加生效');
s().redo();
assert(s().documents.flatMap((d) => d.nodes).length === before, '重做恢复');

// 文档级撤销：移除文档可恢复
s().removeDocument(idB);
await flush();
assert(s().documents.length === 1, '移除文档生效');
s().undo();
assert(s().documents.length === 2, '撤销恢复被移除的文档');

// ---------- 配对生成 ----------
const serverDoc = s().documents.find((d) => d.id === idB)!;
const inboundId = serverDoc.nodes.find((n) => n.data.kind === 'inbound' && n.data.protocol === 'vless')!.id;
const pair = buildClientFromServer(serverDoc, inboundId, 'example.com');
assert(pair.document.role === 'client', 'server → client 生成客户端文档');
const proxyOut = pair.document.nodes.find((n) => n.data.kind === 'outbound' && n.data.protocol === 'vless')!;
const vnext = proxyOut.data.settings.vnext as { address: string; port: number }[];
assert(vnext[0].address === 'example.com' && vnext[0].port === 443, 'vnext 地址端口正确');
assert(proxyOut.data.stream?.rServerName === 'www.example.com', 'Reality SNI 从服务端 serverNames 推导');
assert(proxyOut.data.stream?.rShortId === '0123abcd', 'shortId 从服务端 shortIds 推导');
assert(pair.notes.some((n) => n.includes('publicKey')), '私钥为占位符时给出公钥补全提醒');

const back = buildServerFromClient(pair.document, proxyOut.id);
assert(back.document.role === 'server', 'client → server 生成服务端骨架');
const sIn = back.document.nodes.find((n) => n.data.kind === 'inbound')!;
assert(sIn.data.port === 443 && sIn.data.listen === '0.0.0.0', '服务端监听端口来自客户端 vnext');
assert(back.notes.length > 0, '反向生成给出私钥/证书补全提醒');

// 公钥推导：非法输入返回 null，不抛异常
assert(deriveX25519PublicKey('REPLACE_WITH_xray_x25519_private_key') === null, '占位私钥推导返回 null');
assert(deriveX25519PublicKey(undefined) === null, '空私钥推导返回 null');

// 空栈撤销安全
useStore.setState({ past: [] });
const snap = s().documents.length;
s().undo();
assert(s().documents.length === snap, '空历史上撤销是空操作');

console.log('\n全部多文档状态管理测试通过 ✓');
