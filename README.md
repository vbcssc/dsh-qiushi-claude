# dsh-qiushi-claude

求是模式的 **Claude 版**：求是的 persona、方法论、`crew` 与工具面不变，12 个核心工具改用 Claude Code 风格的中文描述。

## 它是什么

一个 DSH 智能体预设，`id` 为 `qiushi-claude`，在预设列表里显示为「求是 · Claude 版」，排在「求是模式」之后。

和两个来源的关系：

| 成分 | 来源 | 是否复制 |
|---|---|---|
| persona、方法论、`crew`、工具行 | `dsh-qiushi/cordis.patch.yml` | 整份派生，不改内容 |
| 12 个工具描述、8 段 `tool:*` 章节处置 | `dsh-claude` 的 `tool-descriptions.js` 与 `shadow.js` | 引用，不复制 |
| 压缩 | 求是的累积式引擎 `compaction-accumulative` | 沿用，不换 |

工具描述的文案只有一份，在 `dsh-claude` 里。改那里，两个预设一起变。

## 相对求是预设的三处增量

1. **预设身份**换成 `qiushi-claude`，`order` 排到 8。两个预设共用同一个 `id` 会让其中一个在列表里无法选中，所以这一行必须重盖章。

2. **摘掉 `zcode-shell-hint`**。它在 `system-prompt/assemble` 瀑布里把 `tool:bash` 章节改写成一段固定的英文常量，而本包要把这些章节置空 —— 两者只能留一个，且它在渲染顺序上晚于章节注册，赢的总是它。它修正的那句话（只有非零退出才产生 `[exit code: N]`）已经折进 `dsh-claude` 的 `BASH_DESCRIPTION`，摘掉不丢信息。

3. **加入 `qiushi-claude-shadow`**，把 12 个工具的中文描述与 8 段 `tool:*` 章节的处置挂到 `agent.ctx` 子作用域。

`tool-fs-search`（`glob` / `grep`）沿用求是的 `disabled: true`：模型本来就在 `bash` 里跑 `grep` 和 `find`，多给两个搜索工具只会让搜索决定多叉一次路，把 `code_search` 的触发率往下拽。按文件名找文件用 `find -name` / `ls`，查单个已知文件里的一行用 shell 的 `grep`。

## 消隐为什么在 `agent.ctx` 而不是预设作用域

一个预设的所有插件共享同一个预设作用域层，在其中注册同名工具或 `tool:*` 章节会抛同层重名错误。每个绑定到预设的活动 Agent 都有子作用域 `agent.ctx`，在那里注册可以干净地覆盖预设层，不动 DSH 内部，也不影响其他预设。

## `write` 为什么没有中文描述

`dsh-write-eol` 是 profile 全局 bundle，已经在每个 agent 作用域注册了 `write`（保留目标文件原有换行符）。同一层容不下两个同名注册，所以本包不碰 `write` 的注册，改把中文指引写进 `tool:write` 提示词章节 —— 模型在每一步都能看到。

## 与 `dsh-claude` 的区别

| | `dsh-claude`（Claude · 中文） | `dsh-qiushi-claude`（求是 · Claude 版） |
|---|---|---|
| 提示词 / persona | Claude Code 的中文提示词 | 求是的 persona + 五条方法论 |
| 工具面 | 取自求是，但不在 `bash` 里禁 Python | 求是原样：`python_run` + bash 禁调 Python |
| `glob` / `grep` | 禁用 | 禁用 |
| `crew`（`dispatch_crew`） | 无 | 有 |
| 压缩 | Claude Code 九段式 + `/compact` | 求是累积式引擎 |
| 12 个工具描述 | 同一份 | 同一份 |

## 用法

装进 profile：`package.json` 的 `dependencies` 加 `"dsh-qiushi-claude": "link:<本目录>"`，`dsh.profile.bundles` 加 `dsh-qiushi-claude`，然后在 `node_modules` 里建同名链接。之后新建会话时在预设列表里选「求是 · Claude 版」。

## 开发

```sh
npm run preset    # 从 ../dsh-qiushi/cordis.patch.yml 重新生成 cordis.patch.yml
npm run check     # 校验产物的约定（身份、摘除、启用、行数）
npm run unit      # 用假上下文验证 shadow 真的注册了 12 个中文描述
npm run verify    # 上面三步一起跑
```

`cordis.patch.yml` 是生成物，不要手改。要改行为就改 `scripts/make-preset.mjs`。

生成器的每个替换都带折回校验（改完再改回去必须逐字节还原输入），`check-patch.mjs` 补产物侧的判据。两者都通过，才说明既有改动只落在预期位置、产物本身也符合约定。

## 依赖

`dsh-qiushi`（上游 patch）、`dsh-claude`（工具描述与消隐引擎）、`dsh-zcode`（`dsh-qiushi` 的上游）。三个包在运行时都由 profile 的 `node_modules` 解析。
