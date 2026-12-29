import type {
  AddTagsResult,
  BrandIcon,
  CardColor,
  CardShareContent,
  CardStamp,
  CardShareTheme,
  ColorScheme,
  MomoEntry,
  Density,
  DensityViewPref,
  FontPackId,
  LangPref,
  RemoveTagsResult,
  ReviewedFilter,
  SavedFilter,
  SidebarSections,
  SortMode,
  StatsRange,
  StatsSections,
  TagPosition,
  TagMatchMode,
  TagSortKey,
  TrashItem,
  UiScale,
  WarmRatio,
} from '../../momo/types'
import type { PremiumFeature } from '../../momo/core'
import type { Entitlements } from '../../momo/account/entitlement'
import type { ReviewMode } from '../../momo/review'
import type { TagFilterState } from '../../momo/tags'
import type { IconOverrides } from '../../momo/icons'
import type { FontPackFailure } from '../../momo/fonts/pack'
import type { FontFaceSpec } from '../../momo/fonts/pack'
import type { TagPickerMode } from '../tags/picker/rows'

// UI store 的类型层（依赖锁定：ui/ 不直接 import obsidian，
// 渲染与文件能力由 views 层经 init() 注入的 caps 进入）。
//
// 拆 slices 之后这里仍是**唯一真源**：UiState 的字段 / 动作签名只在这一处声明，
// 各 slice 用 `Pick<UiState, ...>` 约束自己提供了哪些动作——少一个、签名不一致都编译不过。

/**
 * 视图偏好补丁（`data.json` 的 `prefs` 段）。caps.savePrefs 与 store.setPrefs
 * 共用同一份形状，两边不许各写一遍。
 */
export type PrefsPatch = {
  density?: Density
  /** 顶栏视图分段的显隐与顺序（v0.9.17）：数组顺序即顶栏顺序 */
  densityViews?: DensityViewPref[]
  sidebar?: boolean
  pinned?: string[]
  pinnedNotes?: string[]
  reviewSeen?: Record<string, string>
  /** 回顾抽法档位（2026-10-24 起持久化）：默认随机 = 本字段存在前每次重载后的实际档位 */
  reviewMode?: ReviewMode
  sortMode?: SortMode
  /** 侧栏标签区排序键（v0.9.18，持久化偏好；默认「数量」= 升级前写死的行为） */
  tagSort?: TagSortKey
  /** 多选标签组合方式（2026-10-12，持久化偏好；默认「并集」= 升级前写死的行为） */
  tagMatchMode?: TagMatchMode
  /** 用户保存的命名筛选方案（持久化用户数据；恢复默认不清空） */
  savedFilters?: SavedFilter[]
  sidebarWidth?: number
  sidebarSide?: 'left' | 'right'
  sections?: SidebarSections
  statsSections?: StatsSections
  reviewCount?: number
  statsRange?: StatsRange
  statsCustomFrom?: string | null
  statsCustomTo?: string | null
  colorScheme?: ColorScheme
  customCss?: string
  uiFont?: string
  cardFont?: string
  titleFromFirstLine?: boolean
  titleMaxChars?: number
  readOnly?: boolean
  brandIcon?: BrandIcon
  brandName?: string
  tagPosition?: TagPosition
  cardFontSize?: number
  cardTitleSize?: number
  cardRadius?: number
  cardGap?: UiScale
  cardStamp?: CardStamp
  showCharCount?: boolean
  /** 卡片元信息行右上角那排操作按钮的显隐（v0.9.22，默认 true = 升级前写死的行为） */
  showCardCopy?: boolean
  showCardTag?: boolean
  showCardDelete?: boolean
  showCardShare?: boolean
  /** 卡片标记颜色按钮（2026-12-07，默认 true） */
  showCardColor?: boolean
  /** 分享图片内容开关（上次选择，落盘；只影响本机导出） */
  shareContent?: CardShareContent
  /** 切密度意图期的正文预热比例（v0.9.14 起可配） */
  warmRatio?: WarmRatio
  /** 界面语言（'auto' = 跟随 Obsidian；固定值 = 设置页手动选的） */
  lang?: LangPref
  /** 左上角自定义图标清单（v0.9.12 多图）：上传图片的 vault 相对路径 */
  brandIconImages?: string[]
  /** 左上角自定义图标（上传图片的 vault 相对路径）；空串 = 用预设形状 */
  brandIconImage?: string
  /** 语义图标覆写表（v0.9.36）：语义名 → Lucide 库 id，稀疏（缺省 = Momo 原形） */
  icons?: IconOverrides
}

/**
 * 宿主 DOM 工厂面（BUG-235）：`src/ui/` 不许 import obsidian、也不许直接
 * `document.createElement` / `createDocumentFragment`——Obsidian 评审
 * `obsidianmd/prefer-create-el` 要的是宿主的 `createEl` / `createFragment`，
 * 而它们是**宿主全局**（jsdom 里没有），这一层的契约是「能脱离 Obsidian 单测」。
 * 于是「建元素」下沉到 views 侧，经这里注入：`src/views/caps.ts` 用 Obsidian 的
 * 全局助手实现它，测试侧的 mock 用 jsdom 的 document 实现它。
 *
 * 只管「建」：`document.createTextNode` / `createTreeWalker` 不在 prefer-create-el
 * 管辖内，仍由 ui/ 直接调。
 */
