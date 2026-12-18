import { memo } from 'react'
import type { MouseEvent } from 'react'
import { copy } from '../../momo/i18n'
import { Icon } from '../shared/icons'
import { cardButtonAnchor, type CardActionAnchor } from './actionAnchor'

// 卡片分享入口：操作行一颗 14px 图标钮，右键菜单变体渲染成整行菜单项。
// 弹层状态**不在这里**（2026-12-07 右键菜单也要有分享）：右键菜单点完就卸载，
// 弹层如果住在菜单里会跟着一起消失。分享会话统一收在 Card，两个入口都只负责
// 「报落点 + 触发按钮」，弹层由 Card portal 到 `.momo-app`。
export interface ShareCardButtonProps {
  onOpen: (anchor: CardActionAnchor, trigger: HTMLButtonElement) => void
  /** 'action' = 操作行图标钮（默认）；'menu' = 右键菜单整行 */
  variant?: 'action' | 'menu'
  /** 菜单项点完收起右键菜单（弹层在 Card 里，不受影响） */
  onPick?: () => void
  /** 分享弹层是否开着（操作行按钮的 aria-expanded） */
  expanded?: boolean
}

export const ShareCardButton = memo(function ShareCardButton({
  onOpen,
  variant = 'action',
  onPick,
  expanded = false,
}: ShareCardButtonProps): React.JSX.Element {
  const open = (event: MouseEvent<HTMLButtonElement>): void => {
    event.stopPropagation()
    onOpen(cardButtonAnchor(event.currentTarget), event.currentTarget)
    onPick?.()
  }

  if (variant === 'menu') {
    return (
      <button type="button" role="menuitem" className="momo-pop-menu-item" onClick={open}>
        <Icon name="share" size={14} />
        <span>{copy.card.share.open}</span>
      </button>
    )
  }

  return (
    <button
      type="button"
      className="momo-card-act"
      aria-label={copy.card.share.open}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      onClick={open}
    >
      <Icon name="share" size={14} />
    </button>
  )
})
