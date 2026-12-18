// 卡片操作注册表（R8b 插槽化）：元信息行那排按钮 + 右键菜单项的唯一登记处。
// 原 CardActions.tsx 里写死的 JSX 与 CardContextMenu 里那一枚按钮收进这里，
// 消费侧只做「过滤 → map」。
//
// 门控形状**不统一**是刻意的（四种语义，统一成一种就会弄丢）：
//   ① readOnly 反向门——只读态才出现（唯一的打开入口，关掉会把用户锁在面板外）；
//   ② 五个 pref 门——showCardCopy / showCardShare / showCardColor / showCardTag /
//      showCardDelete（默认 true；加标签 / 删除在多选批量条另有入口，复制、本地
//      图片导出与标记颜色没有第二入口）——**只管操作行**，右键菜单始终保留全部功能；
//   ③ trash 模式反向门（v0.9.26）——回收站行按正常卡片渲染后，操作行换成
//      「恢复 / 彻底删除」：加标签 / 再删一次对已删的条目没有意义，复制与本地
//      图片分享保留（正文照常可读）。
//
// feature 字段 = 这个动作归属哪个功能（R1b 锚定：必须是 FEATURES 里的真 id）——
// 本地图片分享声明 card.shareImage；premium plaza.share 仍只保留锁点，不接卡片动作。
import type { JSX } from 'react'
import { copy } from '../../momo/i18n'
import { FEATURES } from '../../momo/core'
import type { MainMode, MomoCaps } from '../store'
import { CARD_COLORS, type CardColor } from '../../momo/types'
import { Icon } from '../shared/icons'
import { CopyButton } from '../card/CopyButton'
import { ShareCardButton } from '../card/ShareCardButton'
import { CardColorButton } from '../card/CardColorButton'
import type { CardActionAnchor } from '../card/actionAnchor'
import { cardButtonAnchor } from '../card/actionAnchor'
import { purgeTrashItem, restoreTrashItem, trashNameOf } from '../card/trashActions'

/** 操作行的渲染上下文（= CardActionsProps 减去 isPinned； props 契约不变） */
export interface CardActionCtx {
  path: string
  content: string
  readOnly: boolean
  showCardCopy: boolean
  showCardTag: boolean
  showCardDelete: boolean
  showCardShare: boolean
  /** 卡片标记颜色按钮（2026-12-07）：关掉后操作行不再出现调色盘 */
  showCardColor: boolean
  /** 当前标记色（空串 = 无标记）；颜色菜单据此打勾 */
  cardColor: CardColor | ''
  /** 分享弹层是否正开着（只影响 share 按钮的 aria-expanded） */
  shareOpen: boolean
  /** 分享落点（弹层由 Card 持有；见 CardActions.tsx 注释） */
  onShare: (anchor: CardActionAnchor, trigger: HTMLButtonElement) => void
  /**
   * 当前模式（v0.9.26 起进 ctx）：trash 模式下操作行换成「恢复 / 彻底删除」，
   * 见文件头第 ④ 种门控。卡片本来就读 mode（算时间戳），顺手带下来即可。
   */
  mode: MainMode
  /** 加标签（单条，见注册表里 addTag 的注释）：第二参 = 那颗按钮相对 `.momo-app`
   *  的落点（free 变体弹层用）。批量那一路不走这里（store 的 toggleTagPicker）。 */
  onTag?: (paths: string[], at?: { x: number; y: number }) => void
  caps: MomoCaps | null
}

export interface CardActionDef {
  id: string
  /** 归属功能（R1b 锚定到 FEATURES） */
  feature: string
  /** 显隐判定（三种门控形状见文件头） */
  visible: (ctx: CardActionCtx) => boolean
  render: (ctx: CardActionCtx) => JSX.Element
}

/** 右键菜单项的渲染上下文（2026-12-07：操作行的全部功能也进菜单——
 *  用户可能在设置里把操作行按钮全关了，右键是第二入口）。 */
