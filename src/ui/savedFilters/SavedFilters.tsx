import { useState } from 'react'
import type { MouseEvent } from 'react'
import type { SavedFilter } from '../../momo/types'
import { copy } from '../../momo/i18n'
import { useUi } from '../store'
import { Icon } from '../shared/icons'
import { SavedFilterMenu } from './SavedFilterMenu'

interface MenuState {
  filter: SavedFilter
  x: number
  y: number
  from: HTMLElement
}

/** 侧栏命名筛选导航；空清单不渲染，默认盘面因此没有额外 DOM。 */
export function SavedFilters() {
  const savedFilters = useUi((s) => s.savedFilters)
  const activeSavedFilterId = useUi((s) => s.activeSavedFilterId)
  const applySavedFilter = useUi((s) => s.applySavedFilter)
  const [menu, setMenu] = useState<MenuState | null>(null)

  const openMenu = (filter: SavedFilter, from: HTMLElement, e: MouseEvent): void => {
    const hostRect = from.closest('.momo-app')?.getBoundingClientRect()
    const rect = from.getBoundingClientRect()
    const contextual = e.type === 'contextmenu'
    setMenu({
      filter,
      x: (contextual ? e.clientX : rect.right) - (hostRect?.left ?? 0),
      y: (contextual ? e.clientY : rect.bottom + 4) - (hostRect?.top ?? 0),
      from,
    })
  }

  if (savedFilters.length === 0) return null
  return (
    <div className="momo-sidebar-section momo-savedfilters">
      <div className="momo-savedfilters-head">
        <span className="momo-sidebar-title">{copy.panel.savedFilters.title}</span>
      </div>
      <div className="momo-savedfilters-list">
        {savedFilters.map((filter) => {
          const active = filter.id === activeSavedFilterId
          return (
            <div
              key={filter.id}
              className={'momo-savedfilter-row' + (active ? ' is-on' : '')}
              onContextMenu={(e) => {
                e.preventDefault()
                const from = e.currentTarget.querySelector<HTMLButtonElement>('.momo-savedfilter-menu')
                if (from) openMenu(filter, from, e)
              }}
            >
              <button
                type="button"
                className="momo-savedfilter-apply"
                aria-label={copy.panel.savedFilters.applyAria(filter.name)}
                aria-pressed={active}
                onClick={() => applySavedFilter(filter.id)}
              >
                <span className="momo-savedfilter-name" title={filter.name}>
                  {filter.name}
                </span>
              </button>
              <button
                type="button"
                className="momo-savedfilter-menu"
                aria-label={copy.panel.savedFilters.menuAria(filter.name)}
                onClick={(e) => openMenu(filter, e.currentTarget, e)}
              >
                <Icon name="pencil" size={13} strokeWidth={1.8} />
              </button>
            </div>
          )
        })}
      </div>
      {menu !== null && (
        <SavedFilterMenu
          filter={menu.filter}
          anchor={{ x: menu.x, y: menu.y }}
          onClose={() => setMenu(null)}
          returnFocus={() => menu.from}
        />
      )}
    </div>
  )
}
