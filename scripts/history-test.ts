/**
 * 状态管理单元测试：节点编号复用 + 撤销/重做
 * 运行（容器内）: npx tsx scripts/history-test.ts
 */
import { useStore } from '../src/store/useStore';

const flush = () => Promise.resolve().then(() => Promise.resolve());
const s = () => useStore.getState();
const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error('断言失败: ' + msg);
  console.log('✓', msg);
};

// ---------- 编号复用 ----------
s().clearAll();
await flush();
useStore.setState({ past: [], future: [] });

s().addNode('inbound', 'vless', { x: 0, y: 0 });
await flush();
s().addNode('inbound', 'vless', { x: 0, y: 0 });
await flush();
s().addNode('inbound', 'socks', { x: 0, y: 0 });
await flush();
const tags1 = s().nodes.map((n) => n.data.tag);
assert(JSON.stringify(tags1) === JSON.stringify(['vless-in-1', 'vless-in-2', 'socks-in-1']), `初始编号正确: ${tags1.join(', ')}`);

// 删除 vless-in-1 后再添加，应复用编号 1
s().removeNode(s().nodes.find((n) => n.data.tag === 'vless-in-1')!.id);
await flush();
s().addNode('inbound', 'vless', { x: 0, y: 0 });
await flush();
const vlessTags = s().nodes.filter((n) => n.data.protocol === 'vless').map((n) => n.data.tag);
assert(vlessTags.includes('vless-in-1'), `删除后编号被复用: ${vlessTags.join(', ')}`);
assert(new Set(vlessTags).size === vlessTags.length, '编号无重复');

// ---------- 撤销 / 重做 ----------
const countAfterAdd = s().nodes.length;
s().undo(); // 撤销最后一次 addNode（同步生效）
assert(s().nodes.length === countAfterAdd - 1, '撤销添加：节点数回退');
assert(s().future.length > 0, '撤销后 redo 栈非空');

s().redo();
assert(s().nodes.length === countAfterAdd, '重做：节点数恢复');

// 撤销删除操作
const beforeRemove = s().nodes.length;
const targetId = s().nodes[0].id;
s().removeNode(targetId);
await flush();
assert(s().nodes.length === beforeRemove - 1, '删除生效');
s().undo();
assert(s().nodes.length === beforeRemove && s().nodes.some((n) => n.id === targetId), '撤销删除：节点连同数据恢复');

// 此时 redo 栈非空（undo 的逆操作），新操作应清空它
const futureSize = s().future.length;
assert(futureSize > 0, '前置：undo 后 redo 栈非空');
s().addNode('outbound', 'freedom', { x: 0, y: 0 });
await flush();
assert(s().future.length === 0, '产生新操作后 redo 栈清空');

// 空栈时撤销不报错、状态不变
useStore.setState({ past: [] });
const snap = s().nodes.length;
s().undo();
assert(s().nodes.length === snap, '空历史上撤销是安全的空操作');

// 载入新文档重置历史
s().loadGraph([], [], s().globals);
assert(s().past.length === 0 && s().future.length === 0, 'loadGraph 重置撤销栈');

console.log('\n全部状态管理测试通过 ✓');
