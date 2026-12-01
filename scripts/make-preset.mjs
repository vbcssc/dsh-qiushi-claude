/**
 * 生成 `cordis.patch.yml` —— 求是模式的 Claude 版。
 *
 * 源文件是已发布的 `dsh-qiushi/cordis.patch.yml`（那个文件本身由
 * `dsh-qiushi/scripts/make-preset.mjs` 生成，写着「GENERATED — do not hand-edit」）。
 * 本生成器不重跑求是的生成链，而是把它产出的成品当作不可改动的上游文本，
 * 只做三件增量，每件都带折回校验：
 *
 * 1. 重命名预设身份（`preset-qiushi` → `preset-qiushi-claude`，`id: qiushi` →
 *    `id: qiushi-claude`，name/description 换成本案的，order 排到求是之后）。
 *    不改会让两个预设共用同一个 id，其中一个在预设列表里无法选中。
 *
 * 2. 改名本包自己的两行模块路径（`dsh-qiushi/methodology` 与 `dsh-qiushi/crew`
 *    保留原样 —— 文案与工具都还是求是那套，只有消隐行是新加的）。
 *
 * 3. 摘掉 `zcode-shell-hint` 行。它在 `system-prompt/assemble` 瀑布里把
 *    `tool:bash` 章节重写成它自己的英文文本，会覆盖本包的置空与中文描述；
 *    两者只能留一个。它修正的那句话（只有非零退出才产生 `[exit code: N]`）
 *    已经折进 `dsh-claude/tool-descriptions.js` 的 `BASH_DESCRIPTION`，
 *    所以摘掉不丢信息。
 *
 * 4. 追加本包的消隐行 `qiushi-claude-shadow`，它把 13 个工具的中文描述与
 *    9 段 `tool:*` 章节的处置挂到 `agent.ctx` 子作用域。
 *
 * 压缩仍用求是的累积式引擎（`compaction-accumulative`），保留多 checkpoint 累积；
 * 摘要提示词则由该引擎的默认档提供（Claude Code 的九段式）。本包只改工具描述。
 * @module dsh-qiushi-claude/scripts/make-preset
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const PRESET_PATH = join(ROOT, 'cordis.patch.yml')

/** 本包贡献的预设身份。 */
export const PRESET = {
  rowId: 'preset-qiushi-claude',
  id: 'qiushi-claude',
  // 求是是 7（dsh-zcode 6 + 1），本包排在它之后。
  order: 8,
  name: '求是 · Claude 版',
  description: '求是模式 + Claude Code 风格工具描述：求是的 persona、方法论、crew 与原生工具列表不变，13 个核心工具改用 Claude Code 的中文描述，9 段 tool:* 提示词章节随之置空；上下文压缩沿用求是的累积式引擎（多 checkpoint 累积），摘要提示词用 Claude Code 的九段式。',
}

/** 上游（求是）的预设身份，派生时必须逐字匹配。 */
const UPSTREAM = {
  rowId: 'preset-qiushi',
  id: 'qiushi',
  order: 7,
}

/** 本包追加的消隐行。 */
export const SHADOW_ROW_ID = 'qiushi-claude-shadow'
export const SHADOW_MODULE = 'dsh-qiushi-claude'

/** 摘掉的 shell-hint 行。 */
const SHELL_HINT_ROW = [
  '          - id: zcode-shell-hint',
  "            name: 'dsh-zcode-mode/shell-hint'",
].join('\n')

/** 求是把 `tool-fs-search` 关掉了；本案要开，所以这两行（name + disabled）要换掉。 */
const FS_SEARCH_GATED = [
  '          - id: tool-fs-search',
  "            name: '@deepseek-ai/dsh-tool-fs-search'",
  '            disabled: true',
  '            config:',
].join('\n')

const FS_SEARCH_ENABLED = [
  '          - id: tool-fs-search',
  "            name: '@deepseek-ai/dsh-tool-fs-search'",
  '            config:',
].join('\n')

