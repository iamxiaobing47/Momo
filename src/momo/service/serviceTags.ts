// 标签域（批量加 / 去 / 改名 / 删除 / 修复失效标签）——obsidian-free。
//
// C2 拆分（2026-12-30）：这些领域函数原先住在 service/index.ts 的 MomoService
// 里（~250 行）。本模块**不 import obsidian**（分层红线：src/momo 只有
// service/index.ts 可以碰宿主 API）；接 vault 的动作由 TagHost 注入——
// MomoService 在 index.ts 里组装适配器并转发公共方法，签名与行为零变化。
//
// 保留原语义差异（C3 尚未合并的四处批量操作）：加标签只写 frontmatter、去标签
// frontmatter + 行内两处；加按 tagKey 去重、删按精确串；清空保留空键；全部
// 「串行、单条失败不中断」，批量期间 beginQuiet/endQuiet 压事件。

import { copy } from '../i18n'
import type { AddTagsResult, RemoveTagsResult } from '../types'
import {
  canonicalTagPath,
  hasTagSpace,
  isValidTag,
  normalizeTags,
  remapFmTags,
  remapTagPath,
  rewriteInlineTags,
  splitFrontmatter,
  squeezeTagSpace,
  tagKey,
} from '../tags'
import { fmTagList, tagsOf } from './serviceFiles'

/** 标签改名 / 删除的结果计数（service → caps → 调用方汇总提示） */
export interface RetagResult {
  /** 实际改写并落盘的文件数 */
  updated: number
  /** 读取 / 写入失败的文件数 */
  failed: number
}

/** 标签域需要的最小文件形状（TFile 的结构子集，含索引新鲜度用的 stat） */
export interface TagFile {
  readonly path: string
  readonly name: string
  readonly stat: { readonly mtime: number; readonly size: number }
}

/** 标签域与宿主之间的最小接口（MomoService 在 index.ts 里组装） */
export interface TagHost {
  getFile(path: string): TagFile | null
  cachedRead(file: TagFile): Promise<string>
  process(file: TagFile, updater: (raw: string) => string): Promise<unknown>
  processFrontMatter(file: TagFile, updater: (fm: Record<string, unknown>) => void): Promise<void>
  /** 布局内的全部 Momo 文件（momoFiles(layout)） */
  getMomoFiles(): TagFile[]
  /** 索引新鲜（mtime/size 对得上且有 entry）时返回 tags；否则 null（调用方读一次看看） */
  freshTags(file: TagFile): string[] | null
  beginQuiet(): void
  endQuiet(): void
}

/**
 * 标签改写的公共一步：`vault.process` 里改正文行内 `#标签`，命中才再走一次
 * `processFrontMatter` 改 frontmatter（其它字段原样保留）。
 * removeTags / retag 共用——两步之间只剩毫秒级窗口，那毫秒里恰好补打的标签
 * 留待下次改名（旧实现是整库扫描期间都不防）。
 */
async function rewriteTagsInFile(
host: TagHost,
file: TagFile,
map: (raw: string) => string | null,
): Promise<{ updated: boolean }> {
  let fmNeedsRewrite = false
  let contentRewritten = false
  // 正文的读-判-写都在 process 内对**现读内容**做，判定与写入同源、
  // 无「读了旧内容再决定改不改」的窗口；未命中时原样返回（Obsidian 的 process
  // 对原样返回不落盘，不会无谓顶新 mtime 触发整库重读）。
  await host.process(file, (raw) => {
    const { frontmatter, content, prefix } = splitFrontmatter(raw)
    const fmTags = fmTagList(frontmatter)
    fmNeedsRewrite = fmTags.some((t) => map(t) !== null)
    const rewritten = rewriteInlineTags(content, map)
    if (rewritten === content) return raw
    contentRewritten = true
    // splitFrontmatter 的 prefix 就是「正文前的全部字节」（含围栏）：按前缀拼，
    // 不靠尾切片（BUG-130e：围栏无尾随换行时尾切片会粘连）。
    return prefix + rewritten
  })
  if (fmNeedsRewrite) {
    await host.processFrontMatter(file, (fm: Record<string, unknown>) => {
      fm.tags = remapFmTags(fmTagList(fm), map)
    })
  }
  return { updated: contentRewritten || fmNeedsRewrite }
}

