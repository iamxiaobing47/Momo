// 回收站域（软删 / 恢复 / 彻底清除 / 孤儿附件清理）——obsidian-free。
//
// C2 拆分（2026-12-30）：这些领域函数原先住在 service/index.ts 的 MomoService
// 里（~400 行）。本模块**不 import obsidian**（分层红线：src/momo 只有
// service/index.ts 可以碰宿主 API，守卫见 scripts/layer-boundary-guard.test.mts）；
// 所有接 vault / app 的动作由 TrashHost 注入——MomoService 在 index.ts 里组装
// 适配器（TFile/TFolder/normalizePath/Notice 的翻译只在那里写一次），公共
// 方法签名与行为零变化（`trashMany` / `restore*` / `purge*` 仍由门面转发）。
//
// 三条纪律原样保留：软删「单个失败即停」、恢复/彻底删除 best-effort 落盘、
// 附件清理「判据拿不到就一条都不删 + 单条失败只记日志」。

import { copy } from '../i18n'
import { errMsg } from '../core'
import type { MomoData, MomoEntry, TrashItem } from '../types'
import { embeddedAttachments, linkedAttachments } from './serviceLinks'

/** 画布文件里的 `"file": "…"` 字段（vault 相对路径） */
const CANVAS_FILE_RE = /"file"\s*:\s*"([^"\\]*)"/g

/** 回收域需要的最小文件形状（TFile 的结构子集） */
export interface TrashFile {
  readonly name: string
  readonly path: string
  readonly extension?: string
}

/** 可 detach 的标签页句柄（WorkspaceLeaf 的结构子集） */
export interface TrashLeaf {
  detach(): void
}

/**
 * 回收域与宿主之间的最小接口。MomoService 在 index.ts 里用真实 vault/app
 * 组装它；本模块只认这些能力，不认 obsidian。
 */
export interface TrashHost {
  readonly data: MomoData
  /** 路径上是否存在任何抽象文件 / 目录（uniqueTrashName / restoreOne 的占位判据） */
  exists(path: string): boolean
  /** 是 TFile 才返回，否则 null */
  getFile(path: string): TrashFile | null
  isFolder(path: string): boolean
  trashNames(): string[]
  ensureRoot(): Promise<void>
  rename(file: TrashFile, to: string): Promise<void>
  cachedRead(file: TrashFile): Promise<string>
  trashFile(file: TrashFile): Promise<void>
  getMarkdownFiles(): TrashFile[]
  getAllFiles(): TrashFile[]
  resolvedLinks(): Record<string, Record<string, number>>
  normalizePath(path: string): string
  leavesShowing(path: string): TrashLeaf[]
  notice(message: string): void
  notesPath(): string
  attachmentsPath(): string
  trashPath(name: string): string
  beginQuiet(): void
  endQuiet(): void
  persistBestEffort(): Promise<void>
  listEntries(): Promise<MomoEntry[]>
  listTrash(): Promise<TrashItem[]>
  listAttachmentFiles(): Promise<{ path: string; size: number; mtime: number }[]>
}

/** 回收目录里可用的文件名：已存在则追加 -1/-2…（与 restoreOne 的重名策略对称；工单 WO-2） */
function uniqueTrashName(host: TrashHost, name: string): string {
  if (!host.exists(host.trashPath(name))) return name
  const base = name.replace(/\.md$/, '')
  let i = 1
  while (host.exists(host.trashPath(`${base}-${i}.md`))) i++
  return `${base}-${i}.md`
}

/**
 * 批量软删（多选工具栏「删除到回收站」；单卡删除按钮传单元素数组走同一条路）：
 * 逐条 rename + 登记，data.json 收尾只落盘一次；批量期间抑制事件刷新（见 quiet），
 * 结束后由 caps 层做一次全量 refresh。保留「单个失败即停」语义（BUSINESS.md §4/§9，
 * 与批量加标签的「单条失败不中断」刻意不同）：某条 rename 抛错即中止，已完成的
 * 登记照常落盘，错误连同已删条数一起抛给 caps 层提示。
 * 返回**实际落盘的回收文件名列表**（供 caps 层做「一步撤销」，工单 WO-5）；重名自动 -1/-2…（WO-2）。
 */
