/**
 * 用假的 `shadowCtx` 验证 `mountToolShadow` 的注册结果。
 *
 * 不启动会话、不调模型：直接检查它在 `agent.ctx` 里注册了哪些工具、把哪些章节
 * 置空，以及 `write` 是否按约定让给了 `dsh-write-eol`。
 * @module dsh-qiushi-claude/scripts/unit-shadow
 */

import { mountToolShadow } from 'dsh-claude/shadow';
import { SHADOWED_PROMPT_SECTIONS, TOOL_DESCRIPTION_BUILDERS } from 'dsh-claude/tool-descriptions';

const PRESET_ID = 'qiushi-claude';

/**
 * 假 harness 报告的「这个 agent 实际绑定的预设」。
 *
 * 必须与传给 `mountToolShadow` 的 `presetId` 独立：若两边共用同一个常量，把
 * `presetId` 改错时 `composedPreset()` 会跟着返回错的那个值，测试照样通过 ——
 * 那样这条断言什么都没证明。实测踩过一次。
 */
const AGENT_PRESET_ID = 'qiushi-claude';

/** 工具基线定义：描述为英文，用来证明 shadow 真的换掉了它。 */
function baseTool(name) {
  return { name, description: `ENGLISH BASE ${name}`, inputSchema: { type: 'object' } };
}

function buildHarness() {
  const baseTools = new Map();
  for (const name of Object.keys(TOOL_DESCRIPTION_BUILDERS)) {
    // write 的注册权属于 dsh-write-eol，仍要存在于基座里才能验证「不碰它」。
    baseTools.set(name, baseTool(name));
  }

  const registered = [];
  const sections = [];
  const listeners = new Map();

  const agent = {
    ctx: {
      tools: {
        register(def, options) {
          registered.push({ name: def.name, description: def.description, options });
          return () => {};
        },
      },
      systemPrompt: {
        section(spec) {
          sections.push(spec);
          return () => {};
        },
      },
      effect(fn) {
        const dispose = fn();
        return () => { if (typeof dispose === 'function') dispose(); };
      },
    },
  };

  const shadowCtx = {
    logger: { warn: (m) => console.log('WARN', m) },
    get: () => undefined,
    tools: {
      get(name) { return baseTools.get(name); },
      register() { throw new Error('不该在预设作用域注册工具'); },
    },
    systemPrompt: { getSectionOrder: () => 100 },
    agents: {
      list: () => [agent],
      get: () => agent,
    },
    agentPresets: {
      composedPreset: () => AGENT_PRESET_ID,
      acquireScope: async () => ({
        key: 'test-scope',
        [Symbol.asyncDispose]: async () => {},
      }),
    },
    on(event, handler) {
      listeners.set(event, handler);
      return () => {};
    },
    inject(_deps, fn) { fn(shadowCtx); },
    effect(fn) {
      const dispose = fn();
      return () => { if (typeof dispose === 'function') dispose(); };
    },
  };

  return { shadowCtx, agent, registered, sections, listeners };
}

const { shadowCtx, registered, sections } = buildHarness();

mountToolShadow(shadowCtx, {
  presetId: PRESET_ID,
  builders: TOOL_DESCRIPTION_BUILDERS,
  sections: SHADOWED_PROMPT_SECTIONS,
  yieldedTools: { write: TOOL_DESCRIPTION_BUILDERS.write },
  loggerPrefix: 'qiushi-claude-shadow',
});

// 引擎在 queueMicrotask 里挂到已存在的 agent 上，等它跑完。
await new Promise((resolve) => setTimeout(resolve, 50));

const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

const names = registered.map((r) => r.name).sort();
const expected = Object.keys(TOOL_DESCRIPTION_BUILDERS).filter((n) => n !== 'write').sort();
check(
  JSON.stringify(names) === JSON.stringify(expected),
  `注册的工具集不符\n  期望: ${expected.join(',')}\n  实际: ${names.join(',')}`,
);
check(
  registered.length === expected.length,
  `应注册 ${expected.length} 个工具（${Object.keys(TOOL_DESCRIPTION_BUILDERS).length} 个 builder 里 write 让出），实际 ${registered.length}`,
);

for (const record of registered) {
  check(
    record.description !== `ENGLISH BASE ${record.name}`,
    `${record.name} 的描述没有被替换，仍是基座的英文`,
  );
  const cjk = (record.description.match(/[\u4e00-\u9fff]/g) ?? []).length;
  check(cjk > 0, `${record.name} 的描述里没有中文`);
}

// OpenOCD 五个工具必须带反例段。它们不是普通工具：写错 openocd 命令的代价是
// 板子停在 halt 态、探针被占、或脏数据写进 flash，光说「该用它」不够。
for (const name of ['ocd_flash', 'ocd_read', 'ocd_reset', 'ocd_session', 'ocd_raw']) {
  const record = registered.find((r) => r.name === name);
  check(record !== undefined, `${name} 没有注册`);
  if (record === undefined) continue;
  check(/反例/.test(record.description), `${name} 的描述缺少「反例」段`);
  check(/重要/.test(record.description), `${name} 的描述缺少「重要」段`);
}

const sectionNames = sections.map((s) => s.name).sort();
const expectedSections = SHADOWED_PROMPT_SECTIONS.map((s) => s.name).sort();
check(
  JSON.stringify(sectionNames) === JSON.stringify(expectedSections),
  `章节集不符\n  期望: ${expectedSections.join(',')}\n  实际: ${sectionNames.join(',')}`,
);
check(sections.length === expectedSections.length, `应处理 ${expectedSections.length} 段章节，实际 ${sections.length}`);

// 除 tool:write 外都必须置空（空文本在渲染时被丢弃）。
for (const section of sections) {
  if (section.name === 'tool:write') {
    check(section.text.length > 0, 'tool:write 应带中文指引，不应为空');
  } else {
    check(section.text === '', `${section.name} 应被置空，实际 ${section.text.length} 字符`);
  }
}

if (failures.length > 0) {
  console.error('FAIL');
  for (const failure of failures) console.error(' -', failure);
  process.exit(1);
}

console.log('PASS');
console.log(`  工具: ${registered.length} 个（write 让给 dsh-write-eol）`);
console.log(`  章节: ${sections.length} 段（${sections.filter((s) => s.text === '').length} 段置空 + tool:write 保留中文指引）`);
console.log(`  描述样本 bash: ${registered.find((r) => r.name === 'bash').description.slice(0, 60)}...`);
