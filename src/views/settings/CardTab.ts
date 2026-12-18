import {
  CARD_FONT_SIZE,
  CARD_RADIUS,
  CARD_TITLE_SIZE,
  TITLE_MAX,
  UI_SCALES,
  clampCardFontSize,
  clampCardRadius,
  clampCardTitleSize,
  clampTitleMaxChars,
  sanitizeCardStamp,
  sanitizeTagPosition,
  sanitizeUiScale,
  sanitizeWarmRatio,
  type CardStamp,
  type UiScale,
  type WarmRatio,
} from '../../momo/types'
import { copy } from '../../momo/i18n'
import { actionsMock, metaMock, sizeMock, titleMock } from './mock'
import type { SettingsCtx } from './context'
import { PREFS_DEFAULTS } from './sections'

// ③ 卡片：信息行 / 标题 / 尺寸 / 操作 / 正文预热。
//
// 2026-12-07 从 LookTab 拆出（用户要求「界面外观拆成两个 tab，一个单独配置卡片」：
// 九张卡聚在一页，配置项太多、阅读困难）。**只挪位置**：五张卡的 prefs 键、
// 默认值、恢复默认逻辑与 DOM id 全部沿用原值（id 仍是 `momo-set-look-*`，
// 测试与外部定位不漂移），已配置好的用户零迁移——data.json 一个键都没动。
// 现在 `momo-set-look` 只管语言 / 配色 / 字体 / 头像与名称，本 tab 只管卡片。
//
// 卡序 = 卡片自上而下的解剖面（信息行 → 标题 → 尺寸 → 操作 → 预热），
// 行序 = 该区域在预览里的阅读顺序：改哪一行，眼睛就落在下面同一块预览上
// （2026-10-02「一个 mock 展示一个区域的配置效果」）。

/** 连续偏好的钳制（键与 clamp 一一对应，加偏好时两边都要添） */
const SLIDER_CLAMP = {
  cardFontSize: clampCardFontSize,
  cardTitleSize: clampCardTitleSize,
  cardRadius: clampCardRadius,
  titleMaxChars: clampTitleMaxChars,
} as const
type SliderKey = keyof typeof SLIDER_CLAMP

/** 哪几根滑杆的读数带 px（标题字数上限论「字」；单位串在字典里，lint:copy 会查） */
const SLIDER_PX: Record<SliderKey, boolean> = {
  cardFontSize: true,
  cardTitleSize: true,
  cardRadius: true,
  titleMaxChars: false,
}

/**
 * 连续值的微调行（正文字号 / 标题字号 / 卡片圆角 / 标题字数上限，v0.9.12 起都是
 * 滑杆）：轨道 + 右侧当前值与单位。`clamp` 在 set 侧再过一遍——滑杆的 min/max
 * 只约束这一条轨道，data.json 里被手改成 999 的值要靠它收口（与侧栏宽度同一套做法）。
 *
 * `field.desc` 可以是**函数**（按当前值生成一句话）：比如「短首行作为标题」的说明
 * 要报「首行 ≤N 字」——N 就是这根滑杆当前的值。函数的话，拖动时那一行跟着重写，
 * 不然用户看着「≤32 字」 debug 一根指向 60 的滑杆（读数是实时的，说明却是旧的）。
 */
function buildSliderRow(
  ctx: SettingsCtx,
  card: HTMLElement,
  key: SliderKey,
  field: { name: string; desc: string | ((v: number) => string) },
  range: { min: number; max: number; step: number },
): void {
  const unit = SLIDER_PX[key] ? copy.settingsPage.look.sliderUnit.px : copy.settingsPage.look.sliderUnit.chars
  const ctrl = ctx.row(card, field.name, typeof field.desc === 'string' ? field.desc : field.desc(ctx.service.data.prefs[key]))
  const slider = ctx.field.buildSlider(
    range.min,
    range.max,
    range.step,
    () => ctx.service.data.prefs[key],
    (v) => ctx.setPrefLive({ [key]: SLIDER_CLAMP[key](v) }),
    (v) => `${v} ${unit}`,
  )
  const descOf = typeof field.desc === 'string' ? null : field.desc
  if (descOf) {
    // buildSlider 的 input 监听先跑（它负责 set + 自己的读数），这一枚后跑：
    // 读到的是刚落盘的值，说明与滑杆不会一旧一新。
    const descEl = ctrl.parentElement?.querySelector('.momo-set-desc')
    slider.querySelector('input')?.addEventListener('input', () => {
      if (descEl) descEl.textContent = descOf(ctx.service.data.prefs[key])
    })
  }
  ctrl.append(slider)
}

