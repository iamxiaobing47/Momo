import { useState } from 'react'
import type { SavedFilter } from '../../momo/types'
import { copy } from '../../momo/i18n'
import { useUi } from '../store'
import { PopDialog, PopRow, useFreePopPlacement } from '../kit'
import { SavedFilterNameDialog } from './SavedFilterNameDialog'

const MENU_W = 180
const MENU_H = 120

export function SavedFilterMenu({
  filter,
  anchor,
  onClose,
  returnFocus,
}: {
  filter: SavedFilter
  anchor: { x: number; y: number }
  onClose: () => void
  returnFocus?: () => HTMLElement | null
}) {
  const [renaming, setRenaming] = useState(false)
  const caps = useUi((s) => s.caps)
  const renameSavedFilter = useUi((s) => s.renameSavedFilter)
  const deleteSavedFilter = useUi((s) => s.deleteSavedFilter)
  const { dialogRef, style } = useFreePopPlacement(
    anchor.x,
    anchor.y,
    { w: MENU_W, h: MENU_H },
    { style: { width: MENU_W } },
  )

  const remove = async (): Promise<void> => {
    if (!caps) return
    const ok = await caps.confirmDialog({
      message: copy.panel.savedFilters.deleteMessage(filter.name),
      confirmText: copy.panel.savedFilters.deleteConfirm,
      danger: true,
    })
    if (!ok) return
    deleteSavedFilter(filter.id)
    onClose()
  }

  if (renaming) {
    return (
      <SavedFilterNameDialog
        anchor={anchor}
        initialValue={filter.name}
        ariaLabel={copy.panel.savedFilters.renameAria(filter.name)}
        confirmLabel={copy.panel.savedFilters.rename}
        onClose={onClose}
        onSubmit={(name) => {
          renameSavedFilter(filter.id, name)
          onClose()
        }}
        returnFocus={returnFocus}
      />
    )
  }

  return (
    <PopDialog
      variant="free"
      ariaLabel={copy.panel.savedFilters.menuAria(filter.name)}
      style={style}
      dialogRef={dialogRef}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        onClose()
      }}
      onMaskClick={onClose}
      returnFocus={returnFocus}
    >
      <div className="momo-pop-list">
        <PopRow bare label={copy.panel.savedFilters.rename} onClick={() => setRenaming(true)} />
        <PopRow bare label={copy.panel.savedFilters.deleteConfirm} onClick={() => void remove()} />
      </div>
    </PopDialog>
  )
}
