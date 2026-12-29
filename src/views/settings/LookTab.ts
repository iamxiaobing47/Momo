import {
  BRAND_ICONS,
  BRAND_ICON_EXTS,
  BRAND_ICON_MAX,
  BRAND_ICONS_MAX,
  BRAND_NAME_MAX,
  FONT_ROLES,
  fontRoleValue,
  COLOR_SCHEMES,
  DEFAULT_BRAND_NAME,
  LANG_PREFS,
  sanitizeBrandIcon,
  sanitizeBrandName,
  sanitizeColorScheme,
  sanitizeFontPref,
  sanitizeLangPref,
  type BrandIcon,
  type LangPref,
  type MomoData,
} from '../../momo/types'
import { FONT_PACKS, fontPackBytes, type FontPack } from '../../momo/fonts/pack'
import { copy, LANG_NAMES, getLocale, resolveLocale, setLocale } from '../../momo/i18n'
import type { BrandIconScan } from '../../momo/service'
import { getLanguage } from 'obsidian'
import {
  syncFontStyle,
  fontRoleCss,
  fontPackRegistered,
  registerFontFaces,
} from '../../ui/shared/fontStyle'
import { openConfirmModal } from '../caps'
import { arrowNav, iconSvg, h } from './dom'
import type { SettingsCtx } from './context'
import { PREFS_DEFAULTS } from './sections'
import { createFontPackState, type FontPackState } from './fontPackState'
import { buildIconConfigCard } from './IconCard'

// ② 界面外观：语言 / 配色 / 字体 / 左上角图标与名称。
// 2026-12-07 按用户要求把「卡片」拆成独立 tab（`momo-set-card`，见 CardTab.ts）：
// 原先九张卡聚在这一页，配置项太多、阅读困难。**只挪位置**——五张卡片卡的 prefs
// 键、默认值、恢复默认逻辑与 DOM id 全部沿用原值（id 仍是 `momo-set-look-*`，
// 测试与外部定位不漂移），已配置好的用户零迁移，data.json 一个键都没动。
// 剩下四张卡各自是一块独立的视觉选择，都不配预览：语言 / 配色 / 字体本身就是
// 所见即所得，头像与名称那两行指的就是侧栏左上角那一角本身。
// （v0.9.1 的「Ribbon 图标」一行已随 Ribbon 自定义能力整块移除：用户反馈
//  「Ribbon图标 -- 去掉」，上传图片的能力搬到下面的「左上角图标」——
//  侧栏那枚 30px 的 mark 才是插件自己的脸，功能区那枚归 Obsidian 管。
//  v0.9.11：「自定义 CSS」输入框整块移除，换成「自建配色」——调色板自建、
//  可建多套；v0.9.16 自建配色又整块移出设置页、转入 roadmap
//  （docs/requirements/roadmap.md §界面外观，用户裁决「后续的开发内容」），
//  配色方案回到只列内置；同轮新增「字体」卡：系统字体与卡片字体分开配。
//  v0.9.33：原来的「排版与间距」（5 行）与「卡片行为」（12 行）两张卡拆成五张
//  区域卡——12 行那张的预览吊在 800px 之外，改第 3 行时根本看不见下面那块预览。
//  2026-12-07：那五张区域卡连同预览整块搬到 CardTab。）

/**
 * 字体选择行（v0.9.16；v1.0.0 起改用 Obsidian 字体角色；2026-10-13 起加开源字体包
 * 格子）：**字体格子**，面板字体与卡片字体各一行。
 *
 * 格子即预览——每个格子里的样字用**那套字体**画（角色格用宿主变量
 * --font-monospace，直接反映 Obsidian 当前的字体设置），选字靠眼睛不靠
 * 名字；「默认」格子用继承的字体，代表「不注入变量」。这与配色方案卡、图标格子同一形制。
 *
 * v1.0.0：四套内置开源字体（随插件分发 ~70MB）退役，改为直接引用 **Obsidian 自己
 * 提供的字体**（用户在 Obsidian「外观」里配的界面 / 正文 / 等宽三档）。
 *
 * 2026-10-13（用户要求「下载一些开源字体放到 GitHub Release，提供字体卡片」）：
 * 内置字体以**按需下载**复活——每行末尾多出四张字体包格子（霞鹩文楷 / 思源黑体 /
 * 思源宋体 / JetBrains Mono）。格子三态：
 *   · 已下载——样字用那套字体画，点击即选中（与角色格同一条路：偏好值 = 家族名，
 *     落在既有的第三段取值空间，sanitizeFontPref 原样放行）；
 *   · 未下载——虚线格 + 大小标注（`≈17.8 MB`），点击先弹确认框（报名字与大小），
 *     用户确认才从本仓 release 逐件下载（这是插件白名单里的第二处联网，与星球
 *     资源包同一套闸：sfnt 魔数 + 登记字节数），完成后注册 FontFace 并自动选中；
 *   · 下载中——同一格报进度（`正在下载 1/2…`），一次只下一套。
 *
 * 自定义系统字体名输入框已于 2026-10-06 移除（用户要求「移除自定义字体」）；界面 /
 * 正文两个角色格 2026-10-13 移除（用户要求「系统字体和卡片字体，就提供默认和等宽
 * 字体两种」）——格子随 `FONT_ROLES` 收编，本函数不用改代码。**移除的盘上旧值
 * 都继续被读取**：sanitizeFontPref 仍放行系统字体名，也仍放行退役角色
 * `obsidian:interface` / `obsidian:text`（白名单 `READABLE_FONT_ROLES`，
 * fontStyle 的 ROLE_CSS 照样解析）——老 data.json 不被打回默认，只是界面上不再有
 * 输入入口：旧值不等于任何格子，表现为一行里没有格子亮，roving tabindex 落回
 * 「默认」格（BUG-82c 的兜底），点任一格即换成新选择。
 */