export interface CardMenuCtx {
  path: string
  content: string
  isPinned: boolean
  readOnly: boolean
  mode: MainMode
  /** 当前标记色（空串 = 无标记） */
  cardColor: CardColor | ''
  caps: MomoCaps | null
  /** 关菜单（点任意一项后的统一收尾） */
  onClose: () => void
  /** 置顶：切换 + 关菜单（菜单里唯一带状态的项） */
  onPin: () => void
  /** 分享落点：弹层由 Card 持有（右键菜单马上卸载，弹层不能住在菜单里） */
  onShare: (anchor: CardActionAnchor, trigger: HTMLButtonElement) => void
  /** 加标签弹层的落点 */
  onTag: (at: CardActionAnchor) => void
}

export interface CardMenuActionDef {
  id: string
  feature: string
  /** 缺省 = 常驻；只读态的「在编辑器打开」与回收站相关项各用各的门 */
  visible?: (ctx: CardMenuCtx) => boolean
  render: (ctx: CardMenuCtx) => JSX.Element
}

/** 卡片操作行上那颗按钮的落点：换算成「相对 `.momo-app`」的偏移（free 变体弹层用）。
 *  加标签与分享弹层共用这套口径；实现住在 card/actionAnchor.ts，避免注册表与组件循环依赖。 */
const _CARD_ACTIONS = [
  {
    id: 'openInEditor',
    feature: 'notes',
    // 只读态专属：点击正文不跳转，「打开」只由它负责（不受四个开关管）
    visible: (c: CardActionCtx) => c.readOnly,
    render: (c: CardActionCtx) => (
      <button
        className="momo-card-act"
        aria-label={copy.card.openInEditor}
        onClick={(e) => {
          e.stopPropagation()
          c.caps?.openInEditor(c.path)
        }}
      >
        <Icon name="pencil" size={14} />
      </button>
    ),
  },
  {
    id: 'copy',
    feature: 'notes',
    visible: (c: CardActionCtx) => c.showCardCopy,
    render: (c: CardActionCtx) => <CopyButton content={c.content} />,
  },
  {
    id: 'share',
    feature: 'card.shareImage',
    // 本地图片导出是只读能力：readOnly / review / trash 都可分享；preview 与多选态
    // 由 CardMeta 统一收起整行操作，不在这里重复门控。
    visible: (c: CardActionCtx) => c.showCardShare,
    render: (c: CardActionCtx) => <ShareCardButton onOpen={c.onShare} expanded={c.shareOpen} />,
  },
  {
    id: 'color',
    feature: 'notes',
    // 卡片标记色（2026-12-07 用户要求「方便标记一下卡片」）：trash 模式不出——
    // 已删的条目不会再进列表，改颜色没有着落；readOnly 仍可用（与加标签 / 删除
    // 同一口径：只读偏好管的是「点正文不跳编辑器」，不是禁止所有操作）。
    visible: (c: CardActionCtx) => c.showCardColor && c.mode !== 'trash',
    render: (c: CardActionCtx) => <CardColorButton path={c.path} color={c.cardColor} caps={c.caps} />,
  },
  {
    id: 'addTag',
    feature: 'notes',
    // trash 模式不出：回收站的条目不会再进列表，加标签没有着落
    visible: (c: CardActionCtx) => c.showCardTag && c.mode !== 'trash',
    // 落点按「相对 .momo-app」换算后交给 store 的 openTagPicker（与下一颗 mappin
    // 同一路数，共用 buttonAnchor）：单卡弹层因此开在这颗按钮旁边，而不是顶栏
    // 锚点下——按钮在卡片上，锚点在顶栏，隔着半屏（用户报「偶尔距离卡片很远」）。
    render: (c: CardActionCtx) => (
      <button
        className="momo-card-act"
        aria-label={copy.card.editTags}
        onClick={(e) => {
          e.stopPropagation()
          c.onTag?.([c.path], cardButtonAnchor(e.currentTarget))
        }}
      >
        <Icon name="tag" size={14} />
      </button>
    ),
  },
  {
    id: 'trash',
    feature: 'notes',
    // 单卡「删除到回收站」：非 trash 模式才出（回收站里再删一次没有意义，
    // 那一档的操作是下面的 restore / purge 两颗）
    visible: (c: CardActionCtx) => c.showCardDelete && c.mode !== 'trash',
    render: (c: CardActionCtx) => (
      <button
        className="momo-card-act momo-card-act-danger"
        aria-label={copy.common.delete}
        onClick={(e) => {
          e.stopPropagation()
          void c.caps?.trashMany([c.path])?.catch(() => {})
        }}
      >
        <Icon name="trash" size={14} />
      </button>
    ),
  },
  {
    id: 'restore',
    feature: 'notes',
    // 回收站专属：恢复（可逆，无二次确认）。按**回收站文件名**递——entry.path
    // 是回收目录内的路径，name 就是它的 basename（见 trashNameOf）。
    visible: (c: CardActionCtx) => c.mode === 'trash',
    render: (c: CardActionCtx) => (
      <button
        className="momo-card-act"
        aria-label={copy.trash.restore}
        onClick={(e) => {
          e.stopPropagation()
          restoreTrashItem(trashNameOf(c.path))
        }}
      >
        <Icon name="reset" size={14} />
      </button>
    ),
  },
  {
    id: 'purge',
    feature: 'notes',
    // 回收站专属：彻底删除（不可逆，先过二次确认弹窗，见 purgeTrashItem）
    visible: (c: CardActionCtx) => c.mode === 'trash',
    render: (c: CardActionCtx) => (
      <button
        className="momo-card-act momo-card-act-danger"
        aria-label={copy.trash.purge}
        onClick={(e) => {
          e.stopPropagation()
          void purgeTrashItem(trashNameOf(c.path))
        }}
      >
        <Icon name="trash" size={14} />
      </button>
    ),
  },
] as const satisfies readonly CardActionDef[]