export async function trashMany(host: TrashHost, paths: readonly string[]): Promise<string[]> {
  const names: string[] = []
  host.beginQuiet()
  try {
    await host.ensureRoot()
    for (const path of paths) {
      const file = host.getFile(path)
      if (!file) continue
      // 回收目录可能已有同名文件（历史平铺在根目录的文件与 notes/ 新文件可以同名，
      // fileNameFor 只查 notes/）→ 重名加 -1/-2…，否则 rename 会报错并让整批停在中途（工单 WO-2）
      const stored = uniqueTrashName(host, file.name)
      // 先记下打开着这条 Momo 的标签页（rename 之后 Obsidian 会把它们跟到 trash 目录）
      const openLeaves = host.leavesShowing(path)
      await host.rename(file, host.trashPath(stored))
      host.data.trash[stored] = { originalPath: path, deletedAt: new Date().toISOString() }
      names.push(stored)
      for (const leaf of openLeaves) leaf.detach()
    }
  } catch (e) {
    throw new Error(
      copy.errors.deletePartial({ done: names.length, reason: errMsg(e) }),
    )
  } finally {
    host.endQuiet()
    // B08：登记必须落盘（否则重载后 listTrash 给空 originalPath，恢复回退 notes/，
    // 原路径元数据永久丢失）；但 persist 失败只提示，绝不覆盖「已删除 X 条，第 Y 条失败」
    if (names.length > 0) await host.persistBestEffort()
  }
  return names
}

/** 恢复单条：移回原路径（占用则加序号），无登记 / 原路径不可用回退 notes 目录。
 *  只就地清登记、不落盘，由调用方统一 persist（单条 / 全部恢复共用）。 */
async function restoreOne(host: TrashHost, name: string): Promise<boolean> {
  const record = host.data.trash[name]
  const file = host.getFile(host.trashPath(name))
  if (!file) {
    // 文件已不存在（手工删掉等）：清掉无文件的登记
    delete host.data.trash[name]
    return false
  }
  const fallback = host.normalizePath(`${host.notesPath()}/${name}`)
  const original = record?.originalPath
  const originalDir = original ? original.slice(0, original.lastIndexOf('/')) : ''
  // 原路径不可用（无登记 / 父目录已不存在）→ 回退 notes 目录
  let target =
    original &&
    originalDir &&
    host.isFolder(originalDir)
      ? original
      : fallback
  if (host.exists(target)) {
    // 原路径被占用 → 依次尝试 -1/-2/… 序号，直到可用（原来只试一次，重名会抛错）
    const base = target.replace(/\.md$/, '')
    let i = 1
    while (host.exists(host.normalizePath(`${base}-${i}.md`))) i++
    target = host.normalizePath(`${base}-${i}.md`)
  }
  await host.rename(file, target)
  delete host.data.trash[name]
  return true
}

/** 恢复：优先按登记原路径移回（占用则加序号），无登记/原路径占用回退 notes 目录，清除登记 */
export async function restore(host: TrashHost, name: string): Promise<void> {
  // BUG-68a：与 trashMany 对齐——rename 的 vault 事件经 emitSoon 排 150ms 后
  // 自己刷新一次，caps 层收尾又显式 refresh 一次，单次恢复因此跑两轮
  // listEntries + listTrash。单条也进 quiet 窗口，事件全丢，只留 caps 那一次。
  host.beginQuiet()
  try {
    await restoreOne(host, name)
  } finally {
    host.endQuiet()
  }
  // BUG-179b：与 trashMany / restoreMany / purge / purgeAll 对齐走 best-effort——
  // 文件此刻已经移回原处，唯一还没落盘的是回收登记删除（自愈安全动作，下次启动
  // 会清悬空键）。旧实现的严格 persist 在 data.json 只读时会把这次成功报成
  // 「恢复失败」（Notice + 列表不刷新），反馈是错的。
  await host.persistBestEffort()
}

/** 全部恢复：逐条按 restore 规则移回，登记一次性落盘；返回实际恢复的文件数 */
export async function restoreAll(host: TrashHost): Promise<number> {
  return restoreMany(host, host.trashNames())
}

/**
 * 按名恢复一批（“删除后一步撤销”与“全部恢复”共用；工单 WO-5）：
 * 逐条按 restore 规则移回，登记一次性落盘。不存在的名字由 restoreOne 自行清登记。
 */