/**
 * 字体槽位落库的**唯一出口**：落盘 + 重注四类宿主上的字体变量（BUG-119b）。
 * 变量是写在宿主**内联样式**上的（旧实现是 head 里那份全局 `<style>`，2026-10-13
 * 按 Obsidian 评审口径改成 `setCssProps`，见 BUG-217）——所以这里除了记下新值，
 * 还要把值穿给当前在文档里的每个宿主；格子点击与卡头「恢复默认」都走这里，
 * 旧实现只有格子点击调了 syncFontStyle，面板关着时恢复默认后整页仍是旧字体。
 */
function applyFonts(ctx: SettingsCtx, patch: { uiFont?: string; cardFont?: string }): void {
  ctx.setPref(patch)
  const p = ctx.service.data.prefs
  syncFontStyle({ uiFont: p.uiFont, cardFont: p.cardFont })
}

function buildFontRow(
  ctx: SettingsCtx,
  card: HTMLElement,
  slot: 'uiFont' | 'cardFont',
  packs: FontPackState,
): void {
  const f = copy.settingsPage.look.fonts
  const field = slot === 'uiFont' ? f.uiFont : f.cardFont
  const ctrl = ctx.row(card, field.name, field.desc, { wide: true })
  const prefs = (): MomoData['prefs'] => ctx.service.data.prefs

  /** 取值 → 界面（落盘 + head 变量 + 重绘）。sanitize 在这条路上再过一遍 */
  const apply = (value: string): void => {
    applyFonts(ctx, { [slot]: sanitizeFontPref(value) })
    paint()
  }

  const wrap = h('div', 'momo-set-font')
  const grid = h('div', 'momo-set-font-grid')
  grid.setAttribute('role', 'radiogroup')
  grid.setAttribute('aria-label', field.name)

  /** 一格：样字用那格自己的字体画（默认格继承当前字体），名字放样字下面。
   *  `css` 是一段**现成的 font-family 值**（角色格给宿主变量，默认格给 null）。 */
  interface Tile {
    el: HTMLButtonElement
    value: string
    /** 字体包格：未下载时点击走「确认 → 下载」而不是直接选中 */
    pack?: FontPack
    /** 未下载格的大小 / 进度注记（`.momo-set-font-size`，下载中改写它） */
    size?: HTMLSpanElement
  }
  const tiles: Tile[] = []
  const buildTile = (value: string, label: string, css: string | null): void => {
    const tile = h('button', 'momo-set-font-tile')
    tile.type = 'button'
    tile.setAttribute('role', 'radio')
    tile.setAttribute('aria-label', label)
    const sample = h('span', 'momo-set-font-sample', f.sample)
    if (css) sample.style.fontFamily = css
    tile.append(sample, h('span', 'momo-set-font-name', label))
    tile.addEventListener('click', () => apply(value))
    tiles.push({ el: tile, value })
    grid.append(tile)
  }
  buildTile('', f.defaultTile, null)
  for (const role of FONT_ROLES) {
    buildTile(fontRoleValue(role), copy.meta.fontRole[role], fontRoleCss(role))
  }

  // ---- 开源字体包格子（2026-10-13）：已下载即选、未下载先问后下 ----
  // 装的包实时反映到格子上（异步：装没装是读盘判的，进页面时才知道）。观感全部
  // 从**两行共享**的那份态派生（2026-10-14：一行里下载完，另一行不许还挂着
  // 「未下载」虚线与大小标注——那正是用户报的「卡片字体里还要重复下载」）。
  for (const pack of FONT_PACKS) {
    const name = copy.meta.fontPack[pack.id]
    const tile = h('button', 'momo-set-font-tile')
    tile.type = 'button'
    tile.setAttribute('role', 'radio')
    tile.setAttribute('aria-label', name)
    // 未下载时样字画不出来（字体还不在文档里）：先按继承字体画，等下载完成
    // 注册 FontFace 后同一枚 span 自然换成那套字（font-family 在下面按态设置）。
    const sample = h('span', 'momo-set-font-sample', f.sample)
    const size = h('span', 'momo-set-font-size')
    size.append(iconSvg('arrow-down', 11), h('span', 'momo-set-font-size-text', f.packSize(fontPackBytes(pack.id))))
    tile.append(sample, h('span', 'momo-set-font-name', name), size)
    const entry: Tile = { el: tile, value: pack.files[0].family, pack, size }
    tile.addEventListener('click', () => void onPackClick(pack))
    tiles.push(entry)
    grid.append(tile)
  }

  /** 大小行的文字（只动文字节点，图标留着） */
  const sizeText = (pack: FontPack, text: string): void => {
    const t = tiles.find((x) => x.pack?.id === pack.id)
    const el = t?.size?.querySelector<HTMLElement>('.momo-set-font-size-text')
    if (el) el.textContent = text
  }

  /** 一个包的格子按共享态重画：已下载（样字穿那套字 + 大小行收起）/ 下载中
   *  （虚线 + 进度）/ 未下载（虚线 + 大小）。 */
  const paintPack = (pack: FontPack): void => {
    const t = tiles.find((x) => x.pack?.id === pack.id)
    if (!t) return
    const on = packs.has(pack.id)
    const busy = packs.busy() === pack.id
    t.el.classList.toggle('is-pending', !on && !busy)
    t.el.classList.toggle('is-busy', busy)
    t.size?.classList.toggle('is-hidden', on)
    if (on) {
      const sample = t.el.querySelector<HTMLElement>('.momo-set-font-sample')
      if (sample) sample.style.fontFamily = `"${pack.files[0].family}"`
    }
    sizeText(pack, busy ? f.downloading(0, pack.files.length) : f.packSize(fontPackBytes(pack.id)))
  }
  const paintPacks = (): void => {
    for (const pack of FONT_PACKS) paintPack(pack)
  }

  /** 字体包格的点击：已下载 → 直接选中；未下载 → 确认框 → 下载 → 注册 → 选中 */
  const onPackClick = async (pack: FontPack): Promise<void> => {
    // 「一次只走一套」是**全局**纪律（两行共用那个占位）：另一行正开着确认框 /
    // 正在下时，点任何一套都不该再起一个流程——各起一个就是同样的字节下两遍
    if (packs.active() !== null) return
    if (packs.has(pack.id)) {
      apply(pack.files[0].family)
      // 换个 Obsidian 会话后注册记忆是空的（模块级）：补注册一次，样字与面板才真
      // 用那套字。已注册过就不读盘——一套 ttf 十几到二十几 MB，不重复读
      if (!fontPackRegistered(pack.files[0].family)) {
        void (async () => {
          try {
            await registerFontFaces(await ctx.service.readFontPackFiles(pack.id))
          } catch {
            // 缺件 / 读盘失败：偏好照常选中，字体栈逐级回落
          }
        })()
      }
      return
    }
    // 占位从点格子这一刻就开始（确认框还开着）：这期间另一行点同一套，直接不理
    packs.begin(pack.id)
    const ok = await openConfirmModal(
      ctx.service.app,
      {
        message: f.downloadConfirm({
          name: copy.meta.fontPack[pack.id],
          size: f.packSize(fontPackBytes(pack.id)),
        }),
        confirmText: f.download,
      },
      ctx.service.data.prefs.colorScheme,
    )
    if (!ok) {
      packs.settle(pack.id, false)
      return
    }
    packs.downloading(pack.id)
    const res = await ctx.service.downloadFontPack(pack.id, (done, total) => {
      sizeText(pack, f.downloading(done, total))
    })
    if (!res.ok) {
      // 失败：两行的格子都退回未下载态，下载那一行的大小行换成一句人话（不弹窗——
      // 用户在设置页看着这一行，就地报比 Notice 更近）
      packs.settle(pack.id, false)
      sizeText(pack, f.downloadFailed(res.failed.length, pack.files.length))
      return
    }
    // 下载成功：先把字节注册成 FontFace（样字与面板立刻能用那套字），再选中
    try {
      await registerFontFaces(await ctx.service.readFontPackFiles(pack.id))
    } catch {
      // 注册失败（字节不被内核接受）：偏好照常选中，字体栈逐级回落——下一次
      // 打开设置页 / 面板挂载还会再试（注册记忆按 family@weight 幂等）
    }
    // 广播：另一行同一个包的格子当场换成已下载态（观感全从共享态派生）
    packs.settle(pack.id, true)
    apply(pack.files[0].family)
  }

  const paint = (): void => {
    const value = prefs()[slot]
    for (const t of tiles) {
      const on = t.value === value
      t.el.classList.toggle('is-on', on)
      t.el.setAttribute('aria-checked', String(on))
      // roving tabindex：Tab 进组落在选中格，方向键在格间走（见 arrowNav）。
      // BUG-82c：一格都没选中（自定义系统字体名 ≠ 任何 tile 值）时旧实现全组
      // tabIndex 全为 -1——radiogroup 内零可聚焦元素，键盘用户一旦用了系统字体
      // 就再也回不到「默认 / 内置四字体」的格子。兜底把「默认」格设为 0。
      const isFallback = !tiles.some((t) => t.value === value)
      t.el.tabIndex = on || (isFallback && t.value === '') ? 0 : -1
    }
  }

  wrap.append(grid)
  ctrl.append(wrap)
  paint()
  // 读盘未落地前先按「未下载」画（虚线 + 大小），落地后由下面的订阅换成真状态
  paintPacks()
  // 共享态：开页读一次盘（两行合并成一次读盘，同一份快照），之后任何一行下载
  // 成功 / 失败都会广播到这里重画。退订随共享态一起寿终——重建 = 新造一份态、
  // 重新读盘（旧订阅连旧 DOM 一起被回收），所以这里不攥退订函数
  packs.subscribe(paintPacks)
  void packs.status()
  // radio 的箭头即选择：与配色方案卡 / 图标格子同一套键盘语言（WAI-ARIA 自动激活）
  arrowNav(grid, '.momo-set-font-tile', (el) => el.click())
}

