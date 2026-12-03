/**
 * 端到端自测：真实 config.json → 图形模型 → 重新生成 → 再次解析
 * 运行（容器内）: npx tsx scripts/selftest.ts <input.json> <output.json>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { importConfig } from '../src/xray/importer';
import { buildConfig, validate } from '../src/xray/generator';
import { CLIENT_EXAMPLE, SERVER_EXAMPLE } from '../src/examples';

function runCase(name: string, raw: unknown, outPath: string) {
  console.log(`\n=== ${name} ===`);
  const res = importConfig(raw);
  console.log(`解析: nodes=${res.nodes.length} edges=${res.edges.length} warnings=${res.warnings.length}`);
  res.warnings.forEach((w) => console.log('  warn:', w));

  const issues = validate(res.nodes, res.edges, res.globals);
  issues.forEach((i) => console.log(`  ${i.level}:`, i.message));

  const cfg = buildConfig(res.nodes, res.edges, res.globals);
  writeFileSync(outPath, JSON.stringify(cfg, null, 2));

  const again = importConfig(cfg);
  console.log(`往返: nodes=${again.nodes.length} edges=${again.edges.length} warnings=${again.warnings.length}`);
  if (again.nodes.length !== res.nodes.length) throw new Error('往返节点数不一致');
  console.log('输出:', outPath);
}

const [, , inputArg, outDir = '/out'] = process.argv;
if (inputArg) {
  runCase('真实配置 ' + inputArg, JSON.parse(readFileSync(inputArg, 'utf8')), `${outDir}/output-real.json`);
}
runCase('内置客户端示例', CLIENT_EXAMPLE, `${outDir}/output-client.json`);
runCase('内置服务端示例', SERVER_EXAMPLE, `${outDir}/output-server.json`);
console.log('\n全部用例通过 ✓');
