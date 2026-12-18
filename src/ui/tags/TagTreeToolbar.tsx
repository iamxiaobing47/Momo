import { useState } from 'react'
import type { MouseEvent as ReactMouseEvent } from 'react'
import { useUi } from '../store'
import { copy } from '../../momo/i18n'
import type { TagFilterState } from '../../momo/tags'
import { TagViewMenu, MENU_W as VIEW_MENU_W } from './TagViewMenu'
import { Icon } from '../shared/icons'

// 侧栏标签区的工具行：标题 + 一个「筛选与排序」入口 + 摘要条。
// 只负责写 store 里的排序键与两组筛选，不读列表、不碰展开态。

/** 摘要条上一枚条件：组 + 该组当前取值的展示名 */
type FilterChip = { group: keyof TagFilterState; name: string }

/** 偏离默认的那些条件（每组最多一枚，组内单选互斥）。 */
function activeChips(filter: TagFilterState): FilterChip[] {
  const chips: FilterChip[] = []
  if (filter.time !== 'all') chips.push({ group: 'time', name: copy.meta.tagTimeFilter[filter.time] })
  if (filter.attachments !== 'all') {
    chips.push({ group: 'attachments', name: copy.meta.tagAttachmentFilter[filter.attachments] })
  }
  return chips
}

export function TagTreeToolbar() {
  const tagSort = useUi((s) => s.tagSort)
  const tagFilter = useUi((s) => s.tagFilter)
  const setTagFilter = useUi((s) => s.setTagFilter)
  const [viewMenu, setViewMenu] = useState<{ x: number; y: number; from: HTMLElement } | null>(null)
  const filterChips = activeChips(tagFilter)

  /** 按钮右缘对齐浮层，落点换算成相对 `.momo-app` 的偏移。 */
  const anchorBelow = (e: ReactMouseEvent<Element>, menuW: number) => {
    const el = e.currentTarget as HTMLElement
    const hostRect = el.closest('.momo-app')?.getBoundingClientRect()
    const rect = el.getBoundingClientRect()
    return {
      x: rect.right - (hostRect?.left ?? 0) - menuW,
      y: rect.bottom + 4 - (hostRect?.top ?? 0),
    }
  }

  /** 开关语义：点一下开、再点一下关；落点先算好再进 updater。 */
  const toggleMenu = (e: ReactMouseEvent<Element>) => {
    const anchor = anchorBelow(e, VIEW_MENU_W)
    const from = e.currentTarget as HTMLElement
    setViewMenu((prev) => (prev ? null : { ...anchor, from }))
  }

  /** 摘掉摘要条上的一枚条件（那一组回到「不限」）。 */
  const dropChip = (group: FilterChip['group']) => {
    if (group === 'time') setTagFilter({ time: 'all' })
    else setTagFilter({ attachments: 'all' })
  }

  return (
    <>
      <div className="momo-taghead">
        <span className="momo-taghead-title">{copy.tags.all}</span>
        <div className="momo-taghead-tools">
          {/* 一个入口同时管筛选与排序；按钮文字仍显示当前排序键，筛选状态由摘要条说明。 */}
          <button
            type="button"
            className="momo-tagbtn momo-tagbtn-view"
            aria-haspopup="dialog"
            aria-expanded={viewMenu !== null}
            aria-label={copy.tags.viewButton(copy.meta.tagSort[tagSort])}
            onClick={toggleMenu}
          >
            <Icon name="filter" size={13} strokeWidth={1.7} />
            <span className="momo-tagbtn-text">{copy.meta.tagSort[tagSort]}</span>
            <Icon name="chevron-down" size={11} strokeWidth={2} />
          </button>
        </div>
      </div>

      {filterChips.length > 0 && (
        <div className="momo-tagfbar">
          {filterChips.map((chip) => (
            <button
              key={chip.group}
              type="button"
              className="momo-tagchip momo-tagchip-on"
              aria-label={copy.tags.filterChipRemove(chip.name)}
              onClick={() => dropChip(chip.group)}
            >
              {chip.name}
              <Icon name="close" size={10} strokeWidth={2.2} />
            </button>
          ))}
        </div>
      )}

      {viewMenu && (
        <TagViewMenu
          x={viewMenu.x}
          y={viewMenu.y}
          onClose={() => setViewMenu(null)}
          returnFocus={() => viewMenu.from}
        />
      )}
    </>
  )
}
