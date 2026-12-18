import type { Density, MomoEntry } from '../../momo/types'
import type { DateGroup } from '../../momo/dates'
import type { MainMode } from '../store'
import { Review } from '../review/Review'
import { StatsPage } from '../stats'
import { Trash } from '../trash/Trash'
import { LoadingEmpty, NoMatchEmpty, NoNotesEmpty } from './EmptyStates'
import { ReadErrorBanner } from './ReadErrorBanner'
import { DENSITY_VIEWS, type DensityContext } from '../registry/densityViews'

// 主区内容（v0.5 起主区只剩筛选条与卡片流）。
// 模式分支与空态在这里；**密度分流查表**：三种密度（列表 / 网格 / 焦点）
// 的 JSX 在 registry/densityViews.tsx——「同一份筛选结果的另一种看法」
// 就是加一条 manifest，本文件不长大。
//
// 多选态四个 prop（selectMode / selected / onToggleCheck / onTag）已于组件化 P5
// 从本文件撤下；v0.9.10 它们连 Context 也不再经过（CardScope 删除）——选择态在
// store 的 selection slice，消费者（Card / Review / FocusScroll）
// 自己按卡选布尔量订阅，CardFlow 与密度注册表都不是二传手。

export interface CardFlowProps {
  mode: MainMode
  density: Density
  loading: boolean
  entries: MomoEntry[]
  /** 当前可见列表（置顶优先的展示顺序，见 App 的 list 派生） */
  list: MomoEntry[]
  /** 置顶组（按置顶先后）与非置顶的其余（日期分组只对它做） */
  pinnedList: MomoEntry[]
  dateGroups: readonly DateGroup[]
  onClearFilters: () => void
}

export function CardFlow(props: CardFlowProps) {
  const { mode, density, loading, entries, list, pinnedList, dateGroups } = props
  if (mode === 'review')
    return (
      <>
        <ReadErrorBanner />
        <Review />
      </>
    )
  if (mode === 'stats') {
    // BUG-78b：统计页也要过 loading / 读盘失败门禁。旧实现 stats 分支排在
    // 门禁之前——读盘失败 / 首载未完时切到统计页，看到的是「你还没有任何
    // 记录」的误导空态；列表 / 回收站模式在同场景下是 ReadErrorBanner。
    // 常态（无失败）ReadErrorBanner 渲染 null，统计页 DOM 与改动前逐字一致。
    if (loading && entries.length === 0) {
      return (
        <>
          <ReadErrorBanner />
          <LoadingEmpty />
        </>
      )
    }
    return (
      <>
        <ReadErrorBanner />
        <StatsPage />
      </>
    )
  }
  if (mode === 'trash')
    return (
      <>
        <ReadErrorBanner />
        <Trash />
      </>
    )
  // 读盘失败提示（M3）：排在空态判断**之前**——首屏就没读出东西时，失败比
  // 「还在加载」更该被看见（两者可能同时成立，失败信息是更有用的那一条）。
  if (loading && entries.length === 0)
    return (
      <>
        <ReadErrorBanner />
        <LoadingEmpty />
      </>
    )
  if (entries.length === 0)
    return (
      <>
        <ReadErrorBanner />
        <NoNotesEmpty />
      </>
    )

  /**
   * 常规卡片流（按密度查表）：DENSITY_VIEWS 每个 id 一份视图，找不到就抛——
   * registry/densityViews.tsx 的 never 守卫保证 DENSITIES 每个成员都登记过，走到这里
   * 说明有人加了密度忘了注册；静默回退到某一档会把 bug 藏到用户眼里。
   */
  const plainBody = (forDensity: Density = density): React.JSX.Element => {
    const view = DENSITY_VIEWS.find((v) => v.id === forDensity)
    if (!view) throw new Error(`[momo] density view not registered: ${forDensity}`)
    const ctx: DensityContext = { list, pinnedList, dateGroups }
    return view.render(ctx)
  }

  if (list.length === 0)
    return (
      <>
        <ReadErrorBanner />
        <NoMatchEmpty onClearFilters={props.onClearFilters} />
      </>
    )
  return (
    <>
      <ReadErrorBanner />
      {plainBody()}
    </>
  )
}
