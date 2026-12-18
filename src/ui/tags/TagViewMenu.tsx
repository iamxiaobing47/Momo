import { useUi } from '../store'
import { copy } from '../../momo/i18n'
import {
  TAG_ATTACHMENT_FILTERS,
  TAG_TIME_FILTERS,
  type TagAttachmentFilter,
  type TagTimeFilter,
} from '../../momo/tags'
import { TAG_SORT_KEYS } from '../../momo/types'
import { PopDialog, PopRow, useFreePopPlacement } from '../kit'

// 侧栏标签区的「筛选与排序」合并浮层：一个入口管同一件事——用什么口径看标签。
// 排序键落盘；两组筛选仍是会话内 transient，口径不变。

export const MENU_W = 236
const MENU_H = 380

/** 一组 chip：组名 + 单选互斥的选项 */
function Group<T extends string>({
  label,
  values,
  current,
  nameOf,
  onPick,
}: {
  label: string
  values: readonly T[]
  current: T
  nameOf: (value: T) => string
  onPick: (value: T) => void
}) {
  return (
    <div className="momo-tagfgroup">
      <div className="momo-tagfgroup-head">
        <span className="momo-tagfgroup-label">{label}</span>
      </div>
      <div className="momo-tagfgroup-chips">
        {values.map((value) => {
          const on = value === current
          return (
            <button
              key={value}
              className={`momo-tagchip ${on ? 'momo-tagchip-on' : ''}`}
              aria-pressed={on}
              onClick={() => onPick(value)}
            >
              {nameOf(value)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function TagViewMenu({
  x,
  y,
  onClose,
  returnFocus,
}: {
  x: number
  y: number
  onClose: () => void
  /** BUG-82d：焦点归还落点（工具行上那颗合并按钮），见 PopDialog.returnFocus */
  returnFocus?: () => HTMLElement | null
}) {
  const tagSort = useUi((s) => s.tagSort)
  const setTagSort = useUi((s) => s.setTagSort)
  const tagFilter = useUi((s) => s.tagFilter)
  const setTagFilter = useUi((s) => s.setTagFilter)
  const clearTagFilter = useUi((s) => s.clearTagFilter)
  const { dialogRef, style } = useFreePopPlacement(
    x,
    y,
    { w: MENU_W, h: MENU_H },
    { style: { width: MENU_W } },
  )

  return (
    <PopDialog
      variant="free"
      ariaLabel={copy.tags.viewAria}
      style={style}
      dialogRef={dialogRef}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        onClose()
      }}
      onMaskClick={onClose}
      returnFocus={returnFocus}
      footerLeft={
        <div className="momo-pop-footleft">
          <button className="momo-pop-textbtn momo-pop-textbtn-sm" onClick={() => clearTagFilter()}>
            {copy.tags.filterClear}
          </button>
        </div>
      }
    >
      <div className="momo-pop-list momo-tagview-sort">
        <div className="momo-pop-seclabel">{copy.tags.sortAria}</div>
        {TAG_SORT_KEYS.map((key) => (
          <PopRow
            key={key}
            label={copy.meta.tagSort[key]}
            on={key === tagSort}
            onClick={() => setTagSort(key)}
          />
        ))}
      </div>
      <Group
        label={copy.tags.filterGroupTime}
        values={TAG_TIME_FILTERS}
        current={tagFilter.time}
        nameOf={(value: TagTimeFilter) => copy.meta.tagTimeFilter[value]}
        onPick={(value: TagTimeFilter) => setTagFilter({ time: value })}
      />
      <Group
        label={copy.tags.filterGroupAttachment}
        values={TAG_ATTACHMENT_FILTERS}
        current={tagFilter.attachments}
        nameOf={(value: TagAttachmentFilter) => copy.meta.tagAttachmentFilter[value]}
        onPick={(value: TagAttachmentFilter) => setTagFilter({ attachments: value })}
      />
    </PopDialog>
  )
}
