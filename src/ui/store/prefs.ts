import { truncateChars } from '../../momo/core'
import {
  SAVED_FILTERS_MAX,
  SAVED_FILTER_NAME_MAX,
  SAVED_FILTER_SEARCH_MAX,
  type SavedFilter,
  type SavedFilterSnapshot,
} from '../../momo/types'
import type { StoreActions } from './slice'
import type { PrefsPatch, UiState } from './types'

// 偏好写入与两套「置顶」。这里所有改动都走 `commitPrefs` 一条路：乐观更新 + 落盘
// （caps.savePrefs）。N08：落盘失败时 caps 层已弹 Notice，本层 catch 只为不让它
// 变成 unhandled rejection——回滚会和界面状态打架。

let savedFilterSeq = 0

function cloneSnapshot(filter: SavedFilterSnapshot): SavedFilterSnapshot {
  return {
    search: filter.search,
    filterDates: [...filter.filterDates],
    filterTags: [...filter.filterTags],
    untaggedOnly: filter.untaggedOnly,
    filterHours: [...filter.filterHours],
    filterWeekdays: [...filter.filterWeekdays],
    filterLength: filter.filterLength ? { ...filter.filterLength } : null,
    filterTagCount: filter.filterTagCount ? { ...filter.filterTagCount } : null,
    filterReviewed: filter.filterReviewed,
    sortMode: filter.sortMode,
    tagMatchMode: filter.tagMatchMode,
  }
}

/** 偏好类的动作（含 init：caps 注入 + 首轮刷新）、命名筛选方案与两个置顶表 */
export type PrefsSlice = Pick<
  UiState,
  | 'init'
  | 'setPrefs'
  | 'setSortMode'
  | 'setTagSort'
  | 'setTagMatchMode'
  | 'saveSavedFilter'
  | 'renameSavedFilter'
  | 'deleteSavedFilter'
  | 'applySavedFilter'
  | 'setStatsRange'
  | 'setStatsCustom'
  | 'setStatsRangeEditing'
  | 'setHeatmapMonth'
  | 'pin'
  | 'unpin'
  | 'toggleNotePin'
>