/**
 * 左上角图标行（v0.9.3 重做 · v0.9.12 多图重做 · 2026-10-14 自动识别 + 去重重做）：
 * **形状格子 + 图片格子 + 上传格子**——八枚预设形状（icons.tsx 白名单）一格，
 * `icons/` 文件夹里识别到的每枚图标一格（点哪张用哪张，每格角上一枚 × 移除），
 * 最后一格上传新图（上限 BRAND_ICONS_MAX 枚）。
 *
 * 为什么不再是原生 `<select>`：下拉把八个形状压成一行文字，选中了什么全靠
 * 猜；而且它与本页其它选择 UI（分段 / 开关卡）不同语言，是「每个选择 UI 都很丑」
 * 里最刺眼的一个。现在与配色方案同一形制：格子即预览，选中即所见。
 *
 * 上传走**隐藏的 file input**（不引 electron 的原生对话框）：Obsidian 桌面与
 * 移动端都弹得出来，读到的 File 用 arrayBuffer() 交给 service.saveBrandIconImage
 * 落 `<root>/icons/`，data.json 里只留路径（跟着 vault 同步、重装不丢）。
 *
 * v0.9.12 之前这里只有「一张自定义图盖过形状」：换图 = 覆盖写同一个文件，点任一
 * 形状 = 清掉 pref。用户传了图再点别的形状，那张图就找不回来了——「上传图片后，
 * 如果点击其他图标，图片就消失了，这个不好」。现在三件事分开：
 *   · 每张上传的图是**独立文件**（时间戳命名，见 service.saveBrandIconImage），
 *     `prefs.brandIconImages` 记清单、`brandIconImage` 记当前生效那一张；
 *   · 点形状只是把生效位切回形状，**清单不动**——想换回来点那张图的格子即可；
 *   · 移除走格子角上的 ×：文件一并删，删的是当前生效那张时回退到清单里最新的
 *     一张（没有就回形状）。**恢复默认同样不动清单**（BUG-88）：上传的图是 vault
 *     里的用户文件，清掉引用之后界面上再无入口把它们加回来，等于替用户删了图标。
 *
 * 2026-10-14 用户要求「左上角图标，应该自动识别 icons 文件夹里的图标，并且对重复
 * 内容的图标自动去重」——图片格子的真源从 `prefs.brandIconImages`（上传时登记的
 * 快照）换成 **service.scanBrandIconImages() 的盘上扫描**：
 *   · 识别：目录里扩展名合法的文件都出一格，不再问登记没有——另一个设备同步来的、
 *     用户自己拷进 icons/ 的图，打开设置页就看得见、点得了；
 *   · 去重：逐份读字节算指纹，内容相同的多份文件只留一格（当前生效那张优先当
 *     代表），格区下方一行小字报「识别到几枚、几个重复文件已合并」——不然 4 个
 *     同内容文件合出 1 格，用户会以为识别坏了；
 *   · × 移除的是**这枚图标的所有副本**（service 里按字节相同一并删）：只删代表的
 *     话，下一次扫描会从副本里把它认回来（BUG-80d「说删了其实还在」的同款反馈）；
 *   · 上传上限按**去重后**的枚数算（同内容传八遍也只是一枚），满额的「先移除一张」
 *     指的就是格区里看得见的那些格。
 * 登记清单退化成排序提示（登记过的排前）与旧 root 删除闸的一份子，行为不变。
 *
 * 2026-10-09 用户四条：「去掉这段文字」×2——行说明（复述控件）与格区下方那条
 * keepNote 注记（裁决没变，只是不再占屏幕上的一行）整句移除；「去掉预览」——卡尾
 * 那块侧栏左上角缩略整块移除（见 buildLookTab ④ 的注释）；「danpen/icons/….jpg」
 * 那行盘上路径（自定义生效时的状态行）整行移除——每张格子的 title 已有全路径。
 * 同轮按用户「外层容器更大一点」把格子从 36×36 / 3 列放大到 40×40 / 5 列
 * （5×40 + 4×8 = 232px，仍收在 260px 控件列内）：8 枚形状 + 上传格从三层缩成一屏两行。
 */