const _CARD_MENU_ACTIONS = [
  {
    id: 'pin',
    feature: 'notes',
    // 回顾档如果将来重开右键菜单也不出置顶（BUG-250b 的原裁决：置顶入口留在主列表）
    visible: (c: CardMenuCtx) => c.mode !== 'review',
    render: (c: CardMenuCtx) => (
      <button
        type="button"
        role="menuitem"
        className={'momo-pop-menu-item' + (c.isPinned ? ' momo-pop-menu-item-on' : '')}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={c.onPin}
      >
        <Icon name="pin" size={14} />
        <span>{c.isPinned ? copy.panel.unpin : copy.panel.pin}</span>
      </button>
    ),
  },
  {
    id: 'openInEditor',
    feature: 'notes',
    // 只读态：操作行里那枚铅笔被 showCard* 关掉后，右键菜单是唯一打开入口
    visible: (c: CardMenuCtx) => c.readOnly,
    render: (c: CardMenuCtx) => (
      <button
        type="button"
        role="menuitem"
        className="momo-pop-menu-item"
        onClick={() => {
          c.onClose()
          c.caps?.openInEditor(c.path)
        }}
      >
        <Icon name="pencil" size={14} />
        <span>{copy.card.openInEditor}</span>
      </button>
    ),
  },
  {
    id: 'copy',
    feature: 'notes',
    render: (c: CardMenuCtx) => (
      <button
        type="button"
        role="menuitem"
        className="momo-pop-menu-item"
        onClick={() => {
          c.onClose()
          const p = c.caps?.writeClipboard(c.content)
          void p?.catch(() => {})
        }}
      >
        <Icon name="copy" size={14} />
        <span>{copy.card.copyBody}</span>
      </button>
    ),
  },
  {
    id: 'share',
    feature: 'card.shareImage',
    // 弹层由 Card 持有：ShareCardButton 只报落点，菜单关掉不会带走弹层
    render: (c: CardMenuCtx) => (
      <ShareCardButton variant="menu" onOpen={c.onShare} onPick={c.onClose} />
    ),
  },
  {
    id: 'color',
    feature: 'notes',
    // 六格色块直接铺在菜单里（不再套第二层弹层）：右键菜单本身就是「备用入口」，
    // 再点一次「标记颜色」才能选色等于把入口藏了一层。
    render: (c: CardMenuCtx) => (
      <>
        <hr className="momo-card-menu-sep" />
        <div className="momo-card-menu-colors" role="group" aria-label={copy.card.color.menu}>
          <div className="momo-card-menu-colorhead">
            <div className="momo-pop-seclabel">{copy.card.color.menu}</div>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={c.cardColor === ''}
              className="momo-card-colormenu-none"
              onClick={() => {
                c.onClose()
                const p = c.caps?.setCardColor(c.path, '')
                void p?.catch(() => {})
              }}
            >
              <Icon name="close" size={12} />
              <span>{copy.card.color.none}</span>
            </button>
          </div>
          <div className="momo-card-colormenu-grid">
            {CARD_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                role="menuitemradio"
                aria-checked={c.cardColor === color}
                aria-label={copy.meta.cardColor[color]}
                className={`momo-card-swatch momo-card-swatch-${color}${c.cardColor === color ? ' is-on' : ''}`}
                onClick={() => {
                  c.onClose()
                  const p = c.caps?.setCardColor(c.path, color)
                  void p?.catch(() => {})
                }}
              />
            ))}
          </div>
        </div>
      </>
    ),
  },
  {
    id: 'addTag',
    feature: 'notes',
    visible: (c: CardMenuCtx) => c.mode !== 'trash',
    render: (c: CardMenuCtx) => (
      <button
        type="button"
        role="menuitem"
        className="momo-pop-menu-item"
        onClick={(e) => {
          c.onTag(cardButtonAnchor(e.currentTarget))
          c.onClose()
        }}
      >
        <Icon name="tag" size={14} />
        <span>{copy.card.editTags}</span>
      </button>
    ),
  },
  {
    id: 'trash',
    feature: 'notes',
    visible: (c: CardMenuCtx) => c.mode !== 'trash',
    render: (c: CardMenuCtx) => (
      <>
        <hr className="momo-card-menu-sep" />
        <button
          type="button"
          role="menuitem"
          className="momo-pop-menu-item momo-pop-menu-item-danger"
          onClick={() => {
            c.onClose()
            const p = c.caps?.trashMany([c.path])
            void p?.catch(() => {})
          }}
        >
          <Icon name="trash" size={14} />
          <span>{copy.common.delete}</span>
        </button>
      </>
    ),
  },
] as const satisfies readonly CardMenuActionDef[]