/**
 * 批量添加标签（多选工具栏「添加标签」，concept-momo-tags §批量添加）：
 * - **只写 frontmatter `tags`**，正文一个字节都不动（行内 `#标签` 是用户自己写的，插件不改）。
 * - 经 `app.fileManager.processFrontMatter()`（Obsidian 官方 YAML 通道）：createdAt / sourceId /
 *   用户自定义字段原样保留；新标签追加在已有 tags 之后，保留原有顺序与大小写。
 * - **并集身份键去重**：Momo 已经含该标签——无论来自正文行内还是 frontmatter——就跳过该条、
 *   一个字节都不写（既不制造同义重复 chip，也不制造无意义 diff）。
 * - 串行执行，**单条失败不中断**（非破坏性操作，一条失败不该拦住其余 N−1 条；
 *   与批量删除的「单个失败即停」刻意不同，见 docs/requirements/overview.md §6/§9）。
 */
export async function addTags(host: TagHost, paths: readonly string[], tags: readonly string[]): Promise<AddTagsResult> {
  const result: AddTagsResult = { updated: 0, skipped: 0, failed: 0 }
  const add = normalizeTags(tags)
  if (add.length === 0) return result

  for (const path of paths) {
    const file = host.getFile(path)
    if (!file) {
      result.failed++
      continue
    }
    try {
      // 现读现判：已有标签 = 行内 ∪ frontmatter（与索引口径一致），已含就不写盘
      const raw = await host.cachedRead(file)
      const { frontmatter, content } = splitFrontmatter(raw)
      const existing = new Set(tagsOf(frontmatter, content).map(tagKey))
      const missing = add.filter((t) => !existing.has(tagKey(t)))
      if (missing.length === 0) {
        result.skipped++
        continue
      }
      await host.processFrontMatter(file, (fm: Record<string, unknown>) => {
        // 只追加：盘上既有项原样搬运（BUG-116b——读侧的 normalizeTags 不是写侧的删除授权，
        // 整份过一遍会把 `2024` 这类非法项、`Note`/`note` 大小写重复项连坐删掉）。
        // missing 已按「行内 ∪ frontmatter」身份键去过重，追加不会制造同义重复。
        fm.tags = [...fmTagList(fm), ...missing]
      })
      result.updated++
    } catch (e) {
      // 单条失败不中断：计数后继续，由 caps 层汇总成一条 Notice
      result.failed++
      console.error(`[Momo] 添加标签失败：${path}`, e)
    }
  }
  return result
}

/**
 * 批量移除标签（多选工具栏「去标签」，2026-09-22）：
 * 从**给定的这批路径**里摘掉指定标签（精确身份键匹配，不连带子标签）。
 *
 * 与 addTags 的三点刻意不同，都是「移除」本身的语义决定的：
 * - **两处一起改**：frontmatter `tags` **与**正文行内 `#标签`。添加只落 frontmatter 就够了
 *   （标签全集是「行内 ∪ frontmatter」的并集，追加一处即可生效）；移除只改一处的话，
 *   另一处会把标签读回来——「删了却还显示」。这条与 renameTag / deleteTag 同口径。
 * - **只作用于传入的路径**（addTags 也一样，但这里更容易被误解）：它不是 deleteTag，
 *   不会去动没选中的 Momo。
 * - **精确匹配，不级联**：摘 `读书` 不会顺手摘掉 `读书/小说`（同 deleteTag）。
 *   反过来也成立：只打 `读书/小说` 的 Momo 里没有 `读书`，所以这条不会被改动。
 *
 * 串行、**单条失败不中断**（与 addTags / retag 同取）；`skipped` = 一个待移除标签都没有的条数。
 */