function buildIconRow(ctx: SettingsCtx, card: HTMLElement): void {
  const bi = copy.settingsPage.look.brandIcon
  const up = copy.settingsPage.look.brandIconUpload
  // 行说明已于 2026-10-09 按用户要求「去掉这段文字」整句移除：点一枚形状就是切换本身、
  // 上传走末尾那颗上传格，那句话是复述控件；格式 / 体积 / 张数留在 note 补充行里。
  const ctrl = ctx.row(card, bi.name, '', {
    note: up.formats({ maxMB: BRAND_ICON_MAX / 1_000_000, max: BRAND_ICONS_MAX }),
  })
  const wrap = h('div', 'momo-set-icons')
  const grid = h('div', 'momo-set-icons-grid')
  grid.setAttribute('role', 'radiogroup')
  grid.setAttribute('aria-label', bi.name)
  const err = h('div', 'momo-set-icons-err')
  // BUG-217：默认隐藏由 CSS 给（`.momo-set-icons-err { display: none }` +
  // `.is-on { display: block }`），不再写内联 display——那是 Obsidian 评审的
  // no-static-styles-assignment。
  // 自动识别 + 去重的一行反馈（2026-10-14）：「识别到几枚图标、几个重复文件已合并」。
  // 同一套显隐打法（.momo-set-icons-scan，空结果不占行）。没有它，4 个同内容文件
  // 合并出 1 格时用户无从判断是识别坏了还是去重生效了。
  const scan = h('div', 'momo-set-icons-scan')
  const file = h('input', 'momo-set-icons-file')
  file.type = 'file'
  file.accept = BRAND_ICON_EXTS.map((ext) => `.${ext}`).join(',')

  const showErr = (msg: string): void => {
    err.textContent = msg
    err.classList.toggle('is-on', msg !== '')
  }
  const prefs = (): MomoData['prefs'] => ctx.service.data.prefs

  /** 盘上去重后的图标枚数（上传上限按它算）。扫描未回填前先按登记清单长度估——
   *  开页到扫描回来只有几十毫秒，那之间点上传格按旧口径放行，扫描一到就纠正。 */
  let uniqueCount = prefs().brandIconImages.length
  const atMax = (): boolean => uniqueCount >= BRAND_ICONS_MAX

  /** 预设格子：id 同时是 ui/icons PATHS 的键（同一语义 = 同一形状） */
  const presetTiles: Array<{ el: HTMLButtonElement; glyph: HTMLElement; id: BrandIcon }> = []
  for (const opt of BRAND_ICONS) {
    const tile = h('button', 'momo-set-icon')
    tile.type = 'button'
    tile.setAttribute('role', 'radio')
    const glyph = h('span', 'momo-set-icon-glyph')
    glyph.append(iconSvg(opt.id, 20))
    // 格子只有 40×40，名字放进去会挤掉形状；名字改到 aria-label 与 title 之外——
    // 选中哪一枚看形状就够，读屏靠 aria-label。
    tile.setAttribute('aria-label', copy.meta.brandIcon[opt.id])
    tile.append(glyph)
    tile.addEventListener('click', () => {
      // 选形状 = 只把生效位切回预设。**不清 brandIconImages**：上传的图留在
      // 清单里，点回哪张格子就切回哪张——「点一下图就没了」正是要修的反馈。
      ctx.setPref({ brandIcon: sanitizeBrandIcon(opt.id), brandIconImage: '' })
      showErr('')
      paint()
    })
    presetTiles.push({ el: tile, glyph, id: opt.id })
    grid.append(tile)
  }

  // 上传格子：一行收尾的动作格（不是单选格，所以没有 role=radio）。到顶后变暗、
  // 点了只给一句人话——比「弹了文件框却存不下」诚实。枚数按盘上去重后的真面算。
  const uploadTile = h('button', 'momo-set-icon is-upload')
  uploadTile.type = 'button'
  const uploadGlyph = h('span', 'momo-set-icon-glyph')
  uploadTile.setAttribute('aria-label', up.tile)
  uploadTile.append(uploadGlyph)
  uploadTile.addEventListener('click', () => {
    if (atMax()) {
      showErr(up.maxed(BRAND_ICONS_MAX))
      return
    }
    file.click()
  })
  grid.append(uploadTile)

  /** 图片格子：跟着 icons/ 文件夹的扫描结果增删（上传 / 移除后重扫重画），
   *  `imageTiles` 与 DOM 由 renderImages 统一重建，不单格增删 */
  interface ImageTile { path: string; cell: HTMLElement; el: HTMLButtonElement }
  const imageTiles: ImageTile[] = []

  const buildImageTile = (path: string): ImageTile => {
    // 格子 + 角上 × 分两枚按钮、以单元格兄弟相处：嵌进格子会按钮套按钮
    // （无效 HTML，点 × 还会冒泡成「选中这张」）。
    const cell = h('div', 'momo-set-icon-cell')
    const tile = h('button', 'momo-set-icon')
    tile.type = 'button'
    tile.setAttribute('role', 'radio')
    const glyph = h('span', 'momo-set-icon-glyph')
    const img = h('img', 'momo-set-icon-img')
    img.alt = ''
    img.src = ctx.service.app.vault.adapter.getResourcePath(path)
    // 文件被挪走 / 删掉：格子退回上传形状并标 is-broken（虚线 + 暗一档）。
    // **不悄悄改 pref**——「移除」是用户点 × 的事，与侧栏 mark 的口径一致。
    img.addEventListener('error', () => {
      glyph.empty()
      glyph.append(iconSvg('upload', 20))
      tile.classList.add('is-broken')
      tile.title = up.missing
    })
    glyph.append(img)
    tile.append(glyph)
    tile.setAttribute('aria-label', up.tileAt(imageTiles.length + 1))
    tile.title = path
    tile.addEventListener('click', () => {
      ctx.setPref({ brandIconImage: path })
      showErr('')
      paint()
    })
    const del = h('button', 'momo-set-icon-del')
    del.type = 'button'
    del.setAttribute('aria-label', up.delTile)
    del.title = up.delTile
    del.append(iconSvg('close', 10))
    del.addEventListener('click', (ev: MouseEvent) => {
      // 别让这一下冒泡成「选中这张」：刚删掉的图不该抢一次选中
      ev.stopPropagation()
      // BUG-80d：先把盘上的文件删掉，**删成功才**收窄清单 / 抽格子——旧实现
      // 先改 pref 再删文件，删失败被 service 吞掉，「点 ✕ 说删了其实还在」
      // 零反馈。删失败：清单 / 格子原样保留，行内红字说明（与上传错误同一槽）。
      // 2026-10-14：删成功后**重扫一遍**再重画——去重之下盘上真面才是格子真源，
      // 同内容副本也在这趟删除里被 service 一并清掉（否则下一回扫描认回来）。
      void (async () => {
        const removed = await ctx.service.removeBrandIconImage(path)
        if (!removed) {
          showErr(up.removeFailed)
          return
        }
        const s = await ctx.service.scanBrandIconImages()
        const active = prefs().brandIconImage
        // 生效位被这次删除带走（删的正是它，或它是有相同内容的副本）→ 退回盘上
        // 最新的一枚（没有就回形状）；没被带走的原样留着
        const live = s.icons.includes(active) ? active : (s.icons[s.icons.length - 1] ?? '')
        ctx.setPref({
          brandIconImages: prefs().brandIconImages.filter((p) => p !== path),
          brandIconImage: live,
        })
        uniqueCount = s.icons.length
        renderImages(s.icons)
        showScan(s)
        showErr('')
        // 焦点别落在被删掉的格子上：回最近一张图，没有就回上传格
        const last = imageTiles[imageTiles.length - 1]
        ;(last ? last.el : uploadTile).focus()
      })()
    })
    // 方向键从 × 上起按 = 接着在格子间走（× 不属于格子组，箭头停在它上面
    // 会把键盘用户困住）。把键盘事件转回格子再照常走 arrowNav 的循环。
    del.addEventListener('keydown', (ev: KeyboardEvent) => {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight' && ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return
      ev.preventDefault()
      tile.focus()
      grid.dispatchEvent(new KeyboardEvent('keydown', { key: ev.key, bubbles: true }))
    })
    cell.append(tile, del)
    return { path, cell, el: tile }
  }

  /** 扫描结果的一行反馈：识别到几枚、这一趟删掉了几个内容重复的旧文件（空文件夹不占行）。
   *  2026-10-14 用户裁定「重复内容应该删除，只保留最新的一个」——扫描本身就会删副本
   *  （service.scanBrandIconImages 的清理），所以这里报的是**真删了几个**。 */
  const showScan = (s: BrandIconScan): void => {
    const text =
      s.files === 0 ? '' : up.scanned({ unique: s.icons.length, files: s.files, removed: s.removed })
    scan.textContent = text
    scan.classList.toggle('is-on', text !== '')
  }

  /** 按扫描结果重画图片格：先抽掉全部旧格（形状格与上传格不动），再按序插在
   *  上传格之前。「第 N 张」的读屏名字随重建自动重排，不会留两个「第 2 张」。 */
  const renderImages = (paths: readonly string[]): void => {
    for (const t of imageTiles) t.cell.remove()
    imageTiles.length = 0
    for (const path of paths) {
      const tile = buildImageTile(path)
      imageTiles.push(tile)
      // 上传格是这行的收尾，图片格永远排在它前面（append 会把它们甩到后面去）
      grid.insertBefore(tile.cell, uploadTile)
    }
    paint()
  }

  /** 预览与选中态一律从 service 现读（display() 时的 prefs 快照会指向上一次的设置） */
  const paint = (): void => {
    const imagePath = prefs().brandIconImage
    const preset = prefs().brandIcon
    for (const t of presetTiles) {
      const on = imagePath === '' && t.id === preset
      t.el.classList.toggle('is-on', on)
      t.el.setAttribute('aria-checked', String(on))
      // BUG-82c：同上——自定义图片生效时预设组一格都不选中（aria-checked 全
      // false），Tab 会跳过整组。兜底把第一枚（leaf）设 0，方向键仍可走遍全组。
      const isFallback = imagePath !== ''
      t.el.tabIndex = on || (isFallback && t.id === BRAND_ICONS[0].id) ? 0 : -1
    }
    for (const t of imageTiles) {
      const on = t.path === imagePath
      t.el.classList.toggle('is-on', on)
      t.el.setAttribute('aria-checked', String(on))
      t.el.tabIndex = on ? 0 : -1
    }
    // 上传格跟着到顶与否换观感：暗一档 + 不可点的光标，title 说明原因
    const full = atMax()
    uploadTile.classList.toggle('is-full', full)
    uploadTile.title = full ? up.maxed(BRAND_ICONS_MAX) : up.tile
    uploadGlyph.empty()
    uploadGlyph.append(iconSvg('upload', 20))
    // Tab 进组只该落在选中格上（roving tabindex），上传格由方向键到达
    uploadTile.tabIndex = -1
  }

  file.addEventListener('change', () => {
    const picked = file.files?.[0]
    // 清掉 value：不清的话第二次选同一个文件不触发 change
    file.value = ''
    if (!picked) return
    const ext = (picked.name.includes('.') ? picked.name.split('.').pop() ?? '' : '').toLowerCase()
    if (!BRAND_ICON_EXTS.includes(ext)) {
      showErr(up.badType)
      return
    }
    if (picked.size > BRAND_ICON_MAX) {
      // v0.9.13：按 MB 说话（老写法把 1_000_000 除 1000 报成「1000KB」，
      // 实际值还带一格小数变成「1400.0KB」）。文案在字典里，这里只给两个数。
      showErr(up.tooBig(BRAND_ICON_MAX / 1_000_000, Number((picked.size / 1_000_000).toFixed(2))))
      return
    }
    if (atMax()) {
      showErr(up.maxed(BRAND_ICONS_MAX))
      return
    }
    showErr('')
    void (async () => {
      try {
        const path = await ctx.service.saveBrandIconImage(await picked.arrayBuffer(), ext)
        ctx.setPref({ brandIconImages: [...prefs().brandIconImages, path], brandIconImage: path })
        // 2026-10-14：写完盘重扫一遍再重画——新文件进 icons/ 是真源变动，格子
        // 跟扫描走（顺带吃掉「传了一张与已有图标同内容的图」这种去重情形）。
        const s = await ctx.service.scanBrandIconImages()
        uniqueCount = s.icons.length
        renderImages(s.icons)
        showScan(s)
        // 新图插在上传格之前（上传格是这行的收尾），焦点跟着新格子走：
        // 连着传几张时键盘用户停在新图上，不用重新 Tab 进组。
        imageTiles.find((t) => t.path === path)?.el.focus()
      } catch {
        // 写盘失败（只读分区 / 磁盘满）：图标不动，行内给一句人话
        showErr(up.failed)
      }
    })()
  })

  wrap.append(grid, scan, err)
  // 上传 input 必须**挂在文档里**（样式上用 1px 透明占位而不是 display:none）：
  // 游离元素（createElement 后从未 append）调 .click() 不会弹出文件选择框——
  // 桌面端点上传格毫无反应，就是这个原因。历史上这里只建了 input 没 append。
  ctrl.append(file)
  ctrl.append(wrap)
  paint()
  // 图片格的真源是盘上扫描（2026-10-14 自动识别 + 去重）：开页时异步补一次，
  // 之后上传 / 移除都重扫。扫描未回的几十毫秒里只有形状格与上传格——图片格
  // 晚一格进场，好过挂一枚「清单里有、盘上没有」的死格。
  void (async () => {
    const s = await ctx.service.scanBrandIconImages()
    uniqueCount = s.icons.length
    renderImages(s.icons)
    showScan(s)
  })()
  // radio 的箭头即选择：格子组与配色方案卡同一套键盘语言（WAI-ARIA 自动激活）。
  // BUG-176a：但上传格是动作格（弹文件框 / 报满额）——方向键「到达 = 激活」对它
  // 是误伤（用户只想移焦点却弹出系统文件框）。选择器排除 is-upload；上传格没有
  // role=radio、保持独立可聚焦钮，Tab 照常到达。
  arrowNav(grid, '.momo-set-icon:not(.is-upload)', (el) => el.click())
}