/**
 * 数组顺序即操作行顺序。
 * 列表 / 回顾：pencil（只读态）/ copy / share / color / tag / trash；
 * trash 模式：copy / share + 末尾两颗 restore / purge（其余按 mode 门控收起）。
 */
export const CARD_ACTIONS: readonly CardActionDef[] = _CARD_ACTIONS
/** 右键菜单项：置顶 + 操作行的全部功能（2026-12-07 起不看 showCard* 开关；
 *  premium 广场分享仍只保留锁点） */
export const CARD_MENU_ACTIONS: readonly CardMenuActionDef[] = _CARD_MENU_ACTIONS

// R1b 补齐的 cardAction 半边锚定：注册表条目的 feature 必须是 FEATURES 里的真 id
// （本地分享声明 card.shareImage；premium plaza.share 仍未接插槽；拼错 = 编译不过）。
//
// 两个注册表**各锚一次**（BUG-224）：并成 `A | B` 一个联合时，两边含同一个 feature
// （菜单里的 'notes' 同时也在操作行里）会让那层联合出现重复成员，
// `no-duplicate-type-constituents` 报错；分开锚还各自说得出「是哪张表漏了」。
// `export` 只为消掉「defined but never used」（本仓 eslint 按 `^_` 忽略未用变量，
// 评审平台跑的那份配置没有这条忽略）：导出即「被使用」，拼错 feature id 照旧编译不过。
// 守卫本身一字未动。
type _AssertNever<T extends never> = T
type _ActionFeatureOf<T> = T extends { feature: infer F } ? F : never
type _UnknownActionFeatureOf<T> = Exclude<_ActionFeatureOf<T>, (typeof FEATURES)[number]['id']>
export type _EveryActionFeatureIsReal = _AssertNever<_UnknownActionFeatureOf<(typeof _CARD_ACTIONS)[number]>>
export type _EveryMenuActionFeatureIsReal = _AssertNever<_UnknownActionFeatureOf<(typeof _CARD_MENU_ACTIONS)[number]>>
