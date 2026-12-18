import { useState } from 'react'
import { copy } from '../../momo/i18n'
import { pad2 } from '../../momo/dates'
import { useUi } from '../store'
import { PopDialog, useFreePopPlacement } from '../kit'
import { useTodayKey } from '../hooks/useTodayKey'

// 侧栏活跃度的月份切换浮层：年份翻页 + 12 个月单选，点中即应用并关闭。
// 月份只决定热力图窗口的终点，不改列表筛选；选本月写回 null，跨月后仍跟随今天。
// 定位复用 tags 三个浮层的 free 变体（右对齐触发按钮、夹回 .momo-app、Esc / 遮罩关闭）。

/** 弹层宽度：同时用于右对齐与夹取估值；窄侧栏由 .momo-pop-free 的 max-width 再收一道 */
export const MONTH_MENU_W = 240
const MONTH_MENU_H = 260

export interface HeatmapMonthAnchor {
  /** 触发按钮右缘，相对 .momo-app */
  x: number
  /** 触发按钮下缘 + 4px，相对 .momo-app */
  y: number
}

/** 触发按钮 → free 浮层锚点；右缘交出去，左缘由 useFreePopPlacement 按实测宽反推 */
export function monthMenuAnchor(el: HTMLElement): HeatmapMonthAnchor {
  const hostRect = el.closest('.momo-app')?.getBoundingClientRect()
  const rect = el.getBoundingClientRect()
  return {
    x: rect.right - (hostRect?.left ?? 0),
    y: rect.bottom + 4 - (hostRect?.top ?? 0),
  }
}

export function HeatmapMonthDialog({
  anchor,
  earliestYear,
  onClose,
  returnFocus,
}: {
  anchor: HeatmapMonthAnchor
  earliestYear: number
  onClose: () => void
  returnFocus?: () => HTMLElement | null
}): React.JSX.Element {
  const selected = useUi((s) => s.heatmapMonth)
  const setHeatmapMonth = useUi((s) => s.setHeatmapMonth)
  const today = useTodayKey()
  const thisYear = Number(today.slice(0, 4))
  const thisMonth = Number(today.slice(5, 7))
  const currentKey = today.slice(0, 7)
  const [year, setYear] = useState(() => (selected === null ? thisYear : Number(selected.slice(0, 4))))
  const { dialogRef, style } = useFreePopPlacement(
    anchor.x,
    anchor.y,
    { w: MONTH_MENU_W, h: MONTH_MENU_H },
    { style: { width: MONTH_MENU_W }, anchor: 'right' },
  )

  const choose = (month: number | null): void => {
    const key = month === null ? null : `${year}-${pad2(month)}`
    // 点中当前月与「回到本月」等价：不把窗口钉死在本月，下个月自动跟随。
    setHeatmapMonth(key === currentKey ? null : key)
    onClose()
  }

  return (
    <PopDialog
      variant="free"
      ariaLabel={copy.heatmap.switchMonth}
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
          <button type="button" className="momo-pop-textbtn momo-pop-textbtn-sm" onClick={() => choose(null)}>
            {copy.heatmap.currentMonth}
          </button>
        </div>
      }
      footerActions={
        <div className="momo-pop-acts">
          <button type="button" className="momo-pop-btn" onClick={onClose}>
            {copy.common.cancel}
          </button>
        </div>
      }
    >
      <div className="momo-heatmonth-head">
        <button
          type="button"
          className="momo-cal-arrow momo-heatmonth-arrow"
          aria-label={copy.heatmap.prevYear}
          disabled={year <= earliestYear}
          onClick={() => setYear((y) => Math.max(earliestYear, y - 1))}
        >
          ‹
        </button>
        <span className="momo-heatmonth-year">{year}</span>
        <button
          type="button"
          className="momo-cal-arrow momo-heatmonth-arrow"
          aria-label={copy.heatmap.nextYear}
          disabled={year >= thisYear}
          onClick={() => setYear((y) => Math.min(thisYear, y + 1))}
        >
          ›
        </button>
      </div>
      <div className="momo-heatmonth-grid">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => {
          const key = `${year}-${pad2(month)}`
          const on = key === (selected ?? currentKey)
          const future = year === thisYear && month > thisMonth
          return (
            <button
              key={month}
              type="button"
              className="momo-heatmonth-option"
              aria-label={copy.date.yearMonth(year, month)}
              aria-pressed={on}
              disabled={future}
              onClick={() => choose(month)}
            >
              {copy.date.month(month)}
            </button>
          )
        })}
      </div>
    </PopDialog>
  )
}
