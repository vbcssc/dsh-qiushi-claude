/**
 * 求是 · Claude 版 —— 求是的 persona 与工具集，加上 Claude Code 风格的工具描述。
 *
 * 本包只做一件事：把 `dsh-claude` 的那套工具描述消隐挂到本预设上。
 *
 * ## 分权
 *
 * - **persona / 方法论 / crew / 工具行**：来自 `dsh-qiushi/cordis.patch.yml`，
 *   由生成器整份派生，本文件不碰。
 * - **14 个工具描述 + 10 段 `tool:*` 章节处置**：来自 `dsh-claude` 的
 *   `tool-descriptions.js` 与 `shadow.js`，此处只把 `presetId` 换成
 *   `qiushi-claude`。文案与引擎只有一份，改 `dsh-claude` 即两边同步。
 * - **压缩**：沿用求是的累积式引擎（`compaction-accumulative`），不换成
 *   Claude 的九段式 —— 那是 `dsh-claude` 的选择，不是本包的。
 *
 * ## `write` 为什么交给 `dsh-write-eol`
 *
 * `dsh-write-eol` 是 profile 全局 bundle，已经在每个 agent 作用域注册了 `write`
 * （保留目标文件原有换行符）。同一层容不下两个同名注册，所以本预设不碰 `write`
 * 的注册，改把那套中文指引写进 `tool:write` 提示词章节。
 *
 * ## 为什么不用 `complete`
 *
 * 一个 complete 的提示词章节会压制所有其他章节，包括 DSH 独有的能力
 * （goal、jobs、workflow、crew、office），那些 Claude Code 从来没有。
 * @module dsh-qiushi-claude
 */

import { mountToolShadow } from 'dsh-claude/shadow';
import { SHADOWED_PROMPT_SECTIONS, TOOL_DESCRIPTION_BUILDERS } from 'dsh-claude/tool-descriptions';

/** Cordis plugin name. */
export const name = 'qiushi-claude-shadow';

/** The registries this row contributes to. */
export const inject = ['tools', 'agents', 'agentPresets'];

/** 本预设的 id，与 `cordis.patch.yml` 里 `config.id` 一致。 */
const PRESET_ID = 'qiushi-claude';

/**
 * 注册权属于别的插件的工具，映射到移到它提示词章节里的文案。
 *
 * 见模块注释：`write` 的注册权在 `dsh-write-eol` 手里。
 */
const YIELDED_TOOLS = Object.freeze({ write: TOOL_DESCRIPTION_BUILDERS.write });

/**
 * 挂上工具描述消隐。
 * @param ctx - 一个已绑定到本预设的上下文。
 */
export function apply(ctx) {
  mountToolShadow(ctx, {
    presetId: PRESET_ID,
    builders: TOOL_DESCRIPTION_BUILDERS,
    sections: SHADOWED_PROMPT_SECTIONS,
    yieldedTools: YIELDED_TOOLS,
    loggerPrefix: 'qiushi-claude-shadow',
  });
}
