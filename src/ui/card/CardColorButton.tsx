import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CARD_COLORS, type CardColor } from '../../momo/types'
import { copy } from '../../momo/i18n'
import type { MomoCaps } from '../store'
import { Icon } from '../shared/icons'

// 卡片右上角的「标记颜色」按钮（2026-12-07 用户要求）：
// 「卡片的右上角的功能，新加一个给卡片换一个颜色，比如背景变成浅黄色等等。
//  你提供五六个固定的颜色，方便用户标记一下卡片」
//
// 颜色本身写 frontmatter `momoColor`（六个固定色号，见 types/entry.ts 的
// CARD_COLORS），卡片根元素按 entry.cardColor 挂 `momo-card-mark-<色号>`；
// 这里只负责弹层：一颗调色盘按钮 + 六格色块 + 一行「无颜色」。
//
// 为什么弹层要 portal 到 `.momo-app`：卡片在焦点档会被 transform: scale() 带着
// 缩放，菜单留在卡里会跟着变小变糊；`.momo-app` 是 position: relative 的包含块，
// 坐标换算只有一个基准（与 CardContextMenu 同一套理由）。
//
// 交互：点按钮开合；Esc 关并把焦点还给按钮；点外面关；方向键在色块之间移动。
// 选中色块用外扩描边（outline）标出，不挂勾图标——六个色块底色深浅不一，
// 一枚 ink 色的勾在浅黄 / 深蓝上不可能同时清楚。

export interface CardColorButtonProps {
  path: string
  /** 当前标记色（空串 = 无标记） */
  color: CardColor | ''
  caps: MomoCaps | null
}

interface MenuAnchor {
  host: HTMLElement
  /** 打开菜单的那颗按钮（同一颗的第二次点击交给 onClick 做开合，不在外面先关） */
  button: HTMLButtonElement
  /** 按钮左下角相对 host 内容盒的坐标（菜单默认从这里往下开） */
  x: number
  y: number
  /** 按钮左上角（下面放不下时往上开） */
  top: number
}

/** 色块按钮的展示名在 `copy.meta.cardColor`（Record<CardColor, string> 编译守卫） */
export function CardColorButton({ path, color, caps }: CardColorButtonProps): React.JSX.Element {
  const btnRef = useRef<HTMLButtonElement>(null)
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null)
  const close = useCallback((focusButton: boolean): void => {
    setAnchor(null)
    if (focusButton) btnRef.current?.focus()
  }, [])

  const onToggle = (e: React.MouseEvent<HTMLButtonElement>): void => {
    e.stopPropagation()
    const host = e.currentTarget.closest<HTMLElement>('.momo-app')
    if (!host) return
    const r = e.currentTarget.getBoundingClientRect()
    const base = host.getBoundingClientRect()
    const next: MenuAnchor = {
      host,
      button: e.currentTarget,
      x: r.left - base.left,
      y: r.bottom - base.top,
      top: r.top - base.top,
    }
    // 再点一次同一颗按钮 = 收起（与右键菜单的切换语义一致）
    setAnchor((cur) => (cur ? null : next))
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={
          'momo-card-act momo-card-act-color' +
          (color ? ` is-on momo-card-act-color-${color}` : '')
        }
        aria-label={copy.card.color.open}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        onClick={onToggle}
      >
        <Icon name="palette" size={14} />
      </button>
      {anchor && (
        <CardColorMenu
          anchor={anchor}
          path={path}
          color={color}
          caps={caps}
          onClose={close}
        />
      )}
    </>
  )
}

function CardColorMenu({
  anchor,
  path,
  color,
  caps,
  onClose,
}: {
  anchor: MenuAnchor
  path: string
  color: CardColor | ''
  caps: MomoCaps | null
  onClose: (focusButton: boolean) => void
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)

  // 落点：默认按钮下方 4px；右边 / 下边放不下就夹回 host 内（放不下下面时改到
  // 按钮上方）。measure 在 paint 前完成，不留闪一帧的中间态。
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const host = anchor.host
    const w = el.offsetWidth
    const h = el.offsetHeight
    const pad = 8
    let x = Math.min(anchor.x, host.clientWidth - w - pad)
    let y = anchor.y + 4
    if (y + h > host.clientHeight - pad) y = anchor.top - h - 4
    setPos({ x: Math.max(pad, x), y: Math.max(pad, y) })
  }, [anchor])

  useEffect(() => {
    const el = ref.current
    const first = el?.querySelector<HTMLElement>('[role="menuitemradio"]')
    first?.focus()
    const onPointerDown = (event: MouseEvent): void => {
      if (ref.current?.contains(event.target as Node)) return
      // 点「打开菜单的这一颗」不在外面关：按钮的 onClick 负责开合，
      // 这里先关会让那一下变成「关掉又立刻打开」。点别的卡的颜色按钮则不豁免，
      // 先关掉这一张，再由那一颗自己打开（同屏只留一个颜色菜单）。
      const target = event.target
      if (target instanceof Element && anchor.button.contains(target)) return
      onClose(false)
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onClose(true)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose, anchor.button])

  const pick = (value: CardColor | ''): void => {
    onClose(true)
    void caps?.setCardColor(path, value)?.catch(() => {
      // caps 层已经弹过 Notice；这里只别让 rejection 漏出去
    })
  }

  const onMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    // 与右键菜单同一理由：portal 不切断 React 事件树，回顾页的全局键盘流会收到冒泡。
    // 菜单自己吃掉键盘，Escape 也在这里关（document 监听是兜底）。
    e.stopPropagation()
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose(true)
      return
    }
    const items = Array.from(
      ref.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [],
    )
    if (items.length === 0) return
    const idx = items.indexOf(document.activeElement as HTMLElement)
    const next =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? (idx + 1) % items.length
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? (idx - 1 + items.length) % items.length
          : -1
    if (next < 0) return
    e.preventDefault()
    items[next].focus()
  }

  return createPortal(
    <div
      ref={ref}
      className="momo-pop-menu momo-card-colormenu"
      style={{
        left: pos?.x ?? anchor.x,
        top: pos?.y ?? anchor.y,
        visibility: pos ? 'visible' : 'hidden',
      }}
      role="menu"
      aria-label={copy.card.color.menu}
      onKeyDown={onMenuKeyDown}
    >
      <div className="momo-card-colormenu-grid">
        {CARD_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="menuitemradio"
            aria-checked={color === c}
            aria-label={copy.meta.cardColor[c]}
            className={`momo-card-swatch momo-card-swatch-${c}${color === c ? ' is-on' : ''}`}
            onClick={() => pick(c)}
          />
        ))}
      </div>
      <button
        type="button"
        role="menuitemradio"
        aria-checked={color === ''}
        className="momo-pop-menu-item momo-card-colormenu-none"
        onClick={() => pick('')}
      >
        <Icon name="close" size={12} />
        <span>{copy.card.color.none}</span>
      </button>
    </div>,
    anchor.host,
  )
}
