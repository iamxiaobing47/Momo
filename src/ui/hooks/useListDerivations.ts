// App 的**筛选订阅**与**列表派生**（R5 骨架拆分，原 App.tsx 的 filters 组 +
// entriesSorted → pinned/rest → list → dateGroups 链 + hover 预热）。
//
// BUG-67 起：筛选读取面由 `useMatchedInputs()` 整份订阅 + `matchEntries` 纯函数消费，
// 依赖数组就是这份输入对象本身——不再手抄一份字段清单去对齐 matched() 的读取面
// （v0.7.6 / BUG-48/49 都是漏抄发作；漏字段现在编译不过）。
//
// BUG-251 起：这条链在 `matchEntries` 之上加了「粘住」（store/sticky.ts）——条件不变
// 时，上一轮还在视图里的条目即使被改成不再命中也不掉出去（摘掉筛选的那个标签后
// 卡片当场消失，等于每改一次卡就丢一张）。判据在 sticky.ts 的文件头，这里只负责
// 把上一帧的快照一路带下去。
import { useCallback, useMemo, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { pinnedNotesSetOf, useUi } from '../store'
import type { Density, MomoEntry, SortMode, WarmRatio } from '../../momo/types'
import { warmRatioValue } from '../../momo/types'
import { groupByDate } from '../../momo/dates'
import { sortEntries } from '../../momo/core'
import { matchEntriesHolding, type FilterHold } from '../store/sticky'
import { useMatchedInputs } from './useMatchedInputs'
import { useTodayKey } from './useTodayKey'
import { bodyOf } from '../card'
import { warmBodies } from '../card/warmQueue'
import type { MainMode, ReviewedFilter } from '../store'

/** 九个筛选状态 + 搜索草稿重置代号：既进派生链依赖，也被统计页下钻的胶囊读取 */
export interface AppFilters {
  search: string
  filterDates: string[]
  filterTags: string[]
  untaggedOnly: boolean
  // v0.7.0 统计页下钻维度
  filterHours: number[]
  filterWeekdays: number[]
  filterLength: { min: number; max: number } | null
  filterTagCount: { min: number; max: number } | null
  filterReviewed: ReviewedFilter | null
  /** 应用方案时递增，用于强制撤销同值搜索草稿 */
  searchDraftEpoch: number
}

export function useAppFilters(): AppFilters {
  return useUi(
    useShallow((s) => ({
      search: s.search,
      filterDates: s.filterDates,
      filterTags: s.filterTags,
      untaggedOnly: s.untaggedOnly,
      filterHours: s.filterHours,
      filterWeekdays: s.filterWeekdays,
      filterLength: s.filterLength,
      filterTagCount: s.filterTagCount,
      filterReviewed: s.filterReviewed,
      searchDraftEpoch: s.searchDraftEpoch,
    })),
  )
}

export interface ListDerivationsInput {
  sortMode: SortMode
  entries: readonly MomoEntry[]
  pinnedNotes: readonly string[]
  mode: MainMode
  density: Density
  warmRatio: WarmRatio
}

export interface ListDerivations {
  entriesSorted: MomoEntry[]
  pinnedList: MomoEntry[]
  restList: MomoEntry[]
  list: MomoEntry[]
  dateGroups: ReturnType<typeof groupByDate>
  warmVisibleBodies: () => void
}

export function useListDerivations(input: ListDerivationsInput): ListDerivations {
  const { sortMode, entries, pinnedNotes, mode, density, warmRatio } = input
  // 界面语言（2026-10-06）：`groupByDate` 的组头文字按当前语言烘字符串，所以 memo 住
  // 日期分组的地方得把它列进依赖。**一个 useUi 调用拿齐**：AGENTS.md §5 的 15 个
  // 调用点预算顶格（App 12 + hooks 2 + 本文件 1），新起一个订阅就会红。
  const { lang } = useUi(
    useShallow((s) => ({
      lang: s.lang,
    })),
  )
  // BUG-67：筛选输入整份订阅（useMatchedInputs），整份进下面的 useMemo 依赖。
  // 不再手抄 12 个筛选字段——读取面住在 matched.ts 的 MatchedInputs 里，
  // pickMatchedInputs 漏字段编译不过；BUG-48/49 那类漏依赖从此不可表达。
  const matchedInputs = useMatchedInputs()

  // BUG-131c：把「今天」接进派生链依赖。`matchEntries` 里的 recentWindows 在函数层
  // 会按本地日键重算，但调用方是 useMemo——整夜开着的面板跨零点时三个依赖都没变，
  // memo 命中旧结果，「近 7 天回顾」名单停在昨天。接 `useTodayKey` 让零点成为一次
  // 真实的依赖变化（与统计页 BUG-111c 同一个钟）。
  const todayKey = useTodayKey()

  // BUG-251：上一轮筛完还在视图里的路径（「粘住」的载体）。住 ref 而不进 store：
  // 它只是派生链的上一帧，别的消费者不该看见它，也不该因它重渲。在 useMemo 体内
  // 写 ref 是刻意为之——同一份 (inputs, entries, todayKey, sortMode) 重算结果相同，
  // 写入幂等；快照的读、写都在同一次重算里，不会出现「读了半份」。
  const holdRef = useRef<FilterHold | null>(null)

  // 排序（键 × 方向）与比较器在 momo/core/sort.ts：定宽 ISO 串走 compareTimeKey，
  // 别用 localeCompare——后者每次比较都要起 Intl 排序器，@10k 每次筛选白付几毫秒
  const entriesSorted = useMemo(() => {
    // todayKey 是**真依赖**：它既让 `matchEntries` 的 recent7/30 窗口跨零点重算
    // （BUG-131c），也让上一轮粘住的快照在同一刻作废（BUG-251）。
    const next = matchEntriesHolding(matchedInputs, entries, todayKey, holdRef.current)
    holdRef.current = next.hold
    return sortEntries(next.entries, sortMode)
  }, [matchedInputs, sortMode, entries, todayKey])

  /**
   * 置顶分组（v0.8.3）：把当前筛选命中里被置顶的条目抽出来，**按置顶先后**排列
   * （`pinnedNotes` 的数组顺序 = 先置顶的排在前面），与标签置顶同一口径。
   *
   * 只在命中集里找：换筛选之后置顶组只显示这一轮命中的那几条，不会把无关的置顶项
   * 一直顶在最上面（点了 `#读书` 却看见别的标签的置顶内容，那才叫怪）。
   */
  const { pinnedList, restList } = useMemo(() => {
    const byPath = new Map(entriesSorted.map((e) => [e.path, e]))
    const pinned: MomoEntry[] = []
    for (const path of pinnedNotes) {
      const entry = byPath.get(path)
      if (entry) pinned.push(entry)
    }
    // N14：与卡片同一套派生——按 pinnedNotes 数组引用缓存，置顶表不变时复用同一个 Set。
    const pinnedSet = pinnedNotesSetOf(pinnedNotes)
    return { pinnedList: pinned, restList: entriesSorted.filter((e) => !pinnedSet.has(e.path)) }
  }, [entriesSorted, pinnedNotes])

  /**
   * 展示顺序 = 置顶优先。网格 / 焦点这两种平铺密度没有分组可依附，就靠这个
   * 顺序把置顶项排到最前；置顶项内部按置顶先后，其余保持原排序。全选等下游
   * 也读 `list`，所以它们看到的就是屏幕上这个顺序。
   */
  const list = useMemo(
    () => (pinnedList.length > 0 ? [...pinnedList, ...restList] : entriesSorted),
    [pinnedList, restList, entriesSorted],
  )

  // 列表密度下按日期分组（自然日）。
  // 只在需要时算（工单 WO-3）。分组**只对非置顶项**（restList）做：置顶项由上面
  // 那个「置顶」组渲染，若仍留在日期组里同一条会出现两遍。
  const needsDateGroups = mode === 'list' && density === 'list'
  // BUG-131a：组头文字（`2026-10-07 · 周三`）是 `groupByDate` 按**当前语言**算出的字符串，
  // 烘进 memo 结果。语言切换只重挂 AppShell 的 `<div key={lang}>`，本 hook 在它之上、
  // restList 引用不变 → memo 不失效，组头停在旧语言。补 `lang` 依赖（BUG-49 是同一病灶
  // 上一次发作）。
  const dateGroups = useMemo(() => {
    // lang 只作「组头文案换语言要重算」的信号（`groupByDate` 按当前语言烘字符串），
    // body 里不直接读它 → 显式读一次，规则才认它是真依赖（BUG-221 口径）。
    void lang
    return needsDateGroups ? groupByDate(restList) : []
  }, [needsDateGroups, restList, lang])

  /**
   * 密度切换意图期预热：hover 视图分段时把可见列表前 `warmRatio` 比例的正文提前
   * 烘进 MarkdownBody 的渲染缓存（治「切密度后内容逐个蹦出来」，见该文件的
   * bodyCache 注释）。比例的口径与换算在 `momo/types/prefs.ts` 的 WarmRatio
   * （v0.9.14 起用户可配，默认一半 = v0.9.13 写死的行为）；off = 不预热。
   * 内容口径必须与卡片用的同一个（bodyOf），各算一遍一旦漂移就永远命不中。
   *
   * 调度交给 `warmBodies`：分片 + 批间让帧 + 代次作废（划过又划走 / 换了筛选就停）。
   * 这里只负责「算哪些条目、正文串是什么」，不碰并发与时序。
   */
  const warmVisibleBodies = useCallback(() => {
    if (warmRatio === 'off') return
    const s = useUi.getState()
    const count = Math.ceil(list.length * warmRatioValue(warmRatio))
    warmBodies(
      s.caps,
      list.slice(0, count).map((entry) => ({
        key: entry,
        content: bodyOf(entry.content, s.titleFromFirstLine, s.titleMaxChars),
      })),
    )
  }, [list, warmRatio])

  return { entriesSorted, pinnedList, restList, list, dateGroups, warmVisibleBodies }
}
