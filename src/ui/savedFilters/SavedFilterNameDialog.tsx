import { useState } from 'react'
import { SAVED_FILTER_NAME_MAX } from '../../momo/types'
import { copy } from '../../momo/i18n'
import { PopDialog, useFreePopPlacement } from '../kit'

export interface SavedFilterNameDialogProps {
  anchor: { x: number; y: number }
  initialValue: string
  ariaLabel: string
  confirmLabel: string
  onClose: () => void
  onSubmit: (name: string) => void
  returnFocus?: () => HTMLElement | null
}

/** 保存 / 重命名共用：无头输入 dialog，Enter 提交，IME 组词时不提交也不关闭。 */
export function SavedFilterNameDialog({
  anchor,
  initialValue,
  ariaLabel,
  confirmLabel,
  onClose,
  onSubmit,
  returnFocus,
}: SavedFilterNameDialogProps) {
  const [value, setValue] = useState(initialValue)
  const valid = value.trim().length > 0
  const { dialogRef, style } = useFreePopPlacement(
    anchor.x,
    anchor.y,
    { w: 280, h: 150 },
    { style: { width: 280 } },
  )
  const submit = (): void => {
    if (!valid) return
    onSubmit(value.trim())
  }

  return (
    <PopDialog
      variant="free"
      ariaLabel={ariaLabel}
      style={style}
      dialogRef={dialogRef}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          onClose()
        }
      }}
      onMaskClick={onClose}
      returnFocus={returnFocus}
      footerActions={
        <div className="momo-pop-acts">
          <button className="momo-pop-btn" onClick={onClose}>
            {copy.common.cancel}
          </button>
          <button className="momo-pop-btn momo-pop-btn-primary" disabled={!valid} onClick={submit}>
            {confirmLabel}
          </button>
        </div>
      }
    >
      <input
        autoFocus
        className="momo-input momo-pop-input"
        type="text"
        maxLength={SAVED_FILTER_NAME_MAX}
        placeholder={copy.panel.savedFilters.namePlaceholder}
        value={value}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
          e.preventDefault()
          submit()
        }}
      />
    </PopDialog>
  )
}
