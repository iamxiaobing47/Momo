import { useState } from 'react'
import type { MouseEvent } from 'react'
import { SAVED_FILTERS_MAX } from '../../momo/types'
import { copy } from '../../momo/i18n'
import { useUi } from '../store'
import { Icon } from '../shared/icons'
import { TextButton } from '../kit'
import { SavedFilterNameDialog } from '../savedFilters/SavedFilterNameDialog'

/** 筛选条里的保存入口；回收站不保存，已有 active 方案时也不再重复保存。 */
export function SaveFilterButton() {
  const mode = useUi((s) => s.mode)
  const activeSavedFilterId = useUi((s) => s.activeSavedFilterId)
  const savedCount = useUi((s) => s.savedFilters.length)
  const saveSavedFilter = useUi((s) => s.saveSavedFilter)
  const [anchor, setAnchor] = useState<{ x: number; y: number; from: HTMLElement } | null>(null)

  if (mode !== 'list' || activeSavedFilterId !== null) return null
  const maxed = savedCount >= SAVED_FILTERS_MAX
  const open = (e: MouseEvent<HTMLButtonElement>): void => {
    if (maxed) return
    const from = e.currentTarget
    const hostRect = from.closest('.momo-app')?.getBoundingClientRect()
    const rect = from.getBoundingClientRect()
    setAnchor({
      x: rect.right - (hostRect?.left ?? 0),
      y: rect.bottom + 4 - (hostRect?.top ?? 0),
      from,
    })
  }

  return (
    <>
      <TextButton
        icon={<Icon name="filter" size={14} />}
        aria-label={copy.panel.savedFilters.saveAria}
        aria-haspopup="dialog"
        aria-expanded={anchor !== null}
        disabled={maxed}
        title={maxed ? copy.panel.savedFilters.maxed : undefined}
        onClick={open}
      >
        {copy.panel.savedFilters.save}
      </TextButton>
      {anchor !== null && (
        <SavedFilterNameDialog
          anchor={anchor}
          initialValue=""
          ariaLabel={copy.panel.savedFilters.saveAria}
          confirmLabel={copy.panel.savedFilters.saveConfirm}
          onClose={() => setAnchor(null)}
          onSubmit={(name) => {
            saveSavedFilter(name)
            setAnchor(null)
          }}
          returnFocus={() => anchor.from}
        />
      )}
    </>
  )
}
