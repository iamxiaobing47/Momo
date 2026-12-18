import { Fragment, memo } from 'react'
import type { MainMode, MomoCaps } from '../store'
import type { CardColor } from '../../momo/types'
import type { CardActionAnchor } from './actionAnchor'
import { CARD_ACTIONS, type CardActionCtx } from '../registry/cardActions'

// 元信息行右侧那排操作按钮（复制 / 分享 / 标记颜色 / 加标签 / 删除）：从 Card.tsx 拆出。
// R8b 起按钮收进 registry/cardActions.tsx 注册表（含门控形状与归属功能），
// 本文件只做「按 ctx 过滤 → map」——加一颗按钮改注册表，不再动这里。
// 复制 / 分享 / 标记颜色 / 加标签 / 删除五枚的显隐由 prefs.showCardCopy /
// showCardShare / showCardColor / showCardTag / showCardDelete 控制（默认 true；
// 后两枚在多选批量条仍有入口，本地图片分享与标记颜色没有第二个入口）。
// **右键菜单不受这些开关影响**：操作行全关时右键菜单仍保留全部功能（第二入口）。
// 只读浏览（prefs.readOnly）时多一枚「在 Obsidian 中打开」——只读态点击正文不跳转，
// 打开这件事只由它负责；它不受那五个开关管（关掉会把用户锁在面板外）。
// DOM 与交互逐字不变：每个按钮都 stopPropagation（多选态整张卡是勾选热区，
// 冒泡上去会变成「勾选」而不是「操作」）。
// 置顶**入口**不在这里：置顶走右键菜单（CardContextMenu），操作行只按 isPinned
// 决定要不要加高亮类（momo-card-actions-on）。

export interface CardActionsProps {
  /** 本条 Momo 的 vault 路径（打开编辑 / 删除 / 加标签的入口） */
  path: string
  /** 正文：复制按钮写入剪贴板的内容 */
  content: string
  /** 是否已置顶：只影响操作行高亮类，不含置顶开关本身 */
  isPinned: boolean
  readOnly: boolean
  /**
   * 右上角四枚操作按钮的显隐（默认 true）：只决定按钮出不出现——加标签 / 删除在
   * 多选批量条里仍有入口；复制与本地图片分享没有第二个入口。只读态那枚
   * 「在 Obsidian 中打开」不受这里管（readOnly 开启后它是唯一的打开入口）。
   */
  showCardCopy: boolean
  showCardTag: boolean
  showCardDelete: boolean
  showCardShare: boolean
  /** 卡片标记颜色按钮（2026-12-07）：关掉后操作行不再出现调色盘 */
  showCardColor: boolean
  /** 当前标记色（空串 = 无标记）；颜色菜单据此打勾 */
  cardColor: CardColor | ''
  /** 分享弹层是否正开着（只影响这颗按钮的 aria-expanded；弹层状态在 Card） */
  shareOpen: boolean
  /** 分享入口：弹层由 Card 持有（操作行与右键菜单共用），这里只报落点与触发按钮 */
  onShare: (anchor: CardActionAnchor, trigger: HTMLButtonElement) => void
  /**
   * 当前模式（v0.9.26）：trash 模式下注册表把加标签 / 删除换成「恢复 / 彻底删除」，
   * 复制与本地图片分享保留（见 registry/cardActions.tsx 的 trash 门控）。卡片算
   * 时间戳时本来就订着 mode，这里只是顺着 CardMeta 透传下来。
   */
  mode: MainMode
  /** 加标签（单条）：卡片操作行的「加标签」按钮。第二参 = 按钮落点
        （2026-10-14 起单卡弹层走 free 变体，开在按钮旁边而不是顶栏锚点下）。 */
  onTag?: (paths: string[], at?: { x: number; y: number }) => void
  /** 能力由 App 层注入（ui/ 不 import obsidian）；由调用方从 store 传入，不在此订阅 */
  caps: MomoCaps | null
}

export const CardActions = memo(function CardActions(props: CardActionsProps): React.JSX.Element {
  const { isPinned } = props
  const ctx: CardActionCtx = props
  return (
    <div className={`momo-card-actions${isPinned ? ' momo-card-actions-on' : ''}`}>
      {CARD_ACTIONS.filter((a) => a.visible(ctx)).map((a) => (
        <Fragment key={a.id}>{a.render(ctx)}</Fragment>
      ))}
    </div>
  )
})
