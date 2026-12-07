/**
 * 校验生成出来的 `cordis.patch.yml` 满足本包的约定。
 *
 * 生成器的每个替换都带折回校验，那只证明「改动只落在预期位置」，不证明产物
 * 本身对。这个脚本补上产物侧的判据：预设身份唯一、shell-hint 已摘、
 * `tool-fs-search` 已启用、消隐行已挂且没被 gate、求是的工具行一个不少。
 * @module dsh-qiushi-claude/scripts/check-patch
 */

import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const PATCH = join(ROOT, 'cordis.patch.yml')
const QIUSHI_PATCH = join(ROOT, '..', 'dsh-qiushi', 'cordis.patch.yml')

const text = readFileSync(PATCH, 'utf8')
const deadlines = []
const check = (ok, message) => { if (!ok) deadlines.push(message) }

/** 取某个 `- id: X` 行之后的整块（到下一个同级 id 或文件结束）。 */
function rowBlock(source, id) {
  const at = source.indexOf('          - id: ' + id + '\n')
  if (at === -1) return undefined
  const next = source.indexOf('\n          - id: ', at + 1)
  return source.slice(at, next === -1 ? source.length : next + 1)
}

// 1. 预设身份
check(/^    - id: preset-qiushi-claude$/m.test(text), '预设行 id 应为 preset-qiushi-claude')
check(/^        id: qiushi-claude$/m.test(text), '预设 config.id 应为 qiushi-claude')
check(!/^        id: qiushi$/m.test(text), '不应残留上游的 id: qiushi —— 两个预设不能共用 id')
check(!/preset-qiushi$/m.test(text), '不应残留上游的 preset-qiushi 行')
check(/^        order: 8$/m.test(text), 'order 应为 8，排在求是（7）之后')

// 2. shell-hint 必须摘掉：它在 assemble 阶段改写 tool:bash，会盖掉本包的置空
//    判据看行而不看全文：头部注释会提到这个名字（说明为什么摘掉），那是允许的。
check(rowBlock(text, 'zcode-shell-hint') === undefined, 'zcode-shell-hint 行应已摘除')
check(!text.includes("name: 'dsh-zcode-mode/shell-hint'"), 'shell-hint 的模块行应已摘除')

// 3. tool-fs-search 必须保持求是的 disabled：glob / grep 不在本预设的工具面上
const fsSearch = rowBlock(text, 'tool-fs-search')
check(fsSearch !== undefined, 'tool-fs-search 行应存在')
check(fsSearch !== undefined && fsSearch.includes('disabled: true'), 'tool-fs-search 应保持 disabled，glob/grep 不应可用')

// 4. 消隐行必须挂上且没被 gate
const shadow = rowBlock(text, 'qiushi-claude-shadow')
check(shadow !== undefined, 'qiushi-claude-shadow 行应存在')
check(shadow !== undefined && shadow.includes("name: 'dsh-qiushi-claude'"), '消隐行应指向 dsh-qiushi-claude')
check(shadow !== undefined && !shadow.includes('disabled: true'), '消隐行不应被 gate —— 被 gate 等于静默失效')

// 5. 求是的工具行一个不少（摘 shell-hint 是唯一允许的删除）
const qiushi = readFileSync(QIUSHI_PATCH, 'utf8')
const idsOf = (source) => [...source.matchAll(/^          - id: (\S+)$/gm)].map((m) => m[1])
const upstream = idsOf(qiushi)
const mine = new Set(idsOf(text))
for (const id of upstream) {
  if (id === 'zcode-shell-hint') continue
  check(mine.has(id), `上游的 ${id} 行丢失了`)
}

// 6. 新增的行只有消隐行与 OpenOCD 行
const EXPECTED_ADDITIONS = new Set(['qiushi-claude-shadow', 'dsh-openocd'])
for (const id of mine) {
  check(upstream.includes(id) || EXPECTED_ADDITIONS.has(id), `出现了预期外的行 ${id}`)
}

// 6b. OpenOCD 行必须真的在，否则 dsh-claude 里那五段 ocd 描述会静默不生效
check(mine.has('dsh-openocd'), 'dsh-openocd 行应存在：不挂它，ocd_* 的中文描述取不到基定义')
check(!/id: dsh-openocd[\s\S]{0,120}?disabled: true/.test(text), 'dsh-openocd 不应被 gate —— 被 gate 等于描述与工具都不生效')

// 7. 压缩仍是求是的累积式引擎，不是 Claude 的九段式
check(text.includes('compaction-accumulative'), '压缩应沿用求是的累积式引擎')
check(!text.includes('dsh-claude/compaction'), '不应挂 Claude 的九段式压缩引擎')

// 8. Python 工具与守卫都已摘除：工具行保留但禁用（一个值就能放回），守卫整行删除
check(text.includes("name: 'dsh-tool-python'"), 'tool-python 行应保留（禁用形态），便于放回')
check(/name: 'dsh-tool-python'\n\s+disabled: true/.test(text), 'tool-python 行应带 disabled: true')
check(!text.includes("name: 'dsh-qiushi/python-guard'"), 'python-guard 行不应存在：它的拒绝文案指向已禁用的 python_run')

// 9. 三条证据纪律必须落在 persona 块里（缩进 16），而不是别处
const personaBlock = text.slice(
  text.indexOf('              prefix: |-\n'),
  text.indexOf('\n          - id: agent-instructions\n'),
)
const DISCIPLINE_HEADINGS = [
  '# 引用工具结果时必须指名',
  '# `Anyway` / `反正` 是危险词',
  '# 矛盾要被消解，不能被绕过',
]
for (const heading of DISCIPLINE_HEADINGS) {
  check(personaBlock.includes('                ' + heading + '\n'),
    `persona 里缺少纪律标题「${heading}」`)
}
const firstHeadingAt = personaBlock.indexOf(DISCIPLINE_HEADINGS[0])
check(firstHeadingAt > personaBlock.length / 2,
  '证据纪律应接在 persona 末尾，而不是插在 persona 前半段')
check(personaBlock.indexOf(DISCIPLINE_HEADINGS[1]) > firstHeadingAt
  && personaBlock.indexOf(DISCIPLINE_HEADINGS[2]) > personaBlock.indexOf(DISCIPLINE_HEADINGS[1]),
  '三条证据纪律应保持原有顺序')

if (deadlines.length > 0) {
  console.error('FAIL — cordis.patch.yml 不满足约定：')
  for (const message of deadlines) console.error(' -', message)
  process.exit(1)
}

console.log('PASS — cordis.patch.yml 满足全部约定')
console.log(`  上游工具行 ${upstream.length} 个，摘除 1 个（shell-hint），新增 2 个（消隐行 + dsh-openocd），共 ${mine.size} 个`)