export async function restoreMany(host: TrashHost, names: readonly string[]): Promise<number> {
  let n = 0
  host.beginQuiet()
  try {
    for (const name of names) {
      if (await restoreOne(host, name)) n++
    }
  } catch (e) {
    // B08：错误带成功计数——否则报错说「失败」但文件其实已移回，误导用户
    throw new Error(
      copy.errors.restorePartial({ done: n, reason: errMsg(e) }),
    )
  } finally {
    host.endQuiet()
    // B08：persist 从 try 外挪进 finally，且单独 try/catch——中途 rename 失败时
    // 已成功恢复的条目登记已落盘，内存与盘面不撕裂
    if (names.length > 0) await host.persistBestEffort()
  }
  return n
}

/** 彻底清除（不可恢复；UI 负责二次确认）
 *
 *  BUG-226：语义是「用户点了彻底清除」，所以删除经 `app.fileManager.trashFile()`
 *  跟用户偏好走（系统回收站 / `.trash` / 彻底删）——旧实现 `vault.delete(file, true)`
 *  绕开那个设置。对插件而言结果不变：登记与列表在下面照常清掉；差别只在文件落到
 *  哪里（偏好是回收站时用户反而还有一次找回的机会，比不可逆删除更稳）。 */
export async function purge(host: TrashHost, name: string): Promise<void> {
  const path = host.trashPath(name)
  const openLeaves = host.leavesShowing(path)
  // BUG-241：附件引用要在这条笔记被删掉**之前**读盘——删完就没有第二份正文了
  const refs = await trashEntryAttachmentRefs(host, name)
  // BUG-68a：同 restore——vault 删除的事件刷新与 caps 收尾 refresh 会叠成
  // 两轮全量；单条彻底删除也进 quiet 窗口，只留 caps 那一次。
  host.beginQuiet()
  try {
    const file = host.getFile(path)
    if (file) await host.trashFile(file)
  } finally {
    host.endQuiet()
  }
  delete host.data.trash[name]
  // 先收标签再落盘：persist 放在 detach 之后 await，磁盘慢时不至于让 UI 白等多等一轮
  for (const leaf of openLeaves) leaf.detach()
  await host.persistBestEffort()
  // BUG-241：笔记走了，只属于它的附件也走（还有别的笔记在用的图留下）
  await purgeOrphanAttachments(host, new Set(refs), new Set([path]))
}

/** 清空回收站（不可恢复；UI 负责二次确认），返回实际删除的文件数
 *
 *  BUG-226：逐条经 `app.fileManager.trashFile()`（用户的删除偏好），与 purge 同口径；
 *  失败语义也是逐条的——偏好那条路抛错时和旧的 `vault.delete` 一样往外抛，
 *  下面 B08 的「已删 N 条」计数与登记只清成功条，都不变。 */
export async function purgeAll(host: TrashHost): Promise<number> {
  const names = host.trashNames()
  const openLeaves = names.flatMap((name) => host.leavesShowing(host.trashPath(name)))
  host.beginQuiet()
  // 实际处理条数：中途抛错时错误信息里的「已删 N 条」必须是真的（旧写法用
  // `names.length - Object.keys(trash).length` 反推，data.trash 里残留的
  // 「文件已不在、登记没清」的键会让它少算，甚至算出负数）。
  let done = 0
  // 只有**真删成功**的那几条才进 purgedPaths（BUG-241 / BUG-243）：中途失败时留在回收站
  // 里的笔记仍是某些附件的引用方，把它们算进「已消失」会让孤儿判据误删别人的图。
  let failure: unknown = null
  const purgedPaths = new Set<string>()
  try {
    for (const name of names) {
      const path = host.trashPath(name)
      const file = host.getFile(path)
      if (file) await host.trashFile(file)
      delete host.data.trash[name]
      purgedPaths.add(path)
      done++
    }
  } catch (e) {
    // B08：带已删条数的错误信息，避免「报失败但其实删了」的误导。
    // 不在这里抛：先把附件扫尾跑完（下面），再抛同一个错。
    failure = e
  } finally {
    host.endQuiet()
    // B08：登记落盘进 finally + 单独 try/catch，失败只提示、不覆盖主错误
    await host.persistBestEffort()
    for (const leaf of openLeaves) leaf.detach()
  }
  // BUG-243：「清空回收站」这一步顺带把附件目录里**没有任何笔记引用**的孤儿清掉。
  // 它自然覆盖刚被删掉那几条笔记自己的图（此刻已无人引用），所以这一步不再单独收集候选。
  const swept = await sweepOrphanAttachments(host, purgedPaths)
  if (swept > 0) host.notice(copy.trash.notice.orphansSwept(swept))
  if (failure !== null) {
    throw new Error(
      copy.errors.purgePartial({
        done,
        reason: errMsg(failure),
      }),
    )
  }
  return done
}

