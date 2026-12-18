import React, { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useUi, type MainMode, type MomoCaps } from '../store'
import { CARD_MENU_ACTIONS, type CardMenuCtx } from '../registry/cardActions'
import type { CardColor } from '../../momo/types'
import type { CardActionAnchor } from './actionAnchor'

export interface CardContextMenuProps {
  /** 视口坐标（clientX / clientY） */
  x: number
  y: number
  path: string
  /** 全文：右键菜单的「复制正文」与操作行那颗共用同一份内容 */
  content: string
  isPinned: boolean
  readOnly: boolean
  mode: MainMode
  cardColor: CardColor | ''
  caps: MomoCaps | null
  /** 分享落点：弹层住在 Card 里（菜单一关就卸载，不能把弹层留在菜单里） */
  onShare: (anchor: CardActionAnchor, trigger: HTMLButtonElement) => void
  onClose: () => void
}

/** 菜单尺寸的兜底估值（真实尺寸在 layout effect 里量；颜色区改成一行后菜单更紧凑，
 *  只读态多一颗「在编辑器打开」时仍留有余量） */
const MENU_W = 220
const MENU_H = 300

const CardContextMenu: React.FC<CardContextMenuProps> = ({
  x,
  y,
  path,
  content,
  isPinned,
  readOnly,
  mode,
  cardColor,
  caps,
  onShare,
  onClose,
}) => {
  const toggleNotePin = useUi((s) => s.toggleNotePin)
  const openTagPicker = useUi((s) => s.openTagPicker)
  const ref = useRef<HTMLDivElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  // BUG-176d：关闭时把焦点还给打开菜单的元素（键盘路径：卡根 Shift+F10 / 菜单键）。
  // 渲染期快照（同 BatchBar 的 BUG-167a 纪律）——被动 effect 跑时 DOM 已变，
  // activeElement 早被浏览器摘回 body。
  const prevFocusRef = useRef<Element | null>(null)
  if (prevFocusRef.current === null) prevFocusRef.current = document.activeElement

  // 菜单挂到 .momo-app 根上，**不留在卡片里**（设计稿把它定义为「全屏定位元素」）：
  // ① 焦点滚动会把退后的卡 transform: scale(0.96) + blur(2.3px)，留在卡里的菜单
  //    会跟着变小变糊；② 挂到 app 根后包含块就是 .momo-app（position: relative），
  //    坐标换算只有一个基准。portal 目标用 closest 现找，不新增容器节点。
  // host 声明在监听 effect 之前：那个 effect 的依赖表要用它（TDZ）。
  const anchorRef = useRef<HTMLSpanElement>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    setHost((anchorRef.current?.closest('.momo-app') as HTMLElement | null) ?? null)
  }, [])

  useEffect(() => {
    // host 未定先不装监听：本组件是「隐藏锚点 → portal」两步 mount（见上方 host 的
    // useLayoutEffect），首帧 commit 后、portal commit 前，`ref.current` 还是 null——
    // 无条件「挂载时抓一次菜单节点」会把 null 永久冻进闭包，`menuEl && …` 恒假，
    // 点外面关闭整条路成了 no-op（BUG-250a：左键 / 右键别处都不收，还能同屏挂两个
    // 菜单；Esc 不依赖 menuEl 所以只有它活着）。[host] 这拍菜单已进 DOM，抓下来的
    // 才是菜单节点；host 实际只定一次，监听整段仍只装一遍，原意不变。
    // 「抓一次」而不是 cleanup 里现读 `ref.current`，是给 ref 清理规则留的形状——
    // 旧注释宣称「挂载那拍抓到的就是同一个节点」，在两步 mount 下不成立，才有的本单。
    if (!host) return
    // 挂载时抓一次菜单节点：cleanup 里再读 `ref.current`，规则会判「读到的是可能已
    // 换过的 ref」；本 effect 只在 host 定下后跑一次，抓下来的就是同一个节点，语义不变。
    const menuEl = ref.current
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (menuEl && menuEl.contains(target)) return
      // BUG-254：右键**同一张卡**这一拍不关——那是「切换」手势的一半。先收掉的话，
      // 紧随其后的 contextmenu 只能把菜单重新开一遍，同卡再右键永远收不起来。
      // 判断落在哪张卡上靠卡根的 data-path（菜单已 portal 到 .momo-app，不会命中自己）。
      if (event.button === 2) {
        const owner = target instanceof Element ? target.closest('.momo-card') : null
        if (owner?.getAttribute('data-path') === path) return
      }
      onCloseRef.current()
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleEscape)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleEscape)
      // 焦点归还：只在「焦点掉到 body / 还悬在将被卸载的菜单里」时才还——
      // 用户点去别的可聚焦元素时那个元素自己会拿焦点，别跟人抢。
      const active = document.activeElement
      const lost = active === null || active === document.body || (menuEl !== null && menuEl.contains(active))
      const prev = prevFocusRef.current
      if (lost && prev instanceof HTMLElement && prev.isConnected) prev.focus()
    }
  }, [host, path])

  const handlePin = useCallback(() => {
    toggleNotePin(path)
    onCloseRef.current()
  }, [toggleNotePin, path])

  const ctx: CardMenuCtx = {
    path,
    content,
    isPinned,
    readOnly,
    mode,
    cardColor,
    caps,
    onClose: () => onCloseRef.current(),
    onPin: handlePin,
    onShare,
    onTag: (at) => openTagPicker([path], 'toggle', at),
  }

  // BUG-128d：菜单声明的 role=menu 里子项是裸 button（无 role=menuitem）、弹层既不
  // focus 也无方向键——AT 读到一个空 menu。host 定下（portal 挂上菜单）后把焦点
  // 收进第一项，↑↓ 在项间移动（onKeyDown 在菜单上）。
  useEffect(() => {
    if (!host) return
    const el = ref.current
    if (!el) return
    const first = el.querySelector<HTMLElement>('[role="menuitem"], [role="menuitemradio"]')
    ;(first ?? el).focus()
  }, [host])

  // 定位：absolute + 相对**自己的 offsetParent**（= portal 后的 .momo-app）换算。
  // 不直接写 clientX/clientY：.workspace-leaf 的 contain:strict 会让 fixed 的包含块
  // 变成 leaf；也不写死「相对 .momo-app」再在调用方换算——包含块到底是哪个定位
  // 祖先由 CSS 决定（.momo-main / .momo-group 都是 relative），
  // offsetParent 正是浏览器算出来的那个，跟着它换算永远对齐光标（v0.9.0 第一版
  // 按 app 换算，被 .momo-main 的侧栏宽度带偏过，见工单偏离 3 的追记）。
  const [position, setPosition] = useState({ x: 0, y: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const base = (el.offsetParent as HTMLElement | null) ?? document.documentElement
    const baseRect = base.getBoundingClientRect()
    const w = base.clientWidth || window.innerWidth
    const h = base.clientHeight || window.innerHeight
    const pad = 8
    // 真实尺寸优先（菜单内容随 readOnly / 当前色号变化）；量不到时用兜底估值
    const menuW = el.offsetWidth || MENU_W
    const menuH = el.offsetHeight || MENU_H
    let nx = x - baseRect.left
    let ny = y - baseRect.top
    if (nx + menuW > w - pad) nx = w - menuW - pad
    if (ny + menuH > h - pad) ny = h - menuH - pad
    if (nx < pad) nx = pad
    if (ny < pad) ny = pad
    setPosition({ x: nx, y: ny })
  }, [x, y, host])

  const menu = (
    <div
      ref={ref}
      // momo-card-menu：卡片右键菜单的紧凑档；颜色区一行铺开，操作项保持 32px 易点高度。
      // 骨架仍是 .momo-pop-menu，只在这一档调整宽度、分组与色块形状，见 120-card-actions.css。
      className="momo-pop-menu momo-card-menu"
      style={{ left: position.x, top: position.y }}
      role="menu"
      tabIndex={-1}
      onKeyDown={(e) => {
        // 菜单可能 portal 到 .momo-app，但 React 事件仍沿组件树冒泡回 Card / Review。
        // 菜单自己吃掉键盘（方向键 / Escape / Tab），否则在回顾页按 Escape 会先退出回顾。
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          onCloseRef.current()
          return
        }
        const items = Array.from(
          ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]') ?? [],
        )
        if (items.length === 0) return
        const idx = items.indexOf(document.activeElement as HTMLElement)
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          items[(idx + 1) % items.length].focus()
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          items[(idx - 1 + items.length) % items.length].focus()
        }
      }}
    >
      {/* 菜单项走 registry/cardActions.tsx 的 CARD_MENU_ACTIONS（R8b）：置顶 + 操作行的
          全部功能（复制 / 分享 / 标记颜色 / 加标签 / 删除，只读态加「在编辑器打开」）。
          这些项**不看** prefs.showCard*——用户把操作行按钮全关掉时，右键菜单是第二入口。 */}
      {CARD_MENU_ACTIONS.filter((a) => !a.visible || a.visible(ctx)).map((a) => (
        <Fragment key={a.id}>{a.render(ctx)}</Fragment>
      ))}
    </div>
  )

  // host 未定（首帧）时先留个不可见锚点拿 closest；定了就 portal 到 app 根。
  if (!host) return <span ref={anchorRef} style={{ display: 'none' }} />
  return createPortal(menu, host)
}

export default CardContextMenu