export async function removeTags(host: TagHost, paths: readonly string[], tags: readonly string[]): Promise<RemoveTagsResult> {
  const result: RemoveTagsResult = { updated: 0, skipped: 0, failed: 0 }
  const kill = normalizeTags(tags)
  if (kill.length === 0) return result
  // 身份键集合：比较一律走 tagKey（大小写只影响显示，见 ADR-004）
  const killKeys = new Set(kill.map(tagKey))
  // map 的两种返回正是 rewriteInlineTags 的契约：'' = 删掉这个 token，null = 与它无关
  // frontmatter 项可能带 `#`（手写 `"#读书"`），与读侧同口径剥掉再比（BUG-116c 同族）
  const map = (raw: string): string | null => (killKeys.has(tagKey(raw.trim().replace(/^#+/, ''))) ? '' : null)

  for (const path of paths) {
    const file = host.getFile(path)
    if (!file) {
      result.failed++
      continue
    }
    try {
      const { updated } = await rewriteTagsInFile(host, file, map)
      if (updated) result.updated++
      else result.skipped++
    } catch (e) {
      // 单条失败不中断：计数后继续，由 caps 层汇总成一条 Notice
      result.failed++
      console.error(`[Momo] 移除标签失败：${path}`, e)
    }
  }
  return result
}

/**
 * 标签改名 / 合并（读取侧维护，concept-momo-tags §标签管理）：
 * 把 `from` 及其**整棵子树**改写为 `to`（`读书/小说` → `阅读/小说`）；
 * 命中文件同时改 frontmatter `tags` 与正文行内 `#标签`——行内不改就会出现
 * 「改了却还显示」的错觉（Obsidian 自己的标签改名也是全库改写）。
 * 目标为空串 = 删除（见 deleteTag：只删精确匹配的那一个，不连带子标签）。
 */
export async function renameTag(host: TagHost, from: string, to: string): Promise<RetagResult> {
  const target = canonicalTagPath(to.trim().replace(/^#+/, ''))
  if (target && !isValidTag(target)) {
    throw new Error(copy.errors.invalidTag(to))
  }
  if (tagKey(from) === tagKey(target)) return { updated: 0, failed: 0 }
  // 文档约定（上方注释）：空串 = 只删精确匹配那一个标签（与 deleteTag 同口径），
  // 不连带子标签。非空目标才整棵子树级联。
  return retag(host, from, target, target !== '')
}

/** 删除标签：只删**精确相同**的那一个（删父标签不连带子标签，与改名不同） */
export async function deleteTag(host: TagHost, tag: string): Promise<RetagResult> {
  return retag(host, tag, '', false)
}

/**
 * 修复失效标签：把标签里的空白**清掉**（全库唯一一种修法，见 tags/tagHealth.ts 的
 * 定义与取舍）。`targetKeys` 缺省 = 全库都修；给了就只修这几个身份键（行内「修复」）。
 *
 * 与 retag 同一套纪律与同一套写盘通道（rewriteTagsInFile → frontmatter 重写）：
 * - **正文行内一个字节都不动**。行内 `#标签` 的语法本身不含空白（tags/parse.ts 的
 *   `[^\s#]+` 遇到空白就收），所以含空白的标签只可能住在 frontmatter 里；map 对
 *   行内 token 一律返回 null，rewriteInlineTags 逐字保留。
 * - 修不了的一律跳过（squeezeTagSpace 返回 null，如 `19 84` → `1984` 纯数字）。
 *   这一条是**数据保护**：写侧 normalizeTags 会把非法标签整条丢掉，放它过去等于
 *   用户点一下按钮就静默丢标签。
 * - 用索引里已解析的 tags 预筛（D-08，同 retag）：全库修时预筛不省什么，但行内
 *   单条修只碰真正带它的笔记，几千条时差别很大。
 * - 串行、单条失败不中断；批量期间抑制 vault 事件，收尾由调用方 refresh 一次
 *   （同 renameTag / deleteTag 的 caps 收尾）。
 */
export async function squeezeTagSpaces(host: TagHost, targetKeys?: readonly string[]): Promise<RetagResult> {
  const result: RetagResult = { updated: 0, failed: 0 }
  const only = targetKeys ? new Set(targetKeys) : null
  const map = (raw: string): string | null => {
    if (!hasTagSpace(raw)) return null
    if (only && !only.has(tagKey(raw))) return null
    return squeezeTagSpace(raw)
  }
  const files: TagFile[] = []
  for (const f of host.getMomoFiles()) {
    // 索引新鲜（有 entry 且 mtime/size 对得上）才拿 tags 预筛；null = 没缓存 / 过期 / entry 为空，读一次
    const fresh = host.freshTags(f)
    if (fresh && !fresh.some((t) => map(t) !== null)) continue
    files.push(f)
  }
  host.beginQuiet()
  try {
    for (const file of files) {
      try {
        const { updated } = await rewriteTagsInFile(host, file, map)
        if (updated) result.updated++
      } catch (e) {
        result.failed++
        console.error(`[Momo] 修复失效标签失败：${file.path}`, e)
      }
    }
  } finally {
    host.endQuiet()
  }
  return result
}

/**
 * 标签改写的公共实现（renameTag / deleteTag 共用）：
 * - 每个文件一次原子的改写（见 `rewriteTagsInFile`）——两步之间只剩毫秒级窗口；
 * - 正文只替换命中的 `#标签` token，其余字节一个都不动（代码段不参与，见 tags/parse.ts）；
 * - 串行、单条失败不中断（与 addTags 同取），收尾由 caps 层全量 refresh 一次。
 *
 * D-08：先用**索引里已解析好的 tags** 预筛，只读可能命中的文件。旧实现对
 * `getMarkdownFiles()` 的每一条 Momo 都调 rewriteTagsInFile（先 cachedRead 再
 * 判要不要写），几千条时一次改名就是几千次串行读，且绝大多数文件与这个标签
 * 毫无关系。索引按 path + mtime/size 判新鲜（listEntriesRun 同一条口径），
 * 命中过缓存的条目 tags 就是盘上现状；未命中缓存的 파일 没有 tags 可判，
 * 只能保留「读一次看看」的旧路径（宁可多读几个，不能漏改一个）。
 */
async function retag(host: TagHost, from: string, to: string, cascade: boolean): Promise<RetagResult> {
  const result: RetagResult = { updated: 0, failed: 0 }
  const fromKey = tagKey(from)
  if (!fromKey) return result
  const map = (raw: string): string | null => remapTagPath(raw, from, to, cascade)
  const files: TagFile[] = []
  for (const f of host.getMomoFiles()) {
    // 索引新鲜才拿 tags 预筛；null = 没缓存 / 过期 / entry 为空（空白条目 vs 草稿分不清，
    // BUG-179a）→ 一律读一次看看（D-08：宁可多读几个，不能漏改一个）。
    const fresh = host.freshTags(f)
    if (fresh) {
      const related = fresh.some((t) => tagKey(t) === fromKey || (cascade && tagKey(t).startsWith(fromKey + '/')))
      if (!related) continue
    }
    files.push(f)
  }
  host.beginQuiet()
  try {
    for (const file of files) {
      try {
        const { updated } = await rewriteTagsInFile(host, file, map)
        if (updated) result.updated++
      } catch (e) {
        result.failed++
        console.error(`[Momo] 标签改写失败：${file.path}`, e)
      }
    }
  } finally {
    host.endQuiet()
  }
  return result
}