/** 卡片间距仍是三档：档位名是文案，取字典里的 scale */
function buildScaleRow(
  ctx: SettingsCtx,
  card: HTMLElement,
  field: { name: string; desc: string },
  labels: Record<UiScale, string>,
): void {
  ctx.row(card, field.name, field.desc).append(
    ctx.field.segmented<UiScale>(
      UI_SCALES.map((s) => ({ value: s, label: labels[s] })),
      () => ctx.service.data.prefs.cardGap,
      (v) => ctx.setPref({ cardGap: sanitizeUiScale(v) }),
    ),
  )
}

export function buildCardTab(ctx: SettingsCtx): void {
  const lk = copy.settingsPage.look
  // 本 tab 各卡的默认值都从这把取（唯一真源，不另抄一份）
  const D = PREFS_DEFAULTS

  // ======================= ⑤ 卡片信息行 =======================
  // 卡片最上面那一行：时间粒度 / 字数 / #标签排哪一行。三行的落点都在下面那块
  // 预览的**同一段**里——标签拨到「卡片底部」时，预览里底部那一行也是跟着亮的
  // 那一块（mock.ts 把两者算作同一个 focus 区域）。
  // 恢复默认只收这三行：原来它与字号 / 圆角 / 间距共用一颗，想退回时间粒度得把
  // 另外三行一起赔进去。
  const cMeta = ctx.card('momo-set-card', 'momo-set-look-meta', lk.cards.meta.title, lk.cards.meta.desc, {
    onReset: () => {
      ctx.setPref({
        cardStamp: D.cardStamp,
        showCharCount: D.showCharCount,
        tagPosition: D.tagPosition,
      })
      ctx.rerender()
    },
  })

  // 卡内三行的行说明整句移除（2026-10-11 用户要求「去掉这段文字」：卡片时间显示 /
  // 显示字数 / 标签位置）——行名 + 段内档位已经把「哪个开关、带哪一档」说完，改哪
  // 一行眼睛落在卡片预览里对应的那枚 chip 或那个时刻上。row() 对空 desc 不建 <p>
  // （head-main 是 flex-column + gap，留空元素就是白留条缝）。
  ctx.row(cMeta, lk.cardStamp.name, '').append(
    ctx.field.segmented<CardStamp>(
      [
        { value: 'auto', label: lk.cardStamp.auto },
        { value: 'day', label: lk.cardStamp.day },
        { value: 'full', label: lk.cardStamp.full },
      ],
      () => ctx.service.data.prefs.cardStamp,
      (v) => ctx.setPref({ cardStamp: sanitizeCardStamp(v) }),
    ),
  )

  ctx.row(cMeta, lk.showCharCount.name, '').append(
    ctx.field.buildSwitch(
      () => ctx.service.data.prefs.showCharCount,
      (v) => ctx.setPref({ showCharCount: v }),
    ),
  )

  // 正常 #标签 的位置（v0.9.22 起只管 tagPosition）
  ctx.row(cMeta, lk.tagPosition.name, '').append(
    ctx.field.segmented(
      [
        { value: 'meta' as const, label: lk.tagPosition.meta },
        { value: 'bottom' as const, label: lk.tagPosition.bottom },
      ],
      () => ctx.service.data.prefs.tagPosition,
      (v) => ctx.setPref({ tagPosition: sanitizeTagPosition(v) }),
    ),
  )

  // 预览：同一张卡，只有信息行那一段是亮的（标签排到底部时，底部那一行一起亮）
  cMeta.append(metaMock(ctx))

  // ======================= ⑥ 卡片标题 =======================
  // 「短首行作为标题」三件套：开关 + 字数上限 + 标题字号。三行说的是同一件事——
  // 这个开关开着时，首行多短才升格、升格后多大。上限与字号排在小开关**下面**
  // 而不是并到「尺寸」卡的字号里去：它们只在开关开着时才有东西可缩，跟着开关
  // 才找得到（摆在别处，关着开关的人根本不知道它们在等什么）。
  const cTitle = ctx.card('momo-set-card', 'momo-set-look-title', lk.cards.title.title, lk.cards.title.desc, {
    onReset: () => {
      ctx.setPref({
        titleFromFirstLine: D.titleFromFirstLine,
        titleMaxChars: D.titleMaxChars,
        cardTitleSize: D.cardTitleSize,
      })
      ctx.rerender()
    },
  })

  // 说明里**不写数字**（上限可配，写死一个数只会变成假的）：数字住下面那行的
  // 实时读数里，两边各说各的才不会一旧一新。2026-10-11 用户要求「去掉这段文字」
  // 里的那句「多短算短看『标题字数上限』」也一并删了——指路指到同一张卡的下一行，
  // 而那个滑杆就在眼前。
  ctx.row(cTitle, lk.titleFromFirstLine.name, lk.titleFromFirstLine.desc).append(
    ctx.field.buildSwitch(
      () => ctx.service.data.prefs.titleFromFirstLine,
      (v) => ctx.setPref({ titleFromFirstLine: v }),
    ),
  )

  // 「短首行作为标题」的字数上限（v0.9.12 用户要求「允许自定义字数」；此前写死 32）
  // 与标题字号（同年用户要求「这个标题字号大小的选项」）。
  // 拖动即重切标题：Card 的 memo 依赖里有 titleMaxChars（回顾档那颗就是这张 Card，
  // 2026-10-13 起），store 一改就重新 split，不用重建整页。
  buildSliderRow(ctx, cTitle, 'titleMaxChars', lk.titleMaxChars, TITLE_MAX)
  buildSliderRow(ctx, cTitle, 'cardTitleSize', lk.cardTitleSize, CARD_TITLE_SIZE)

  // 预览：标题那一行亮着，拖字号滑杆它实时变大变小
  cTitle.append(titleMock(ctx))

  // ======================= ⑦ 卡片尺寸 =======================
  // 正文多大、卡片多圆、两张之间留多少空——都是整张卡的形状，与「卡上写什么」
  // 无关，所以单独一张。间距仍是三档（紧凑 / 标准 / 宽松是名字不是尺寸，且它一次
  // 影响四种密度的卡片流）；字号与圆角 v0.9.12 起是滑杆（用户反馈「最好是拖拽的」：
  // 三档里总有一档嫌大、一档嫌小）。滑杆的 live 落盘与侧栏宽度同一档
  // （setPrefLive：每帧合并、persist 兜底，不刷全库）。
  const cSize = ctx.card('momo-set-card', 'momo-set-look-size', lk.cards.size.title, lk.cards.size.desc, {
    onReset: () => {
      ctx.setPref({
        cardFontSize: D.cardFontSize,
        cardRadius: D.cardRadius,
        cardGap: D.cardGap,
      })
      ctx.rerender()
    },
  })
  buildSliderRow(ctx, cSize, 'cardFontSize', lk.cardFontSize, CARD_FONT_SIZE)
  buildSliderRow(ctx, cSize, 'cardRadius', lk.cardRadius, CARD_RADIUS)
  buildScaleRow(ctx, cSize, lk.cardGap, lk.cardGap.scale)

  // 预览：两张挨在一起的卡——间距只有两张挨在一起才看得出来，字号与圆角也一起显形
  cSize.append(sizeMock(ctx))

  // ======================= ⑧ 卡片操作 =======================
  // 悬停卡片时右上角那排按钮出谁不出谁（v0.9.22，用户要求「加标签、复制正文、
  // 删除都可以在配置页面开启和关闭」；分享同样只在本机导出图片；2026-12-07 加
  // 「标记颜色」）+ 只读浏览。六行说的是同一块区域：操作行。恢复默认 = 回到
  // 「非只读 / 五枚按钮全开」。卡头说明已按用户要求整句移除（2026-10-09）：原先
  // 那句复述「悬停时右上角出现哪几枚按钮、只读浏览的样子」，行名加预览自己就说清了。
  // card() 对空 desc 不建 <p>。
  const cActions = ctx.card('momo-set-card', 'momo-set-look-actions', lk.cards.actions.title, '', {
    onReset: () => {
      ctx.setPref({
        readOnly: D.readOnly,
        showCardCopy: D.showCardCopy,
        showCardTag: D.showCardTag,
        showCardDelete: D.showCardDelete,
        showCardShare: D.showCardShare,
        showCardColor: D.showCardColor,
      })
      ctx.rerender()
    },
  })

  // 只读浏览排在操作行四枚**之前**是刻意的（v0.9.22 起的那条规矩）——只读态那枚
  // 「在 Obsidian 中打开」不受下面四个开关管（readOnly 开启后它是唯一打开入口），
  // 两段开关摆一起容易让人以为铅笔也能关。
  ctx.row(cActions, lk.readOnly.name, lk.readOnly.desc).append(
    ctx.field.buildSwitch(
      () => ctx.service.data.prefs.readOnly,
      (v) => ctx.setPref({ readOnly: v }),
    ),
  )

  // ---- 右上角操作按钮的显隐：四枚一排开关。行说明已按用户要求整句移除
  // （2026-10-09）：原先写「关掉后的替代入口」（加标签 / 删除有多选批量条；复制
  // 与本地图片分享没有，只能去文件里手动选），行名已经说出是哪一枚。row() 对空 desc 不建 <p>。
  ctx.row(cActions, lk.showCardCopy.name, '').append(
    ctx.field.buildSwitch(
      () => ctx.service.data.prefs.showCardCopy,
      (v) => ctx.setPref({ showCardCopy: v }),
    ),
  )
  ctx.row(cActions, lk.showCardShare.name, '').append(
    ctx.field.buildSwitch(
      () => ctx.service.data.prefs.showCardShare,
      (v) => ctx.setPref({ showCardShare: v }),
    ),
  )
  ctx.row(cActions, lk.showCardColor.name, '').append(
    ctx.field.buildSwitch(
      () => ctx.service.data.prefs.showCardColor,
      (v) => ctx.setPref({ showCardColor: v }),
    ),
  )
  ctx.row(cActions, lk.showCardTag.name, '').append(
    ctx.field.buildSwitch(
      () => ctx.service.data.prefs.showCardTag,
      (v) => ctx.setPref({ showCardTag: v }),
    ),
  )
  ctx.row(cActions, lk.showCardDelete.name, '').append(
    ctx.field.buildSwitch(
      () => ctx.service.data.prefs.showCardDelete,
      (v) => ctx.setPref({ showCardDelete: v }),
    ),
  )

  // 预览：同一张卡，只有右上角那排按钮是亮的——关掉哪一档，那一枚连同它的位置一起
  // 消失；开着只读时卡片下面多一句「点正文不打开 Obsidian」的提示。
  cActions.append(actionsMock(ctx))

  // ======================= ⑨ 正文预热 =======================
  // 正文预热比例（v0.9.14 用户要求可配）：悬停顶栏视图分段时提前渲染可见列表前
  // 这么多比例的正文。换算口径在 momo/types 的 warmRatioValue。
  // 这张卡刻意**不配**「恢复默认」：只有一行四档分段，默认档写在说明里（「默认一半」），
  // 拨回去是一步的事。
  // 也刻意**不配**预览（2026-10-06 用户要求「正文预热，不需要显示 preview」）：
  // preview 里那一块画的是悬停那一下的渲染节奏（正文切一刀 + 一根切点线），而这个
  // 动作在设置页里复现不了；四档档位名已经把「预热多少」说清了。连带删除
  // mock.ts 的 warmMock、字典 mock.warm 与 CSS .momo-set-mock-warm*。
  const cWarm = ctx.card('momo-set-card', 'momo-set-look-warm', lk.cards.warm.title, lk.cards.warm.desc)
  ctx.row(cWarm, lk.warmRatio.name, lk.warmRatio.desc).append(
    ctx.field.segmented<WarmRatio>(
      [
        { value: 'off', label: lk.warmRatio.options.off },
        { value: 'quarter', label: lk.warmRatio.options.quarter },
        { value: 'half', label: lk.warmRatio.options.half },
        { value: 'full', label: lk.warmRatio.options.full },
      ],
      () => ctx.service.data.prefs.warmRatio,
      (v) => ctx.setPref({ warmRatio: sanitizeWarmRatio(v) }),
    ),
  )
}