export function buildLookTab(ctx: SettingsCtx): void {
  const lk = copy.settingsPage.look

  // ======================= ① 界面语言 =======================
  // 单行卡（一行分段配不上一颗「恢复默认」；页头那把「全部恢复默认」已于
  // 2026-10-04 移除，原先它会连带把 lang 退回 auto）。切换三步连动：
  //   ① ctx.setPref —— data.json 落盘 + useUi.setState（App 根节点以 lang 为 key，
  //      面板整树重挂，memo 化的卡片也全部按新语言重读 copy）；
  //   ② setLocale —— copy 的 Proxy 立即指向新字典；「系统默认」= 撤销手动固定，
  //      回到跟随 Obsidian（getLanguage 只能在 views 这层调，分层约束同 main.ts）；
  //   ③ ctx.rerender —— 设置页自身按新语言重建，行说明里的「当前生效」同步刷新。
  const lg = copy.settingsPage.language
  // 卡头说明已按用户要求整句移除（2026-10-09）：行名与「当前生效」就在卡里，
  // 这句复述「系统默认」怎么跟随、切换何时生效。card() 对空 desc 不建 <p>。
  const cLang = ctx.card('momo-set-look', 'momo-set-look-lang', lg.title, '')
  // is-wide + hug：语言名必须用各语言自己的写法（系统默认 / 中文 / English / 日本語），
  // 压不成「两字段名」那条纪律，260px 的控件列均分四段会把 English / 日本語
  // 切成省略号——所以行走宽行（标签在上、控件在下）拿整卡宽度，分段抱内容。
  ctx.row(cLang, lg.name, lg.current(LANG_NAMES[getLocale()]), { wide: true }).append(
    ctx.field.segmented<LangPref>(
      LANG_PREFS.map((l) => ({ value: l, label: l === 'auto' ? lg.auto : LANG_NAMES[l] })),
      () => ctx.service.data.prefs.lang,
      (v) => {
        const lang = sanitizeLangPref(v)
        ctx.setPref({ lang })
        setLocale(lang === 'auto' ? resolveLocale(getLanguage()) : lang)
        ctx.rerender()
      },
      { hug: true },
    ),
  )

  // ======================= ② 配色方案 =======================
  // 五套内置（2026-10-04 由十套收编为四套，2026-10-09 加 stepfun「StepFun」成五套），
  // 点卡即换（自建配色 v0.9.16 整块移出设置页、转入 roadmap，这张卡仍是恢复默认的
  // 主战场：手动退回去不现实）。恢复 = 只回内置
  // 默认配色；盘上 customCss 遗留片段**不清**（BUG-119a：它无编辑入口，清了补不回来，
  // 见 sections.ts PREFS_DEFAULTS 的注释）。随后的 rerender 让 display() 重挂 theme 类。
  // 本页各卡的默认值都从这把取（唯一真源，不另抄一份）
  const D = PREFS_DEFAULTS
  // 卡头说明已按用户要求整句移除（2026-10-09）：原先那句复述「几套 + 点一张就换色」，
  // 而色卡就在这张卡里、点一张整页立刻变色。card() 对空 desc 不建 <p>。
  const cScheme = ctx.card('momo-set-look', 'momo-set-look-scheme', lk.cards.scheme.title, '', {
    onReset: () => {
      ctx.setPref({ colorScheme: D.colorScheme })
      ctx.rerender()
    },
  })

  const prefsNow = (): MomoData['prefs'] => ctx.service.data.prefs
  const cs = lk.colorScheme

  // 行说明「点一张卡片即切换」与色卡组下方那行「当前：…」已按用户要求整句移除
  // （2026-10-09）：前者是复述控件（点一下就是切换本身），后者的前缀 + 名字与
  // 说明同样是废话——选中的色卡自己穿着那套配色。row() 对空 desc 不建 <p>，
  // current 元素与 paintCurrent 随之删除。
  const ctrl = ctx.row(cScheme, cs.name, '', { wide: true })
  ctrl.append(
    ctx.field.schemePicker(
      COLOR_SCHEMES.map((s) => ({ value: s.id, label: copy.meta.colorScheme[s.id].name })),
      () => prefsNow().colorScheme,
      (v) => {
        const scheme = sanitizeColorScheme(v)
        ctx.setPref({ colorScheme: scheme })
        ctx.applyScheme(scheme)
      },
    ),
  )

  // ======================= ③ 字体 =======================
  // 面板字体与卡片字体分开配（v0.9.16 用户要求「用户可以分别配置系统字体和卡片
  // 字体」）。v1.0.0 起直接用 **Obsidian 自己提供的字体**（界面 / 正文 / 等宽三个
  // 角色，见 ui/shared/fontStyle.ts 的 ROLE_CSS），不再自带字体文件；2026-10-13
  // 按用户要求「就提供默认和等宽字体两种」，界面 / 正文两格从设置页退役——格子随
  // FONT_ROLES 收编，退役角色的盘上旧值继续生效（见 buildFontRow 注释）。同日按
  // 用户要求「下载开源字体放 Release、提供字体卡片」，每行末尾多出四张**按需下载**
  // 的字体包格子（未下载的点一下先弹确认框报大小，见 buildFontRow）。选值即改
  // 即生效（head 变量同步），恢复 = 两格都回空串（面板走 --momo-sans 原栈，卡片从
  // 面板继承）。
  // 卡头说明整句移除（2026-10-11 用户要求「去掉这段文字」）：原先那句讲「面板与
  // 卡片各用哪套字、内置四套开源字体」，而下面两行的字面标题（面板字体 / 卡片
  // 字体）加各自的预览格子就是它的图解，desc 只是复述。card() 对空 desc 不建 <p>。
  const cFont = ctx.card('momo-set-look', 'momo-set-look-font', lk.fonts.title, '', {
    onReset: () => {
      applyFonts(ctx, { uiFont: D.uiFont, cardFont: D.cardFont })
      ctx.rerender()
    },
  })
  // 字体包的安装态**两行共享**（2026-10-14）：同一个盘上事实（fonts/ 齐不齐）
  // 只有一份，一行里下载完，另一行要当场换成已下载态——旧实现两行各持一份
  // 快照，用户在卡片字体行又看一遍「未下载 + 大小」、点一下再下一遍同样的字节
  // （用户报障「系统字体里下载了思源黑体，卡片字体里还需要重复下载思源黑体」）。
  const fontPacks = createFontPackState(() => ctx.service.fontPackStatus().then((s) => s.packs))
  buildFontRow(ctx, cFont, 'uiFont', fontPacks)
  buildFontRow(ctx, cFont, 'cardFont', fontPacks)

  // ======================= ④ 头像与名称 =======================
  // 恢复 = 叶子形状 + 默认名 + 生效位回空串。**上传的图片清单不动**（BUG-88）：
  // 那些图是 vault 里的普通文件、用户数据，与 pinnedNotes 同一类
  // curation；旧实现连清单一起清——盘上文件虽然留着，界面上却再无入口把它们加
  // 回来，等于替用户删了图标（用户原话「恢复默认时，不要删掉用户上传的图标啊！」）。
  // 想彻底删得在格子上逐张点 ×，见 buildIconRow。
  //
  // 2026-10-09 用户两条：「去掉这段文字」（卡头说明整句移除——原先那句讲「露哪张脸、
  // 叫什么、上传多张点一下就切换」，而行名与行说明就在卡里摆着，格子本身就是预览）
  // 与「去掉预览」（原先卡尾那块「侧栏左上角」预览：mark 跟着图标格子走、名称跟着
  // 输入框走——它讲的两行指的就是侧栏左上角那一角本身，时时刻刻在用户眼前，再画
  // 一枚小 mark 只是同一件事的第二份表述，与面板 / 回顾 / 统计页三块同一条判据）。
  // card() 对空 desc 不建 <p>。
  const cBrand = ctx.card('momo-set-look', 'momo-set-look-brand', lk.cards.brand.title, '', {
    onReset: () => {
      ctx.setPref({
        brandIcon: D.brandIcon,
        brandIconImage: D.brandIconImage,
        brandName: D.brandName,
      })
      ctx.rerender()
    },
  })
  buildIconRow(ctx, cBrand)

  {
    const ctrl = ctx.row(
      cBrand,
      lk.brandName.name,
      lk.brandNameDesc({ max: BRAND_NAME_MAX, fallback: DEFAULT_BRAND_NAME }),
    )
    // sanitizeBrandName 会 trim 并截到 BRAND_NAME_MAX：不回写的话用户在这儿看到的
    // 是原样输入，重开设置页才发现那几个字没进去。失焦即结算（flush）。
    // BUG-76：结算时**焦点还在输入框里**就不回写——旧实现在 600ms 停顿时把
    // sanitize 值写回 input：尾部空格被删、全选清空后「Momo」自动长回、超长
    // 中途截断跳光标，全是「打字中途被程序改写」。回写留给 blur 的 flush
    // （那时 activeElement 已离开，写回的是 sanitize 后的真实值）。
    const save = ctx.deferral(600, (v: string) => {
      const next = sanitizeBrandName(v)
      ctx.setPref({ brandName: next })
      if (document.activeElement === input) return
      if (next === v) return
      input.value = next
    })
    // save.push 不能光传引用：DeferredRun 的方法是**带 this 语义的对象方法**
    // （unbound-method 会红，且真被拆出去调会丢 this）——包一层箭头保住绑定。
    const input = ctx.field.textInput(ctx.prefs.brandName, DEFAULT_BRAND_NAME, (v) => save.push(v))
    input.addEventListener('blur', () => save.flush())
    ctrl.append(input)
  }

  // 刻意不配预览（2026-10-09 用户要求「去掉预览」）：原先卡尾那块「侧栏左上角」预览
  // （brandMock：mark 跟着图标格子走、名称跟着上面那行走）已整块移除，连带字典
  // mock.brand 与 CSS .momo-set-mock-{brand,mark,mark-img,name}——它讲的两行指的就
  // 是侧栏左上角那一角本身，时时刻刻在用户眼前，再画一枚只是同一件事的第二份表述
  // （与面板 / 回顾 / 统计页三块同一条判据）。两行偏好一行未动，照旧落盘。

  // ======================= ⑤ 图标（2026-12-29 P3）=======================
  // 每个语义图标可换成 Lucide 库里的任意一枚（prefs.icons 稀疏覆写表）。
  // 卡片本体 + 选择器浮层在 IconCard.ts；这里只负责把它挂进「界面外观」页
  // （排在「头像与名称」之后：品牌位与其余语义图标同属图形一族）。
  buildIconConfigCard(ctx)
}
