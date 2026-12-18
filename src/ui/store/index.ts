import { create } from 'zustand'
import { CARD_FONT_SIZE, CARD_RADIUS, CARD_TITLE_SIZE, DEFAULT_BRAND_NAME, DEFAULT_CARD_SHARE_CONTENT, DEFAULT_DENSITY_VIEWS, DEFAULT_REVIEW_MODE, DEFAULT_SECTIONS, DEFAULT_STATS_SECTIONS, DEFAULT_TAG_MATCH, DEFAULT_TAG_SORT, REVIEW_COUNT, SIDEBAR_WIDTH, TITLE_MAX } from '../../momo/types'
import { DEFAULT_TAG_FILTER } from '../../momo/tags'
import type { UiState } from './types'
import { createFilterSlice } from './filters'
import { createMatchedSlice } from './matched'
import { createPrefsSlice } from './prefs'
import { createRefreshSlice } from './refresh'
import { createReviewSlice } from './review'
import { createPremiumSlice } from './premium'
import { createSelectionSlice } from './selection'

// UI store（依赖锁定：ui/ 不直接 import obsidian，
// 渲染与文件能力由 views 层经 init() 注入的 caps 进入）。
//
// 拆 slices 之后本文件只剩两件事：
//   1. 初值 + 组合各 slice —— 每个 slice 用 `Pick<UiState, …>` 约束自己提供哪些动作，
//      少一个 / 签名对不上，下面这行直接编译不过；
//   2. 再导出公开面 —— `useUi` / `MomoCaps` / `dayOf` / `pinnedNotesSetOf`，
//      保持 `from './store'` / `from '../ui/store'` 的既有引用不变。
//
// 业务规则分散在各 slice 文件里，改什么去哪看：
//   筛选与下钻 → filters.ts · 偏好与置顶 → prefs.ts · 刷新管道 → refresh.ts
//   回顾会话 → review/review.ts · matched() → matched.ts · 多选会话态 → selection.ts
//   引用守卫与输入缓存 → caches.ts · 日期键缓存 → dates.ts

export const useUi = create<UiState>((set, get) => ({
  caps: null,
  entries: [],
  trash: [],
  loading: true,
  // 读盘失败的常驻提示（会话态）：默认没有失败 = 不显示（ReadErrorBanner 自订阅它）
  readError: null,
  mode: 'list',
  // 多选会话态（v0.9.10 从 App 的 useState + CardScope 迁进 store，见 selection.ts）：
  // 默认不进多选、无选中、无弹层。**会话态，不落盘**——data.json 一个字段都不加
  selectMode: false,
  selected: new Set<string>(),
  tagPicker: null,
  density: 'list',
  // 顶栏视图分段的显隐与顺序（v0.9.17）：默认全开、顺序照 DENSITIES 声明序。
  // 逐项拷贝常量表——直接放引用会让后面对这一项的改动污染那份共享默认值。
  densityViews: DEFAULT_DENSITY_VIEWS.map((v) => ({ ...v })),
  sidebar: true,
  sortMode: 'createdDesc',
  // 侧栏标签区排序（v0.9.18，落盘偏好）：默认「数量」= v0.9.18 之前写死的那个顺序
  tagSort: DEFAULT_TAG_SORT,
  // 多选标签组合方式（2026-10-12，落盘偏好）：默认并集 = 本字段存在之前的行为
  tagMatchMode: DEFAULT_TAG_MATCH,
  // 命名筛选方案是持久化用户数据；当前应用哪一份是会话态，重开面板不自动应用
  savedFilters: [],
  activeSavedFilterId: null,
  searchDraftEpoch: 0,
  // 侧栏标签区两组筛选（v0.9.18，会话态，不落盘）：默认两组全「全部」
  tagFilter: { ...DEFAULT_TAG_FILTER },
  search: '',
  filterDates: [],
  /** 标签筛选：存身份键，初始为空（ADR-004） */
  filterTags: [],
  untaggedOnly: false,
  // v0.7.0 统计页下钻维度（默认全空 = 不限）
  filterHours: [],
  filterWeekdays: [],
  filterLength: null,
  filterTagCount: null,
  filterReviewed: null,
  // 下钻会话的「今天及以前」闸（BUG-181a）：默认关，统计页下钻动作置位
  drillPastOnly: false,
  pinned: [],
  pinnedNotes: [],
  reviewMode: DEFAULT_REVIEW_MODE,
  reviewSeen: {},
  reviewBatch: [],
  reviewIndex: 0,
  // 当前批次的盖章时间戳（翻页幂等用，见 types.ts 的字段注释）
  reviewEpoch: '',
  sidebarWidth: SIDEBAR_WIDTH.default,
  sidebarSide: 'left',
  sections: { ...DEFAULT_SECTIONS },
  statsSections: { ...DEFAULT_STATS_SECTIONS },
  reviewCount: REVIEW_COUNT.default,
  // 活跃度浏览位置：null = 跟随本月；选了历史月后只固定本次会话的窗口终点。
  heatmapMonth: null,
  statsRange: 'all',
  statsCustomFrom: null,
  statsCustomTo: null,
  statsRangeEditing: false,
  colorScheme: 'mist-blue',
  customCss: '',
  uiFont: '',
  cardFont: '',
  // 短首行默认不作为标题（v0.9.46 起）：首行并入正文，要升格去设置里开
  titleFromFirstLine: false,
  titleMaxChars: TITLE_MAX.default,
  // 只读浏览默认开（v0.9.47 起）：点正文不打开 Obsidian，右上角多一枚「在 Obsidian 中打开」
  readOnly: true,
  brandIcon: 'leaf',
  brandName: DEFAULT_BRAND_NAME,
  tagPosition: 'meta',
  cardFontSize: CARD_FONT_SIZE.default,
  cardTitleSize: CARD_TITLE_SIZE.default,
  cardRadius: CARD_RADIUS.default,
  cardGap: 'md',
  cardStamp: 'auto',
  showCharCount: true,
  // 卡片右上角操作按钮显隐（v0.9.22）：默认全开 = 升级前写死的行为
  showCardCopy: true,
  showCardTag: true,
  showCardDelete: true,
  showCardShare: true,
  showCardColor: true,
  // 分享图片内容（2026-12-07）：默认只带文字，标签 / 日期关；逐项拷贝常量
  shareContent: { ...DEFAULT_CARD_SHARE_CONTENT },
  // 正文预热比例（v0.9.14 起可配）：默认一半 = v0.9.13 起写死的行为
  warmRatio: 'half',
  // 界面语言：默认 auto = 跟随 Obsidian（views.tsx 回灌 + 设置页切换时覆盖）
  lang: 'auto',
  brandIconImages: [],
  brandIconImage: '',
  // 语义图标覆写表（v0.9.36，落盘偏好）：空表 = 全 Momo 原形。Icon 组件按
  // 它取形（momo/icons/icons.ts 的 iconPaths），设置页「图标」卡改它
  icons: {},
  attachmentStats: { total: 0, totalBytes: 0, entriesWithImages: 0, monthlyTrend: [] },

  ...createRefreshSlice({ set, get }),
  ...createPrefsSlice({ set, get }),
  ...createFilterSlice({ set, get }),
  ...createReviewSlice({ set, get }),
  ...createMatchedSlice({ set, get }),
  ...createPremiumSlice({ set, get }),
  ...createSelectionSlice({ set, get }),
}))

// ---- 公开面 ----

export type { MomoCaps, MainMode, PrefsPatch, ReviewedFilter, UiState, CardShareRenderResult } from './types'
export { pinnedNotesSetOf } from './caches'
export { dayOf, dayOfCached } from './dates'