/**
 * 回收站条目引用的附件路径（BUG-241）。**必须在笔记文件被删掉之前调用**——
 * 删完就没有第二份正文了。相对链接按登记的 `originalPath` 目录解析：笔记搬进
 * 回收目录后，`../attachments/x.png` 这类写法只有在原目录下才成立；
 * 登记缺失（极少数降级路径）时退回回收目录内的路径，notes/ 与 trash/ 同层时结果一致。
 */
async function trashEntryAttachmentRefs(host: TrashHost, name: string): Promise<string[]> {
  const file = host.getFile(host.trashPath(name))
  if (!file) return []
  let raw: string
  try {
    raw = await host.cachedRead(file)
  } catch (e) {
    console.debug(`[Momo] 彻底删除时读不到笔记正文，跳过附件清理：${file.path}`, e)
    return []
  }
  const notePath = host.data.trash[name]?.originalPath || file.path
  return embeddedAttachments(raw, notePath, host.attachmentsPath())
}

/**
 * 「这个附件还有人在用」的判据集（BUG-241），两道一起看：
 *   ① 宿主的链接索引 `resolvedLinks`——只查内存索引、不读正文，且**覆盖全库**
 *      （别的非 Momo 笔记把 Momo 附件嵌进自己正文时，删图等于拆掉别人的文章）；
 *   ② 其余 Momo 条目现读现算——索引可能还没跟上刚落盘的链接；宿主没有该索引
 *      （测试假件 / 极端情况）时这是唯一判据。
 * `purgedPaths` 里那几条（正在被彻底删掉的回收站条目）不算「别人」。
 */
async function stillReferencedAttachments(host: TrashHost, purgedPaths: ReadonlySet<string>): Promise<Set<string>> {
  const root = host.attachmentsPath()
  const kept = new Set<string>()
  for (const [source, dests] of Object.entries(host.resolvedLinks())) {
    if (purgedPaths.has(source)) continue
    for (const target of Object.keys(dests)) kept.add(host.normalizePath(target))
  }
  for (const entry of await host.listEntries()) {
    for (const path of linkedAttachments(entry.content, entry.path, root)) kept.add(path)
  }
  for (const item of await host.listTrash()) {
    if (purgedPaths.has(item.entry.path)) continue
    const notePath = item.record.originalPath || item.entry.path
    for (const path of linkedAttachments(item.entry.content, notePath, root)) kept.add(path)
  }
  return kept
}

/**
 * 「这个附件还有人在用」的**全库**判据集（BUG-243，清空回收站的孤儿扫描专用）。
 * 比 `stillReferencedAttachments` 宽、也贵，三路取并集：
 *   ① 宿主的链接索引 `resolvedLinks`（不读正文，覆盖全库已解析的链接）；
 *   ② **全库 markdown 正文**（非 Momo 笔记、回收站里的笔记、草稿都在内）——补宿主
 *      索引照不到的形状（`<img src>` 这类 HTML 图片、指到错路径的旧链接）；
 *   ③ 画布 `.canvas` 的 `"file"` 字段——宿主不解析画布，那些边不在 resolvedLinks 里。
 *
 * 为什么单条彻底删除不用这一把（用它的是 `purge` 那条路的 `stillReferencedAttachments`）：
 * 判据面与动作面**配平**。单条删除只清「这条笔记自己的图」，Momo 索引 + 宿主链接图
 * 足够；清空回收站要判「**全库**没有任何人引用」，才值得把全库正文过一遍
 * （一次全量 cachedRead，只在用户点那颗全局按钮时付一次）。
 *
 * 任何一份正文读不到就**上抛**：调用方据此整体放弃清理——读不到的那一篇可能正是
 * 某个附件的唯一引用方，猜不得（宁可留着孤儿，不可误删在用的图）。
 */
