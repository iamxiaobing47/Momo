// App 的**布局壳**（R5 骨架拆分）：侧栏 / 拖拽把手 / 主区（顶栏 + 细分隔线 +
// 筛选条 + 卡片流 + 底部批量条）的摆位。纯展示组件——不订阅 store，一切数据与
// 回调经 props 进来；侧栏、顶栏、筛选条、卡片流、批量条各自的渲染细节与订阅仍在
// `shell/` 各文件里（AGENTS.md §5：各文件自己订自己要的字段）。
//
// JSX 结构与原 App.tsx 逐字一致（含 children 顺序与条件）：DOM 快照按 outerHTML
// 逐字节比对，结构漂移立刻红。
import type { RefObject } from 'react'
import type { Density, MomoEntry, ViewId } from '../../momo/types'
import { groupByDate } from '../../momo/dates'
import type { MainMode, UiState } from '../store'
import { Sidebar } from '../shell/Sidebar'
import { ResizeHandle } from '../shell/ResizeHandle'
import { Topbar } from '../shell/Topbar'
import { FilterBar } from '../shell/FilterBar'
import { ReviewFilters } from '../review/ReviewFilters'
import { CardFlow } from '../shell/CardFlow'
import { BatchBar } from '../shell/BatchBar'
import { supportsSelectMode } from '../shared/selectableModes'
import type { SidebarChrome } from '../hooks/useChromePrefs'

export interface AppLayoutProps {
  mode: MainMode
  density: Density
  loading: boolean
  entries: MomoEntry[]
  list: MomoEntry[]
  pinnedList: MomoEntry[]
  dateGroups: ReturnType<typeof groupByDate>
  chrome: SidebarChrome
  selectMode: boolean
  selectedCount: number
  deleting: boolean
  searchInput: string
  searchRef: RefObject<HTMLInputElement | null>
  visibleCount: number
  tagPicker: UiState['tagPicker']
  appRef: RefObject<HTMLDivElement | null>
  fabRef: RefObject<HTMLDivElement | null>
  onMode: (m: MainMode) => void
  onSearchInput: (v: string) => void
  onSelectAll: () => void
  onInvertSelection: () => void
  onEnterSelectMode: () => void
  onExitSelectMode: () => void
  onCloseTagPicker: () => void
  /** 悬停 / 聚焦视图分段的某一档（切密度意图期）：预热可见条目正文 */
  onDensityIntent: (view: ViewId) => void
  onClearFilters: () => void
  onDeleteSelected: () => void
  onToggleTagPicker: UiState['toggleTagPicker']
  onCommitWidth: (width: number) => void
}

export function AppLayout(props: AppLayoutProps) {
  const {
    mode,
    density,
    loading,
    entries,
    list,
    pinnedList,
    dateGroups,
    chrome,
    selectMode,
    selectedCount,
    deleting,
    searchInput,
    searchRef,
    visibleCount,
    tagPicker,
    appRef,
    fabRef,
    onMode,
    onSearchInput,
    onSelectAll,
    onInvertSelection,
    onEnterSelectMode,
    onExitSelectMode,
    onCloseTagPicker,
    onDensityIntent,
    onClearFilters,
    onDeleteSelected,
    onToggleTagPicker,
    onCommitWidth,
  } = props
  return (
    <>
      {/* trashCount 已于本轮删除（死 prop：Sidebar 从不读它，回收站计数在
          Topbar 的 TrashControls 自己订 trash） */}
      <Sidebar mode={mode} onMode={onMode} />
      <ResizeHandle
        sidebarSide={chrome.sidebarSide}
        sidebarWidth={chrome.sidebarWidth}
        appRef={appRef}
        onCommit={onCommitWidth}
      />

      <div className="momo-main">
        <Topbar
          mode={mode}
          sidebar={chrome.sidebar}
          selectMode={selectMode}
          searchInput={searchInput}
          searchRef={searchRef}
          onSearchInput={onSearchInput}
          visibleCount={visibleCount}
          onSelectAll={onSelectAll}
          onInvertSelection={onInvertSelection}
          onExitSelectMode={onExitSelectMode}
          onEnterSelectMode={onEnterSelectMode}
          onMode={onMode}
          tagPicker={tagPicker}
          onCloseTagPicker={onCloseTagPicker}
          onDensityIntent={onDensityIntent}
        />

        <div className="momo-topbar-rule" />

        {/* 筛选条：只出现在列表与回收站模式（v0.5 起筛选胶囊从顶栏移下来，顶栏留给
            搜索 / 视图 / 排序 / 多选）。v0.9.26 起回收站行按正常卡片渲染、消费同一套
            筛选（消费路径见 trash/Trash.tsx 的 matchEntries），所以胶囊条也跟过去——否则筛上了却看不见、点不掉。 */}
        {(mode === 'list' || mode === 'trash') && <FilterBar />}

        {/* 回顾档的筛选回显（只读；BUG-123b 的可见面）：与上面的筛选条**同一个挂位**、
            同一排左对齐——筛选条件在哪个模式都长在同一个地方，用户不必重新找。它挂在
            内容区之外，因此滚动画面的同时始终钉在顶上，也不挤占 `.momo-review` 那棵
            居中列（卡片该在哪儿还在哪儿）。没有生效中的筛选时它自己渲染 null。 */}
        {mode === 'review' && <ReviewFilters />}

        {/* 发布框已移入侧栏品牌下方（v0.5.1）：主区只剩筛选条与卡片流 */}
        <div className="momo-content">
          <CardFlow
            mode={mode}
            density={density}
            loading={loading}
            entries={entries}
            list={list}
            pinnedList={pinnedList}
            dateGroups={dateGroups}
            onClearFilters={onClearFilters}
          />
        </div>

        {selectMode && supportsSelectMode(mode) && (
          <BatchBar
            selectedCount={selectedCount}
            deleting={deleting}
            tagPicker={tagPicker}
            onToggleTagPicker={onToggleTagPicker}
            onCloseTagPicker={onCloseTagPicker}
            onDeleteSelected={onDeleteSelected}
            onCancel={onExitSelectMode}
            fabRef={fabRef}
          />
        )}
      </div>
    </>
  )
}