/**
 * 追加锚点：求是的最后一行（reproduce-guard）整块，含它的 `disabled: true`。
 *
 * 锚点必须吃掉整个行块。只锚到 `name:` 行会让新行插在 `disabled:` 前面，于是新行
 * 继承到那个 gate —— 实测过一次：`qiushi-claude-shadow` 生成出来就带着
 * `disabled: true`，等于整条消隐行静默失效。
 */
const LAST_ROW_ANCHOR = [
  '          - id: zcode-reproduce-guard',
  "            name: 'dsh-zcode-mode/reproduce-guard'",
  '            disabled: true',
].join('\n')

/**
 * 定位上游 patch。
 *
 * 直接读同级仓库的文件，与 `dsh-qiushi` 定位 `dsh-zcode` 的方式一致：这些包都住在
 * 同一个父目录下，靠 node_modules 解析要求每个包各自装一遍依赖，而 sibling 布局
 * 是既有约定。路径写死在这里，缺失就报错，不猜。
 * @returns 求是 patch 的绝对路径。
 * @throws 文件不存在时。
 */
export function qiushiPatchPath() {
  const file = join(ROOT, '..', 'dsh-qiushi', 'cordis.patch.yml')
  try {
    readFileSync(file)
  } catch {
    throw new Error('找不到上游 patch：' + file)
  }
  return file
}

/**
 * 重命名预设身份。
 *
 * 每一行必须逐字命中，行锚定让上游布局变化时立刻失败，而不是留下两个共用 id
 * 的预设。order 也要重新盖章：留 7 会与父预设并列，排序不稳定。
 * @param text - 上游 patch 全文。
 * @returns 换成本包身份的同一份 patch。
 * @throws 任一身份行找不到逐字匹配时。
 */
export function renamePreset(text) {
  const substitutions = [
    ['    - id: ' + UPSTREAM.rowId + '\n', '    - id: ' + PRESET.rowId + '\n'],
    ['        id: ' + UPSTREAM.id + '\n', '        id: ' + PRESET.id + '\n'],
    ['        order: ' + UPSTREAM.order + '\n', '        order: ' + PRESET.order + '\n'],
  ]
  let out = text
  for (const [from, to] of substitutions) {
    if (!out.includes(from)) {
      throw new Error('预设身份行在上游文本里找不到：' + JSON.stringify(from))
    }
    out = out.replace(from, to)
  }
  return out
}

/**
 * 换掉上游的 name / description 行。
 *
 * 单独一个函数，因为这两行的值里有单引号外的自由度，且必须整行替换而不是
 * 子串替换：description 里含中文标点，子串匹配容易只换一半。
 * @param text - 已改过 id 的 patch。
 * @returns name 与 description 换成本案文本的 patch。
 * @throws 上游那两行找不到时。
 */
export function renamePresetLabels(text) {
  const nameAt = text.indexOf("        name: '求是模式'\n")
  if (nameAt === -1) throw new Error('上游预设 name 行找不到：\'求是模式\'')
  let out = text.slice(0, nameAt)
    + "        name: '" + PRESET.name + "'\n"
    + text.slice(nameAt + "        name: '求是模式'\n".length)

  const descStart = out.indexOf("        description: 'ZCode 模式 + 求是方法论")
  if (descStart === -1) throw new Error('上游预设 description 行找不到')
  const descEnd = out.indexOf('\n', descStart)
  out = out.slice(0, descStart) + "        description: '" + PRESET.description + "'" + out.slice(descEnd)
  return out
}

/**
 * 启用 `tool-fs-search`（`glob` / `grep`）。
 *
 * 求是把它关了；Claude Code 的工具集里 `glob` 与 `grep` 是核心成员，本包要为它们
 * 提供中文描述，工具本身就必须在。它不读取文件内容，只做路径发现与内容匹配，
 * 所以与 persona 里「凡是你打算修改的东西，都用 `read`」并不冲突 —— 那条约束是
 * 针对读取，不是针对发现。
 * @param text - patch 全文。
 * @returns `tool-fs-search` 行去掉 `disabled: true` 的 patch。
 * @throws 该行找不到或出现多次时。
 */