export interface MomoDomFactory {
  /** 建一个元素；`cls` 非空时**整体**设为 className（与旧的 `el.className = cls` 等价） */
  el<T extends keyof HTMLElementTagNameMap>(tag: T, cls?: string): HTMLElementTagNameMap[T]
  /** 建一个文档片段（`highlightMatches` 包 `<mark>` 时的中转容器） */
  fragment(): DocumentFragment
}

/** 卡片分享图片渲染结果：成功带 PNG Blob 与像素尺寸，失败带可本地化原因 */
export type CardShareRenderResult =
  | { ok: true; blob: Blob; width: number; height: number }
  | { ok: false; reason: 'too-long' | 'source-gone' | 'render-failed' }

export interface MomoCaps {
  renderMarkdown(container: HTMLElement, markdown: string): Promise<void>  /**
   * 释放某个容器的正文渲染生命周期（BUG-218）：渲染时给 `MarkdownRenderer.render`
   * 传的 Component 是**按容器**建的（评审口径 `obsidianmd/no-plugin-as-component`：
   * 传主插件实例会让渲染期登记的子组件永不释放）。容器不再用（React 摘掉卡片 /
   * 预热容器用完即弃）时调它，登记过的子组件才跟着卸载。
   * 可选：缺省实现（老 mock / 无渲染需求的宿主）不调也不影响正文上屏。
   */
  releaseMarkdown?(container: HTMLElement): void
  /** 宿主 DOM 工厂（BUG-235，理由见 MomoDomFactory）：渲染路径建游离容器 / 高亮 `<mark>` 用 */
  dom: MomoDomFactory
  /**
   * 剪贴板**写入**的唯一出口（BUG-235，评审 Recommendation「Clipboard Access」的
   * 收敛落点）。全仓只有两个写入点，都走它：卡片操作行的「复制」按钮
   * （`ui/card/CopyButton.tsx`）与 `views.tsx` 的 document 级 Ctrl/Cmd+C 兜底。
   * `attachmentPaste.ts` 读的是用户自己粘贴事件的 `clipboardData`，不是剪贴板
   * 读取，与这里无关。
   *
   * 契约（三条，写死在这里）：
   * ① **只在用户手势里写**——点击复制按钮、按下 Ctrl/Cmd+C；不在 effect /
   *    定时器 / 渲染路径里调；
   * ② **永不读剪贴板**——本能力只有 write 一个方向；
   * ③ **失败静默**——写失败（document 失焦 / 权限拒绝 / 环境没有 clipboard API）
   *    时 reject 由调用方处理：Ctrl+C 兜底整条吞掉、让原生复制兜底（同一文本被
   *    写两遍，后果良性），CopyButton 照常显示失败态（B12 / BUG-155 的语义）。
   *    两处都不弹 Notice、不重试。
   */
  writeClipboard(text: string): Promise<void>
  /** 把当前卡片 DOM 生成为所选配色 / 内容的本地 PNG；不写 vault、不联网 */
  renderCardImage(
    card: HTMLElement,
    theme: CardShareTheme,
    content: CardShareContent,
  ): Promise<CardShareRenderResult>
  /** 把已生成的 PNG 写入剪贴板；只允许在用户点击手势里调用 */
  copyImage(blob: Blob): Promise<void>
  /** 把已生成的 PNG 下载到用户选择的位置；不写 vault */
  downloadImage(blob: Blob, filename: string): Promise<void>
  /** 发布一条 Momo（刷新列表；失败时抛错由调用方恢复文本） */
  publish(content: string, tags: string[]): Promise<void>
  /** 新建 Momo 并打开编辑器 */
  openNew(): void
  openInEditor(path: string): void
  /**
   * 补记到 `day`（YYYY-MM-DD 本地日）：建空白 Momo 到那天并在 Obsidian 编辑器打开（失败抛错）。
   * （pickBackfillDay 已随 Q14 摘除：全仓无消费者——补记入口走 backfillNew，日期
   * 来自筛选胶囊；命令面板那条路直调 views 侧的模块级函数、不经 caps。）
   */
  backfillNew?(day: string): Promise<void>
  /** 就地编辑保存：写回原文件正文（保留 frontmatter），刷新列表 */
  saveEntry(path: string, content: string): Promise<void>
  /**
   * 给单张卡片设置标记色（2026-12-07）：只写 frontmatter `momoColor`，
   * 空串 = 删除该键（无标记）。写失败由 caps 层 Notice + rethrow。
   */
  setCardColor(path: string, color: CardColor | ''): Promise<void>
  /**
   * 批量添加标签（多选工具栏）：只写 frontmatter `tags`，正文不动；
   * 已含该标签的 Momo 跳过（不写盘）。写操作串行、单条失败不中断，
   * 汇总提示由本层负责（ui/ 不 import obsidian）。
   */
  addTags(paths: string[], tags: string[]): Promise<AddTagsResult>
  /**
   * 批量移除标签（多选工具栏「去标签」）：从这批 Momo 里摘掉指定标签，
   * frontmatter 与正文行内两处一起改（只改一处会被另一处读回来），
   * 精确匹配、不连带子标签。串行、单条失败不中断，汇总提示由本层负责。
   */
  removeTags(paths: string[], tags: string[]): Promise<RemoveTagsResult>
  /**
   * 标签改名 / 合并（读取侧维护）：把 from 及其整棵子树改写成 to，
   * 同时改 frontmatter tags 与正文行内 #标签；串行、单条失败不中断，
   * 汇总提示由本层负责。
   */
  renameTag(from: string, to: string): Promise<{ updated: number; failed: number }>
  /** 删除标签：只删精确匹配的那一个（不连带子标签），提示同上 */
  deleteTag(tag: string): Promise<{ updated: number; failed: number }>
  /**
   * 批量软删（多选工具栏「删除到回收站」；单卡删除按钮传单元素数组）：
   * service 层一次批量 rename + 一次落盘，成功条数汇总提示由 caps 层负责。
   * 保留「单个失败即停」：抛错时错误信息含已删条数，已删部分照常生效。
   * 返回实际落盘的回收文件名（供 caps 层的一步撤销用）。
   */
  trashMany(paths: readonly string[]): Promise<{ count: number; names: string[] }>
  restore(name: string): Promise<void>
  /** 全部恢复（UI 提供入口）；把回收站里的 Momo 一次性移回 */
  restoreAll(): Promise<void>
  purge(name: string): Promise<void>
  /** 清空回收站（UI 负责二次确认） */
  purgeAll(): Promise<void>
  /**
   * 二次确认弹窗（Obsidian Modal，views 层注入 —— ui/ 不 import obsidian）。
   * resolve true = 用户点了确认按钮；Esc / 点关闭 / 取消都是 false。
   * 2026-10-10 起没有 title 字段（BUG-160：所有 dialog 左上角都不放标题——
   * 标题和主动作按钮是同一句话的第二遍）。
   */
  confirmDialog(options: { message: string; confirmText?: string; danger?: boolean }): Promise<boolean>
  /** 图片落盘到附件目录，返回 vault 路径 */
  attachImage(name: string, data: ArrayBuffer): Promise<string>
  /** 列出附件目录的文件 */
  listAttachmentFiles?(): Promise<{ path: string; size: number; mtime: number }[]>
  /**
   * vault 内路径 → 可放进 `<img src>` 的 URL（views 层包 Obsidian 的
   * `vault.adapter.getResourcePath`，app:// 协议，移动端也认）。左上角自定义图标
   * 用它把盘上的图片显示进品牌标。
   */
  resourceUrl(path: string): string
  /**
   * 开源字体包（2026-10-13，按需下载复活的内置字体）的状态：每套装没装
   * （`<插件目录>/fonts/` 里文件齐不齐；没有记账版本——字体资产名与内容不随
   * 插件版本变）。设置页的字体格子据此分「已下载 / 未下载」两态。
   */
  fontPackStatus?(): Promise<{ packs: Record<FontPackId, boolean> }>
  /**
   * 下载一套字体包（2026-10-13）：用户显式点击才触发（与星球资源包同为白名单内
   * 的联网动作）。逐件校验后写盘，全部成功这套才算装上；返回失败件名清单与失败
   * 口径（`missing` = 这一版还没发字体资产 / `corrupt` = 字节被改写 / `network` =
   * 其余）。`onProgress(done, total)` 供 UI 报进度。
   */
  downloadFontPack?(
    id: FontPackId,
    onProgress?: (done: number, total: number) => void,
  ): Promise<{ ok: boolean; failed: string[]; reason: FontPackFailure }>
  /**
   * 读回一套字体包的全部字节（供 `fontStyle.registerFontFaces` 注册 FontFace）。
   * 缺件即 reject——调用方按「没装上」处理，字体栈自己回落。
   */
  fontPackFontFaces?(id: FontPackId): Promise<FontFaceSpec[]>
  savePrefs(prefs: PrefsPatch): Promise<void>
  listEntries(): Promise<MomoEntry[]>
  /** 回收站行（文件名 + 软删登记 + 完整索引投影，见 `TrashItem`） */
  listTrash(): Promise<TrashItem[]>
  // ---- premium caps（P2 锁点，docs/design/feature-registry-design.md §4）----
  // 可选成员（先例 listAttachmentFiles?）：免费构建 buildCaps **不组装**它们 =
  // 键不存在，UI 摸不到（编译期边界）。各成员的实现与 entitlement 组装在
  // P4–P6（备份 / 广场 / 洞察）落地；签名在那几期按真实形状修订。
  /** 云端备份（P4）：把全库单向备份到服务端 */
  cloudBackup?(): Promise<void>
  /** 分享到广场（P5）：把一条 Momo 以快照分享 */
  plazaShare?(path: string): Promise<void>
  /** 洞察（P6）：Agent 分析一条 / 一组笔记，返回文本结果 */
  agentInsight?(path: string): Promise<string>
}