async function vaultReferencedAttachments(host: TrashHost, purgedPaths: ReadonlySet<string>): Promise<Set<string>> {
  const root = host.attachmentsPath()
  const prefix = `${root}/`
  const kept = new Set<string>()
  for (const [source, dests] of Object.entries(host.resolvedLinks())) {
    if (purgedPaths.has(source)) continue
    for (const target of Object.keys(dests)) kept.add(host.normalizePath(target))
  }
  for (const file of host.getMarkdownFiles()) {
    if (purgedPaths.has(file.path)) continue
    const raw = await host.cachedRead(file)
    for (const path of linkedAttachments(raw, file.path, root)) kept.add(path)
  }
  for (const file of host.getAllFiles()) {
    if (file.extension !== 'canvas' || purgedPaths.has(file.path)) continue
    const raw = await host.cachedRead(file)
    for (const m of raw.matchAll(CANVAS_FILE_RE)) {
      // 画布存的是 vault 相对路径（不是相对画布目录），所以直接归一后比前缀
      const path = host.normalizePath((m[1] ?? '').trim())
      if (path !== '' && path.startsWith(prefix)) kept.add(path)
    }
  }
  return kept
}

/**
 * 彻底删除的收尾：把候选附件里「没有任何其它笔记引用」的清掉（BUG-241）。
 *
 * 三条纪律：
 *   · 只在附件目录内动手（前缀双保险，候选本来就已滤过一遍）；
 *   · 判据拿不到（读盘 / 索引异常）就**一条都不删**——宁可留孤儿图，不可误删别处在用的图；
 *   · 单条失败只记日志、不打断：笔记已经删了，图片清不掉不该把整次彻底删除报成失败。
 * 删除同样经 `fileManager.trashFile`（BUG-226 同口径，跟用户的删除偏好走）。
 */
async function purgeOrphanAttachments(
  host: TrashHost,
  candidates: ReadonlySet<string>,
  purgedPaths: ReadonlySet<string>,
): Promise<void> {
  if (candidates.size === 0) return
  let kept: Set<string>
  try {
    kept = await stillReferencedAttachments(host, purgedPaths)
  } catch (e) {
    console.debug('[Momo] 附件引用扫描失败，本次不清理附件', e)
    return
  }
  const prefix = `${host.attachmentsPath()}/`
  host.beginQuiet()
  try {
    for (const path of candidates) {
      if (!path.startsWith(prefix) || kept.has(path)) continue
      const file = host.getFile(path)
      if (!file) continue
      try {
        await host.trashFile(file)
      } catch (e) {
        console.debug(`[Momo] 附件清理失败，已跳过：${path}`, e)
      }
    }
  } finally {
    host.endQuiet()
  }
}

/**
 * 清空回收站的收尾：把附件目录里**没有任何笔记引用**的孤儿文件一并清掉（BUG-243），
 * 返回实际清掉的文件数。用户报障「每次点清空回收站时应该自动识别孤儿附件并删掉」。
 *
 * 与 `purgeOrphanAttachments` 同源的三条纪律（判据拿不到就一个都不删 / 单条失败只记日志 /
 * 删除经 `fileManager.trashFile`），差别只有判据面：这里走全库那一把
 * （`vaultReferencedAttachments`），因为「孤儿」= **全库**没人引用。
 *
 * 范围：`attachmentsDir` 的**直接子项**——与 `listAttachmentFiles`（统计页）同一口径，
 * 插件的图片落点就只有这一层；子目录里的文件不碰（不是插件写的，也拿不到同一份清单）。
 */
async function sweepOrphanAttachments(host: TrashHost, purgedPaths: ReadonlySet<string>): Promise<number> {
  let kept: Set<string>
  try {
    kept = await vaultReferencedAttachments(host, purgedPaths)
  } catch (e) {
    console.debug('[Momo] 附件引用扫描失败，本次不清孤儿附件', e)
    return 0
  }
  let removed = 0
  host.beginQuiet()
  try {
    for (const file of await host.listAttachmentFiles()) {
      if (kept.has(file.path)) continue
      const target = host.getFile(file.path)
      if (!target) continue
      try {
        await host.trashFile(target)
        removed++
      } catch (e) {
        console.debug(`[Momo] 孤儿附件清理失败，已跳过：${file.path}`, e)
      }
    }
  } finally {
    host.endQuiet()
  }
  return removed
}