export function enableFsSearchRow(text) {
  const at = text.indexOf(FS_SEARCH_GATED)
  if (at === -1) throw new Error('tool-fs-search 的 disabled 行找不到，上游布局已变')
  if (text.indexOf(FS_SEARCH_GATED, at + 1) !== -1) throw new Error('tool-fs-search 行出现多次')
  const patched = text.slice(0, at) + FS_SEARCH_ENABLED + text.slice(at + FS_SEARCH_GATED.length)
  // 折回：把老的 gated 形态接回原处必须逐字节还原输入。
  if (patched.slice(0, at) + FS_SEARCH_GATED + patched.slice(at + FS_SEARCH_ENABLED.length) !== text) {
    throw new Error('启用 tool-fs-search 触及了该行之外的字节')
  }
  return patched
}

/**
 * 摘掉 `zcode-shell-hint` 行。
 *
 * 它会把 `tool:bash` 章节改写成一个固定的英文常量，与本案「置空章节 + 中文工具
 * 描述」直接冲突，且它在 assemble 瀑布里晚于章节注册，赢的总是它。
 * @param text - patch 全文。
 * @returns 少一行的 patch。
 * @throws 该行找不到或出现多次时。
 */
export function dropShellHintRow(text) {
  const at = text.indexOf(SHELL_HINT_ROW)
  if (at === -1) throw new Error('zcode-shell-hint 行找不到')
  if (text.indexOf(SHELL_HINT_ROW, at + 1) !== -1) throw new Error('zcode-shell-hint 行出现多次')
  const patched = text.slice(0, at) + text.slice(at + SHELL_HINT_ROW.length + 1)
  // 折回：把摘掉的那行接回原处必须逐字节还原输入。
  if (patched.slice(0, at) + SHELL_HINT_ROW + '\n' + patched.slice(at) !== text) {
    throw new Error('摘除 shell-hint 触及了该行之外的字节')
  }
  return patched
}

/**
 * 追加本包的消隐行。
 * @param text - patch 全文。
 * @returns 末尾多一行的 patch。
 * @throws 锚点找不到、出现多次，或折回不一致时。
 */
export function appendShadowRow(text) {
  if (text.includes('          - id: ' + SHADOW_ROW_ID + '\n')) return text
  const at = text.indexOf(LAST_ROW_ANCHOR)
  if (at === -1) throw new Error('reproduce-guard 行锚点找不到')
  if (text.indexOf(LAST_ROW_ANCHOR, at + 1) !== -1) throw new Error('reproduce-guard 行锚点出现多次')
  const appended = [
    '          - id: ' + SHADOW_ROW_ID,
    "            name: '" + SHADOW_MODULE + "'",
  ].join('\n')
  const cut = at + LAST_ROW_ANCHOR.length
  const patched = text.slice(0, cut) + '\n' + appended + text.slice(cut)
  if (patched.replace('\n' + appended, '') !== text) {
    throw new Error('追加消隐行触及了插入点之外的字节')
  }
  return patched
}

/**
 * 把上游的生成器头注释（「GENERATED — do not hand-edit」）换成本包的说明。
 *
 * 上游头注释描述的是求是的生成链，对本包不成立；留着会让读者以为改这个文件
 * 该去跑 `dsh-qiushi` 的生成器。
 * @param text - patch 全文。
 * @returns 头注释已替换的 patch。
 * @throws 上游头注释的结束标记找不到时。
 */