export function createPrefsSlice({ set, get }: StoreActions): PrefsSlice {
  /**
   * 偏好与少量会话态在同一次交互里提交：只做一次 `set` 与一次 `caps.savePrefs`。
   * 应用筛选方案因此不会让列表先按旧筛选重排、再跳到新筛选。
   */
  const commitPrefs = (prefs: PrefsPatch, transient: Partial<UiState> = {}): void => {
    const next = {
      density: get().density,
      densityViews: get().densityViews,
      sidebar: get().sidebar,
      pinned: get().pinned,
      pinnedNotes: get().pinnedNotes,
      reviewSeen: get().reviewSeen,
      reviewMode: get().reviewMode,
      sortMode: get().sortMode,
      tagSort: get().tagSort,
      tagMatchMode: get().tagMatchMode,
      savedFilters: get().savedFilters,
      sidebarWidth: get().sidebarWidth,
      sidebarSide: get().sidebarSide,
      sections: get().sections,
      statsSections: get().statsSections,
      reviewCount: get().reviewCount,
      statsRange: get().statsRange,
      statsCustomFrom: get().statsCustomFrom,
      statsCustomTo: get().statsCustomTo,
      colorScheme: get().colorScheme,
      customCss: get().customCss,
      uiFont: get().uiFont,
      cardFont: get().cardFont,
      titleFromFirstLine: get().titleFromFirstLine,
      titleMaxChars: get().titleMaxChars,
      readOnly: get().readOnly,
      brandIcon: get().brandIcon,
      brandName: get().brandName,
      tagPosition: get().tagPosition,
      cardFontSize: get().cardFontSize,
      cardTitleSize: get().cardTitleSize,
      cardRadius: get().cardRadius,
      cardGap: get().cardGap,
      cardStamp: get().cardStamp,
      showCharCount: get().showCharCount,
      showCardCopy: get().showCardCopy,
      showCardTag: get().showCardTag,
      showCardDelete: get().showCardDelete,
      showCardShare: get().showCardShare,
      showCardColor: get().showCardColor,
      shareContent: get().shareContent,
      warmRatio: get().warmRatio,
      lang: get().lang,
      brandIconImage: get().brandIconImage,
      brandIconImages: get().brandIconImages,
      icons: get().icons,
      ...prefs,
    }
    const merged: Partial<UiState> = { ...next, activeSavedFilterId: get().activeSavedFilterId, ...transient }
    // 外部替换方案清单时，若当前方案已被删掉，高亮不能留成悬空 id。
    if (prefs.savedFilters && !prefs.savedFilters.some((f) => f.id === merged.activeSavedFilterId)) {
      merged.activeSavedFilterId = null
    }
    set(merged)
    // N08：caps.savePrefs 现在返回 Promise<void>。失败时 caps 层已弹 Notice，
    // 这里 catch 只为不让它变成 unhandled rejection（偏好已按乐观更新显示，
    // store 层回滚会与界面状态打架）。
    void get().caps?.savePrefs({
      density: next.density,
      densityViews: next.densityViews,
      sidebar: next.sidebar,
      pinned: next.pinned,
      pinnedNotes: next.pinnedNotes,
      reviewSeen: next.reviewSeen,
      reviewMode: next.reviewMode,
      sortMode: next.sortMode,
      tagSort: next.tagSort,
      tagMatchMode: next.tagMatchMode,
      savedFilters: next.savedFilters,
      sidebarWidth: next.sidebarWidth,
      sidebarSide: next.sidebarSide,
      sections: next.sections,
      statsSections: next.statsSections,
      reviewCount: next.reviewCount,
      statsRange: next.statsRange,
      statsCustomFrom: next.statsCustomFrom,
      statsCustomTo: next.statsCustomTo,
      colorScheme: next.colorScheme,
      customCss: next.customCss,
      uiFont: next.uiFont,
      cardFont: next.cardFont,
      titleFromFirstLine: next.titleFromFirstLine,
      titleMaxChars: next.titleMaxChars,
      readOnly: next.readOnly,
      brandIcon: next.brandIcon,
      brandName: next.brandName,
      tagPosition: next.tagPosition,
      cardFontSize: next.cardFontSize,
      cardTitleSize: next.cardTitleSize,
      cardRadius: next.cardRadius,
      cardGap: next.cardGap,
      cardStamp: next.cardStamp,
      showCharCount: next.showCharCount,
      showCardCopy: next.showCardCopy,
      showCardTag: next.showCardTag,
      showCardDelete: next.showCardDelete,
      showCardShare: next.showCardShare,
      showCardColor: next.showCardColor,
      shareContent: next.shareContent,
      warmRatio: next.warmRatio,
      lang: next.lang,
      brandIconImage: next.brandIconImage,
      brandIconImages: next.brandIconImages,
      icons: next.icons,
    })?.catch(() => {})
  }

  return {
    init(caps) {
      set({ caps })
      void get().refresh()
    },

    setPrefs(prefs) {
      commitPrefs(prefs)
    },

    setSortMode(mode) {
      commitPrefs({ sortMode: mode }, { activeSavedFilterId: null })
    },

    /**
     * 侧栏标签区排序（v0.9.18）：与笔记列表的 setSortMode 一样走 commitPrefs ——
     * 排序是**视图偏好**（ADR-003），落盘、关面板不丢；两组筛选才是会话内 transient。
     */
    setTagSort(key) {
      commitPrefs({ tagSort: key })
    },

    /**
     * 多选标签的组合方式（2026-10-12）：与 setTagSort 同路——它也是**视图偏好**
     * （ADR-003，落盘）。切的是「怎么读已选中的标签」的口径，
     * 不是「此刻筛哪几个」的临时意图（那是会话态，见 filters.ts 的 tagFilter）。
     */
    setTagMatchMode(mode) {
      commitPrefs({ tagMatchMode: mode }, { activeSavedFilterId: null })
    },

    saveSavedFilter(name) {
      const clean = truncateChars(name.trim(), SAVED_FILTER_NAME_MAX)
      const current = get()
      if (!clean || current.savedFilters.length >= SAVED_FILTERS_MAX) return
      const filter: SavedFilterSnapshot = {
        search: truncateChars(current.search, SAVED_FILTER_SEARCH_MAX),
        filterDates: [...current.filterDates],
        filterTags: [...current.filterTags],
        untaggedOnly: current.untaggedOnly,
        filterHours: [...current.filterHours],
        filterWeekdays: [...current.filterWeekdays],
        filterLength: current.filterLength ? { ...current.filterLength } : null,
        filterTagCount: current.filterTagCount ? { ...current.filterTagCount } : null,
        filterReviewed: current.filterReviewed,
        sortMode: current.sortMode,
        tagMatchMode: current.tagMatchMode,
      }
      const entry: SavedFilter = {
        id: `sf-${Date.now().toString(36)}-${(++savedFilterSeq).toString(36)}`,
        name: clean,
        filter,
      }
      commitPrefs(
        { savedFilters: [...current.savedFilters, entry] },
        { activeSavedFilterId: entry.id },
      )
    },

    renameSavedFilter(id, name) {
      const clean = truncateChars(name.trim(), SAVED_FILTER_NAME_MAX)
      if (!clean) return
      const current = get().savedFilters
      const next = current.map((entry) => (entry.id === id ? { ...entry, name: clean } : entry))
      if (next.every((entry, i) => entry === current[i])) return
      commitPrefs({ savedFilters: next })
    },

    deleteSavedFilter(id) {
      const current = get()
      const next = current.savedFilters.filter((entry) => entry.id !== id)
      if (next.length === current.savedFilters.length) return
      commitPrefs(
        { savedFilters: next },
        { activeSavedFilterId: current.activeSavedFilterId === id ? null : current.activeSavedFilterId },
      )
    },

    applySavedFilter(id) {
      const entry = get().savedFilters.find((item) => item.id === id)
      if (!entry) return
      const filter = cloneSnapshot(entry.filter)
      commitPrefs(
        { sortMode: filter.sortMode, tagMatchMode: filter.tagMatchMode },
        {
          search: filter.search,
          filterDates: filter.filterDates,
          filterTags: filter.filterTags,
          untaggedOnly: filter.untaggedOnly,
          filterHours: filter.filterHours,
          filterWeekdays: filter.filterWeekdays,
          filterLength: filter.filterLength,
          filterTagCount: filter.filterTagCount,
          filterReviewed: filter.filterReviewed,
          mode: 'list',
          drillPastOnly: false,
          activeSavedFilterId: id,
          searchDraftEpoch: get().searchDraftEpoch + 1,
        },
      )
    },

    setStatsRange(range) {
      commitPrefs({ statsRange: range }, { statsRangeEditing: false })
    },

    setStatsCustom(from, to) {
      commitPrefs(
        { statsRange: 'custom', statsCustomFrom: from, statsCustomTo: to },
        { statsRangeEditing: false },
      )
    },

    setStatsRangeEditing(editing) {
      set({ statsRangeEditing: editing })
    },

    // 热力图月份是浏览位置，不是偏好：关面板 / 重启后回到本月，避免某次偶然的
    // 历史浏览把下次打开时的「当前月份」偷换成旧月份。选本月始终写 null，跨月继续跟随。
    setHeatmapMonth(month) {
      set({ heatmapMonth: month })
    },

    unpin(key) {
      commitPrefs({ pinned: get().pinned.filter((k) => k !== key) })
    },

    pin(key, index) {
      const rest = get().pinned.filter((k) => k !== key)
      const at =
        index === undefined || Number.isNaN(index) ? rest.length : Math.max(0, Math.min(index, rest.length))
      commitPrefs({ pinned: [...rest.slice(0, at), key, ...rest.slice(at)] })
    },

    /**
     * 置顶 / 取消置顶一条 Momo（v0.8.3，卡片上的图钉按钮）。
     * 置顶一律**追加到末尾**——与标签置顶同一口径（先置顶的排在「置顶」组前面）。
     * 不提供组内重排：想调序就「取消再置顶」，与标签那边「取消拖拽、只留右键置顶」
     * 的用户裁决（2026-09-19）保持一致，不为一个次要功能引入拖拽这类重交互。
     */
    toggleNotePin(path) {
      const cur = get().pinnedNotes
      commitPrefs({ pinnedNotes: cur.includes(path) ? cur.filter((p) => p !== path) : [...cur, path] })
    },
  }
}