export type MainMode = 'list' | 'review' | 'trash' | 'stats'

export type { ReviewedFilter } from '../../momo/types'

export interface UiState {
  caps: MomoCaps | null
  /**
   * premium 权益判定（P2 锁点）：所有付费入口经 `premiumActive(feature)` 过闸。
   * P3 接 `account` 段的 entitlement 缓存（含离线宽限期口径）后才有真值；
   * 在那之前恒 false = 一切付费门锁死（免费用户行为零变化）。
   * 它**不是 prefs**：由 account 段回灌，不走 caps.savePrefs。
   */
  premiumActive(feature: PremiumFeature): boolean
  /**
   * entitlement 缓存与它的验证新鲜度（R2a：`service.account` → store 的回灌目标）。
   * `premiumActive` 的判据 = 这两个值 + account/entitlement.ts 的离线宽限口径
   * （`entitlementActive`，缓存超 72h 未验证成功即回落锁死）。
   * **它们不是 prefs**：由 account 段回灌（views.tsx 构造处，模式同旁边 60 个
   * prefs 回灌），不走 caps.savePrefs；未登录 = 空权益 + null ⇒ 全部付费门锁死。
   */
  entitlements: Entitlements
  accountCachedAt: string | null
  entries: MomoEntry[]
  /**
   * 回收站行（v0.9.26 起带完整索引投影 `entry`）：回收站页按正常卡片渲染它们，
   * 筛选口径与列表一致（消费路径见 Trash.tsx 的 useMatchedInputs + matchEntries）。
   * 引用守卫在 store/refresh.ts（N02）。
   */
  trash: TrashItem[]
  loading: boolean
  /**
   * 最近一次**读盘**失败的用户可读文案；任何一轮读成功即清回 null。
   *
   * 会话态，不落 prefs。存在的理由：读失败时用户眼前是**上一次的旧数据**，
   * 界面与数据都自洽、没有任何破绽——只有控制台知道这一轮没读成（M3）。
   * 消费面是 `ui/shell/ReadErrorBanner`（自订阅，不占 App.tsx 的 15 个 selector）。
   */
  readError: string | null
  mode: MainMode
  density: Density
  /**
   * 顶栏「视图」分段的显隐与顺序（持久化偏好，v0.9.17）：数组顺序即顶栏按钮顺序，
   * `on` = 这一档显不显示，至少保留一项开着（收口见 momo/types 的 sanitizeDensityViews）。
   *
   * 与下面的 `density`（此刻在看哪一档）是两件事：这个管「顶栏摆哪几个、什么顺序」，
   * 那个管「现在看的是哪一档」。设置页关掉当前正在看的那一档时会顺带回退 `density`。
   */
  densityViews: DensityViewPref[]
  sidebar: boolean
  /** 列表排序（排序键 × 方向四值枚举，持久化到 data.json；默认 createdDesc = 新→旧） */
  sortMode: SortMode
  /**
   * 侧栏标签区排序键（v0.9.18，持久化偏好）：管「全部标签」列表里标签行的先后。
   * 默认 `count`（数量多→少）= v0.9.18 之前写死的那个顺序，老盘逐行不变。
   * 别与上面的 `sortMode` 混：那个管主区卡片流。
   */
  tagSort: TagSortKey
  /**
   * 多选标签时主区卡片的匹配口径（2026-10-12，**持久化偏好**，同 tagSort 的路子）：
   * `union` = 并集（含任一已选标签即显示，默认）、`intersection` = 交集（同时含全部才显示）。
   * 在侧栏「过滤标签」输入框右侧那枚按钮的浮层里切，动作是 `setTagMatchMode`。
   *
   * 与 `tagFilter`（会话内 transient）的分工：那个定「侧栏显示哪些标签行」，
   * 这个定「主区怎么组合用户点中的那些行」——一个是挑选候选，一个是读命中口径。
   */
  tagMatchMode: TagMatchMode
  /** 用户保存的命名筛选方案（持久化用户数据；只存条件快照，不写 Momo 文件） */
  savedFilters: SavedFilter[]
  /** 当前应用的方案 id；null = 手动筛选。会话态，不落盘。 */
  activeSavedFilterId: string | null
  /** 应用方案时递增：强制搜索草稿机撤销同值但尚未提交的输入。会话态，不落盘。 */
  searchDraftEpoch: number
  /**
   * 侧栏标签区的两组筛选（v0.9.18，**会话内 transient，不入 data.json**）：
   * 时间 / 附件，组内单选互斥、跨组取交集（管道见 momo/tags/tagFilter.ts）。
   *
   * 与下面的 `filterTags` 是**两层不同的筛选**，别混：
   * - `tagFilter` 决定「侧栏显示哪些标签行」；
   * - `filterTags` 决定「主区显示哪些笔记」（点了标签行之后才生效）。
   * 两者唯一的关系是「左侧筛完，用户从可见的行里点一个」。
   *
   * 不落盘的理由同 v0.7.0 的下钻维度：它是「我现在想找点东西」的临时意图，
   * 重开面板还留着会让人莫名其妙少了半屏标签。
   */
  tagFilter: TagFilterState
  /** 筛选：搜索词 + 多日（来源为热力图点击，内部为并集）+ 标签，三类条件互相取交集 */
  search: string
  /** 热力图选中的日期集（并集：命中任一即显示）。空数组 = 不限日期，不清空搜索 */
  filterDates: string[]
  /** 标签筛选：存**身份键**（ADR-004），每个键命中整棵子树；多选为**并集**（任一命中即显示） */
  filterTags: string[]
  /**
   * 只看无标签 Momo（统计页「无标签」下钻）：与搜索可叠加（交集），但与标签 / 日期筛选互斥——
   * 选了任何标签或日期即自动退出本模式（结果集必为空，没有并存的意义）。
   */
  untaggedOnly: boolean
  /**
   * v0.7.0 统计页下钻新增的四个维度。设计原则：**与既有条件全部取交集**（不互斥），
   * 各自在筛选条里是一枚可移除的胶囊——「深夜 + 本周」「301–800 字 + 2 个标签」
   * 这类组合正是下钻想看到的。会话内 transient，不入 data.json。
   */
  /** 按小时（0–23，本地小时；并集，命中任一即显示） */
  filterHours: number[]
  /** 按星期（0 = 周一 … 6 = 周日；并集） */
  filterWeekdays: number[]
  /** 按正文字符数（trim 后长度，闭区间）——与字数分布 / 长记录占比同口径 */
  filterLength: { min: number; max: number } | null
  /** 按标签个数（按身份键去重后，闭区间）——与标签数分布同口径 */
  filterTagCount: { min: number; max: number } | null
  /**
   * 按回顾记录（`reviewSeen` 口径）。
   *
   * v0.9.37 起从两档扩到四档：`recent7` / `recent30` 是**带时间窗**的两档，
   * 对应「回顾」卡的「近 7 天回顾 / 近 30 天回顾」两格下钻（此前这两格与
   * 「最久未回顾」一样没绑事件，点了没反应）。窗口口径与
   * `momo/stats/coverage.ts` 的 `last7Start` / `last30Start` 同源——
   * 两处必须一致，否则点下去看到的条数与格子上的数字对不上（D-03）。
   */
  filterReviewed: ReviewedFilter | null
  /**
   * 下钻会话的「今天及以前」闸（BUG-181a）：统计侧每个计数都把未来（预写）条目排除在外
   * （`isFuture` / `allDayCounts` / `lifeCounts` 同一把尺，BUG-96 裁定），下钻列表必须
   * 同集合——否则「柱上写 5、点过去 6 张」。由统计页下钻动作置位；用户任何手动筛选动作
   * （toggleTag / 清筛选 / 切模式）即撤掉本闸——之后的列表不再承诺
   * 与某个格子的数字相等，预写条目照常显示（带 scheduled 徽标）。
   */
  drillPastOnly: boolean
  /** 置顶标签（身份键列表，ADR-004）：侧栏导航入口，顺序即展示顺序 */
  pinned: string[]
  /**
   * 置顶笔记（Momo 路径列表，v0.8.3）：列表密度顶部那个「置顶」组，
   * 顺序即组内展示顺序（先置顶的在前）。
   *
   * 与上面的 `pinned`（置顶**标签**，侧栏那套）是两件不相干的事，字段也不共用——
   * 这个管 Momo 怎么排，那个管标签怎么排。同属视图偏好（ADR-003）：只决定排列，
   * 不写进 Momo 文件。
   */
  pinnedNotes: string[]
  /** 回顾模式（随机 / 一周未看 / 一月未看 / 很久没看 / 往年今日）。2026-10-24 起
   *  持久化偏好（此前是会话态，重载插件后静默掉回「随机」）。 */
  reviewMode: ReviewMode
  /** 回顾展示记录（路径 → 上次展示时间 ISO）：被「很久没看」用来排序、「一周 / 一月未看」用来过滤 */
  reviewSeen: Record<string, string>
  /** 内部侧栏宽度（px，持久化偏好）：拖拽手柄 / 双击重置 / 左右方向键调整 */
  sidebarWidth: number
  /** 内部侧栏停靠侧（面板内）：'left' 默认 | 'right'（持久化偏好） */
  sidebarSide: 'left' | 'right'
  /** 侧栏功能显隐（持久化偏好）：统计+洞察绑定、置顶+标签树绑定，「全部笔记」常驻 */
  sections: SidebarSections
  /** 统计页区块显隐（v0.5.3） */
  statsSections: StatsSections
  /** 随机回顾每批条数（持久化偏好，1–50） */
  reviewCount: number
  /** 活跃度热力图窗口终点月（`YYYY-MM`）；null = 跟随本月。会话态，不落盘 */
  heatmapMonth: string | null
  /** 统计页时间范围（持久化偏好）：页面顶部切换，关面板后保持 */
  statsRange: StatsRange
  /** 自定义范围起点（YYYY-MM-DD，v0.5.4）；statsRange==='custom' 时生效 */
  statsCustomFrom: string | null
  /** 自定义范围止点（YYYY-MM-DD，双闭）；statsRange==='custom' 时生效 */
  statsCustomTo: string | null
  /** 自定义日期编辑条是否展开（会话内 transient，不入 data.json）：顶栏「自定义」按钮翻开，
   *  应用 / 切到其它范围时收起。statsRange==='custom' 时编辑条常驻。 */
  statsRangeEditing: boolean
  /**
   * 多选模式（会话内 transient，**不入 data.json**）：顶栏「多选」进入，整张卡片
   * 都是勾选热区，底部浮起批量条。默认 false。
   *
   * 卡片按**布尔量**选（`useUi((s) => s.selected.has(entry.path))`），所以进 / 出
   * 多选只带重渲「进多选前渲染操作行、进之后渲染勾选圈」的那些卡——同值选择器
   * zustand 直接 bail out。这里曾经是 App 的 useState + 卡片作用域 Context
   * （CardScope），Context 的 value 每次勾选都换新引用，几百张卡全重跑 render，
   * v0.9.10 迁进 store 修掉（见 store/selection.ts）。
   */
  selectMode: boolean
  /**
   * 选中路径集合（会话内 transient，**不入 data.json**）：存 vault 路径，
   * 与 entries 的对账（剔死路径）由 App 负责。
   */
  selected: ReadonlySet<string>
  /**
   * 批量标签弹层（卡片操作行与底部批量条共用一份）：null = 关闭；否则 = 作用在
   * 这批路径上、用哪种模式（批量条 add / remove；单卡 toggle = 勾选式增删）。
   * 会话内 transient，不入 data.json。
   *
   * `at`（2026-10-14 起）= 唤起它的那颗卡片操作按钮相对 `.momo-app` 的落点，
   * **只有单卡那一路给**：弹层据此改走 free 变体、portal 到 `.momo-app` 根，
   * 开在卡片自己的按钮旁边（与单卡地点弹层同一路数）。不给（批量条那一路）=
   * 旧的 below 锚点变体，挂在 `.momo-batchtag-wrap` 下方。
   * 为什么单卡必须带落点：below 锚点在**顶栏**，而按钮在卡片上——两者隔着半屏，
   * 点下面的卡、弹层却开在面板顶端（窄面板更像一张贴底整宽面板）；用户报
   * 「dialog 出现的位置，偶尔距离卡片很远」。
   */
  tagPicker: { paths: string[]; mode: TagPickerMode; at?: { x: number; y: number } } | null
  /** 配色方案（持久化偏好）：内置方案的 id；默认 mist-blue（雾蓝，2026-10-11 起，排第一即是默认） */
  colorScheme: ColorScheme
  /** 自定义 CSS 片段（持久化偏好）：设置页不再提供编辑，盘上残留仍注入；空串 = 不用 */
  customCss: string
  /** 面板字体（持久化偏好，v0.9.16）：'' = 默认 | 'bundled:<id>' | 系统字体名 */
  uiFont: string
  /** 卡片字体（持久化偏好，v0.9.16）：'' = 跟随面板字体；取值空间同 uiFont */
  cardFont: string
  /** 短首行是否升为标题（持久化偏好）：卡片与回顾页一起生效 */
  titleFromFirstLine: boolean
  /** 「短首行作为标题」的字数上限（持久化偏好，v0.9.12 起可配）：首行超过它就不升标题 */
  titleMaxChars: number
  /** 只读浏览（持久化偏好）：卡片无 hover、点击正文不打开 Obsidian，操作里提供「在 Obsidian 中打开」 */
  readOnly: boolean
  /** 左上角品牌图标（持久化偏好）：icons.tsx 白名单，默认 leaf */
  brandIcon: BrandIcon
  /** 左上角品牌名称（持久化偏好）：默认「Momo」 */
  brandName: string
  /** 全部笔记卡片标签位置（持久化偏好）：'meta' = 元信息行右侧（默认）| 'bottom' = 卡片底部 */
  tagPosition: TagPosition
  /** 正文字号（px，持久化偏好，v0.9.12 起滑杆）：App.tsx 挂 --momo-ui-fs-body 内联 var */
  cardFontSize: number
  /** 「短首行作为标题」的标题字号（px，持久化偏好，v0.9.12 新增）：挂 --momo-ui-fs-title 内联 var */
  cardTitleSize: number
  /** 卡片圆角（px，持久化偏好，v0.9.12 起滑杆）：App.tsx 挂 --momo-ui-r-card 内联 var */
  cardRadius: number
  /** 卡片间距档位（持久化偏好，v0.9.1）：sm / md / lg，仍是三档（根节点挂 momo-ui-gap-* class） */
  cardGap: UiScale
  /** 卡片元信息行日期粒度（持久化偏好，v0.9.1）：auto = 默认行为 | day | full */
  cardStamp: CardStamp
  /** 卡片元信息行是否显示字数（持久化偏好，v0.9.1，默认 true） */
  showCharCount: boolean
  /**
   * 卡片元信息行右上角那排操作按钮的显隐（持久化偏好，v0.9.22，默认 true = 升级前
   * 写死的行为）。只决定按钮出不出现：加标签 / 删除在多选批量条里仍有入口，复制
   * 与分享没有第二个入口；只读态的「在 Obsidian 中打开」不受这里管（见 entry.ts 同段）。
   */
  showCardCopy: boolean
  showCardTag: boolean
  showCardDelete: boolean
  showCardShare: boolean
  /** 卡片标记颜色按钮的显隐（持久化偏好，2026-12-07，默认 true） */
  showCardColor: boolean
  /** 分享图片内容开关（持久化偏好，上次选择）：只影响本机导出，不改卡片本体 */
  shareContent: CardShareContent
  /** 切密度意图期的正文预热比例（持久化偏好，v0.9.14 起可配，默认 'half'） */
  warmRatio: WarmRatio
  /** 界面语言（持久化偏好）：App 根节点以它为 key，语言切换即整树重挂、copy 全部重读 */
  lang: LangPref
  /**
   * 左上角自定义图标（持久化偏好）：上传图片的 vault 相对路径；空串 = 用 brandIcon
   * 那枚预设形状。非空时它盖过预设（侧栏品牌标显示这张图）。
   */
  brandIconImage: string
  /**
   * 上传的左上角图标清单（持久化偏好，v0.9.12 多图，上限 BRAND_ICONS_MAX）：
   * 顺序即上传顺序；brandIconImage 指向清单里当前生效那一张。点预设形状只把
   * 生效位切回形状，**不清清单**——想换回哪张点哪张格子。
   */
  brandIconImages: string[]
  /**
   * 语义图标覆写表（v0.9.36，持久化）：语义名 → Lucide 库 id，**稀疏**——
   * 表里没有的键 = 用 Momo 原形（PATHS）。Icon 组件按它取形
   * （momo/icons/icons.ts 的 iconPaths：脏值兜底回落原形），设置页「图标」卡改它
   * （P3）。属于视图偏好（ADR-003）：只改形状，不写进任何 Momo 文件。
   */
  icons: IconOverrides
  /** 随机回顾批次（抽批快照；「刷新」重抽） */
  reviewBatch: MomoEntry[]
  /**
   * 回顾游标（v0.5 起回顾页改成**单张聚焦**）：指向 reviewBatch 里的当前一张。
   * 等于 reviewBatch.length 即「本轮已看完」，页面切到收尾态。
   * 不入 data.json —— 它是一轮会话内的位置，重开面板从第一张开始更合理。
   */
  reviewIndex: number
  /**
   * 当前批次的盖章时间戳（抽批那一刻的 ISO，整批共用）。翻页盖章写的就是它：
   * 同一张来回翻只会落一次盘（幂等），整批的 reviewSeen 也因此共享同一时刻——
   * 与窗口 / 排序的日粒度口径一致。'' = 当前没有批次（空批 / 未抽过）。
   * 会话态，不入 data.json。
   */
  reviewEpoch: string
  /** 附件统计（全库口径） */
  attachmentStats: { total: number; totalBytes: number; entriesWithImages: number; monthlyTrend: { month: string; count: number; bytes: number }[] }