export function replaceHeader(text) {
  const anchor = '- insert:\n'
  const at = text.indexOf(anchor)
  if (at === -1) throw new Error('`- insert:` 锚点找不到')
  const header = [
    '# 求是 · Claude 版 —— 求是的工具集与 persona，加上 Claude Code 风格的工具描述。',
    '#',
    '# 本文件由 `npm run preset` 生成，唯一写入者是 scripts/make-preset.mjs。',
    '#   persona / 方法论 / crew / 工具行 : dsh-qiushi/cordis.patch.yml（上游成品，不改）',
    '#   13 个工具描述与章节处置            : dsh-claude/tool-descriptions.js（引用，不复制）',
    '#',
    '# 相对求是预设，只有三处增量：',
    '#',
    '# 1. 预设身份换成 qiushi-claude，order 排到求是之后。',
    '#',
    '# 2. 摘掉 `zcode-shell-hint`：它在 system-prompt/assemble 里把 `tool:bash` 章节',
    '#    改写成固定英文常量，会盖掉本案的置空与中文描述。它修正的那句话（只有非零',
    '#    退出才产生 `[exit code: N]`）已折进 BASH_DESCRIPTION，摘掉不丢信息。',
    '#',
    '# 3. 追加 `qiushi-claude-shadow`：在 agent.ctx 子作用域里把 13 个工具的英文描述',
    '#    换成 Claude Code 风格的中文描述，同时把 9 段 `tool:*` 章节置空 —— 那些章节',
    '#    的指引已被工具描述取代。这与 `dsh-claude` 用的是同一个引擎',
    '#    （`dsh-claude/shadow`），只是预设 id 不同。',
    '#',
    '# 压缩仍用求是的累积式引擎（compaction-accumulative），保留多 checkpoint 累积；',
    '# 摘要提示词用该引擎的默认档，即 Claude Code 的九段式。',
    '#',
    '# `code_search` 的插件由 profile 的 bundle 层全局提供，所有预设共享，所以不写进',
    '# 这里；本包只接管它的描述，插件没装时那个 builder 找不到基定义，静默跳过。',
    '',
  ].join('\n')
  return header + text.slice(at)
}

/** 上游压缩组里的固定行，作为注入锚点。 */
const MAX_CHECKPOINTS_ROW = '                  maxCheckpoints: 4\n'

/** 本预设选用的摘要提示词档位。 */
const SUMMARY_DETAIL_ROW = '                  summaryDetail: claude-zh\n'


/**
 * 让本项目选用的压缩提示词语言生效。
 *
 * 上游 `dsh-qiushi` 的压缩行只写 `accumulationRatio` 与 `maxCheckpoints`，`summaryDetail`
 * 取插件默认值（中文）。英文预设必须显式选英文版，否则 `dsh-qiushi-claude-en` 的摘要
 * 会莫名其妙地变成中文 —— 与它「全英文」的定位冲突。
 * @param text - patch 全文。
 * @returns 多一行 `summaryDetail` 的 patch。
 * @throws 锚点找不到或出现多次时。
 */
export function selectSummaryLanguage(text) {
  const at = text.indexOf(MAX_CHECKPOINTS_ROW)
  if (at === -1) throw new Error('压缩组的 maxCheckpoints 行找不到，上游布局已变')
  if (text.indexOf(MAX_CHECKPOINTS_ROW, at + 1) !== -1) throw new Error('maxCheckpoints 行出现多次')
  const patched = text.slice(0, at) + SUMMARY_DETAIL_ROW + text.slice(at)
  // 折回：把新行摘掉必须逐字节还原输入。
  if (patched.slice(0, at) + patched.slice(at + SUMMARY_DETAIL_ROW.length) !== text) {
    throw new Error('注入 summaryDetail 触及了该行之外的字节')
  }
  return patched
}

/**
 * 渲染完整 patch。
 * @param source - 上游 patch 全文。
 * @returns 本案的 patch 全文。
 */
export function render(source) {
  return replaceHeader(
    appendShadowRow(
      dropShellHintRow(
        enableFsSearchRow(
          selectSummaryLanguage(
            renamePresetLabels(
              renamePreset(source),
            ),
          ),
        ),
      ),
    ),
  )
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(import.meta.filename)
if (isMain) {
  const file = qiushiPatchPath()
  const source = readFileSync(file, 'utf8')
  const out = render(source)
  writeFileSync(PRESET_PATH, out)
  if (render(source) !== out) process.stdout.write('WARNING: generator is not byte-idempotent\n')
  process.stdout.write('wrote cordis.patch.yml (' + out.length + ' chars) from ' + file + '\n')
}