  init(this: void, caps: MomoCaps): void
  refresh(this: void): Promise<void>
  setPrefs(this: void, prefs: PrefsPatch): void
  /** 设置排序模式（顶栏「排序依据」分段与方向按钮共用；写偏好，关面板后不丢） */
  setSortMode(this: void, mode: SortMode): void
  /** 设置侧栏标签区排序键（排序浮层用；写偏好，关面板后不丢） */
  setTagSort(this: void, key: TagSortKey): void
  /**
   * 设置多选标签的组合方式（过滤框右侧浮层用；写偏好，关面板后不丢）。
   * `union` = 并集（任一已选标签命中即显示）、`intersection` = 交集（全部命中才显示）。
   */
  setTagMatchMode(this: void, mode: TagMatchMode): void
  /** 保存当前筛选为命名方案，并标记为当前方案；空名或已达上限时 no-op。 */
  saveSavedFilter(this: void, name: string): void
  /** 重命名方案；保留 id、顺序与条件快照。 */
  renameSavedFilter(this: void, id: string, name: string): void
  /** 删除方案；若删的是当前方案，只清高亮，不清当前筛选。 */
  deleteSavedFilter(this: void, id: string): void
  /** 原子应用方案：替换全部筛选与排序，回列表并关闭下钻闸。 */
  applySavedFilter(this: void, id: string): void
  /** 改一组 / 几组标签区筛选（筛选浮层的 chip 用；会话内，不落盘） */
  setTagFilter(this: void, patch: Partial<TagFilterState>): void
  /** 清空两组标签区筛选（筛选浮层「清除全部」与空态按钮用；一次 set 改完） */
  clearTagFilter(this: void): void
  /** 切换视图模式并刷新派生（回顾模式顺带重抽一批） */
  setMode(this: void, mode: MainMode): void
  /** 进 / 出多选（进出都清空选中集，见 store/selection.ts） */
  setSelectMode(this: void, on: boolean): void
  /** 勾选 / 取消勾选某一条 */
  toggleSelected(this: void, path: string): void
  /** 整组替换选中集（「与 entries 对账、剔死路径」用） */
  setSelected(this: void, paths: readonly string[]): void
  /** 清空选中集 */
  clearSelected(this: void): void
  /** 全选：入参 = 当前可见列表的路径（列表 = 筛选结果，回顾 = 当前批次） */
  selectAll(this: void, paths: readonly string[]): void
  /** 反选：入参 = 当前可见列表的路径；结果 = 可见列表里当前未选中的那些 */
  invertSelection(this: void, paths: readonly string[]): void
  /**
   * 卡片操作行「加标签」（单条）：打开批量标签弹层。
   * `at` = 那颗按钮相对 `.momo-app` 的落点（调用方在按钮的 click 里量好）——
   * 给了弹层就开在按钮旁边（free 变体），不给就是 below 锚点（批量条那一路）。
   */
  openTagPicker(this: void, paths: string[], mode: TagPickerMode, at?: { x: number; y: number }): void
  /** 批量条「加标签 / 去标签」：同模式再点一次 = 收起，换模式按当前选中集重绑 */
  toggleTagPicker(this: void, mode: TagPickerMode): void
  /** 关闭批量标签弹层 */
  closeTagPicker(this: void): void
  setSearch(this: void, search: string): void
  /** 热力图选日（多选，并集）：点一下加入筛选集，再点一下移除；加入时退出「无标签」 */
  toggleFilterDate(this: void, day: string): void
  /** 清空日期筛选（筛选条「清除」/ 空态按钮用） */
  clearFilterDates(this: void): void
  /** N06：一次清掉全部筛选（搜索 + 日期 + 无标签 + 标签 + v0.7.0 五个下钻维度） */
  clearFilters(this: void): void
  /** 统计页下钻：单标签筛选（含子树）并跳回列表，清掉日期与搜索 */
  filterByTag(this: void, key: string): void
  /** 统计页下钻：只看无标签 Momo 并跳回列表，清掉标签 / 日期 / 搜索 */
  filterUntagged(this: void): void
  /**
   * v0.7.0 统计页下钻：一次打上一组日期（本周 / 本月 / 最近 30 天 / 最高产的一天）
   * 并跳回列表。与 `toggleFilterDate` 的区别：这里是**整组替换**（点一个统计数字
   * 就该看到那一组），不是逐日加减。
   */
  filterByDates(this: void, days: string[]): void
  /** 下钻：按小时（并集）跳回列表 */
  filterByHours(this: void, hours: number[]): void
  /** 下钻：按星期（0=周一…6=周日，并集）跳回列表 */
  filterByWeekdays(this: void, days: number[]): void
  /** 下钻：按正文字符数闭区间跳回列表 */
  filterByLength(this: void, min: number, max: number): void
  /** 下钻：按标签个数闭区间跳回列表 */
  filterByTagCount(this: void, min: number, max: number): void
  /**
   * 下钻：按回顾记录跳回列表。v0.9.37 起收四档（`ReviewedFilter`）：
   * 「已回顾 / 未回顾」两格走有无两档，「近 7 天 / 近 30 天回顾」两格走时间窗两档。
   */
  filterByReviewed(this: void, which: ReviewedFilter): void
  /** 清掉某一维下钻筛选（筛选条胶囊的 ✕ 用）：不跳模式、不动其它维度 */
  clearDrill(this: void, dim: 'hours' | 'weekdays' | 'length' | 'tagCount' | 'reviewed'): void
  /** 退出 / 进入「无标签」模式（顶栏 chip 的 ✕ 用 false） */
  setUntaggedOnly(this: void, value: boolean): void
  /** 统计页时间范围（写偏好，关面板后不丢） */
  setStatsRange(this: void, range: StatsRange): void
  /** 自定义范围（v0.5.4）：写两端 + 切到 custom + 收起编辑条，一次落盘 */
  setStatsCustom(this: void, from: string, to: string): void
  /** 展开 / 收起自定义日期编辑条（transient） */
  setStatsRangeEditing(this: void, editing: boolean): void
  /** 切换活跃度热力图终点月（`YYYY-MM`）；null = 回到本月。会话态，不落盘 */
  setHeatmapMonth(this: void, month: string | null): void
  toggleTag(this: void, key: string): void
  /** 切换回顾模式并立即重抽一批 */
  setReviewMode(this: void, mode: ReviewMode): void
  /** 置顶**标签**到末尾（标签右键菜单「置顶」）；index 省略即追加 */
  pin(this: void, key: string, index?: number): void
  /** 取消置顶**标签**（标签右键菜单「取消置顶」） */
  unpin(this: void, key: string): void
  /**
   * 置顶 / 取消置顶一条**Momo**（v0.8.3，卡片上的图钉按钮）：已置顶则取消，
   * 否则追加到「置顶」组末尾。与标签那套 `pin` / `unpin` 是两件事，字段也不共用。
   */
  toggleNotePin(this: void, path: string): void
  newReviewBatch(this: void): void
  /** 回顾 · 下一个（看完并前进；已展示时间在抽批时登记） */
  reviewNext(this: void): void
  /** 回顾 · 上一个 */
  reviewPrev(this: void): void
  /** 组合筛选（标签之间为并集，与搜索/日期取交集）后的全部匹配 */
  matched(this: void): MomoEntry[]
  // matchedTrash 已随 Q13 摘除（生产侧零调用）：回收站的真实消费路径是
  // Trash.tsx 自订的 matchEntries(pickMatchedInputs(s), trash.map(t => t.entry))。
}
