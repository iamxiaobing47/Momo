// 设置页 · 界面外观 ·「图标」卡（2026-12-29 P3 落地）。
//
// 「每个图标都可以让用户自由配置」的界面形态（设计稿 docs/design/mockups/settings-icon-card-v1.html）：
//   · 一张卡按「出现在界面的哪一块」分组列出全部可配置语义图标（分组表在
//     momo/icons/iconGroups.ts；每行 = 当前形状 + 名称 + 用途 + 当前来源 + 更换）；
//   · 卡头汇总行：已自定义几枚 / 共几枚 + 「全部恢复原形」（0 枚时置灰）；
//   · 点「更换」弹选择器浮层（Obsidian Modal，复用 .momo-confirm 的骨架与令牌宿主）：
//     搜索框（id 英文 + 中文别名）→ 7 列网格（分批加载，滚动或点「加载更多」追加）→
//     底栏「恢复默认」+ 当前 id / 中文别名。
//
// 数据真源只有一份：`prefs.icons`（稀疏覆写表，语义名 → Lucide id；缺键 = Momo 原形）。
// 改一枚 = 往表里写一个键；「恢复默认」= 把键删掉（不写回原值，盘上天然干净）；
// 卡片级「恢复默认」/「全部恢复原形」= 整表清空。落盘仍走 ctx.setPref（service.savePrefs
// + useUi.setState），面板里所有 <Icon> 的 selector 读 s.icons，改一枚全场一起换。
//
// 为什么单独成文件：LookTab.ts 已经 750+ 行（语言 / 配色 / 字体 / 头像与名称四张卡），
// 图标卡自带选择器浮层与分批渲染，塞回 LookTab 会把「读一页的代码」变成翻三屏。

import { Modal, type App } from 'obsidian'
import { copy } from '../../momo/i18n'
import {
  CONFIGURABLE_ICON_NAMES,
  ICON_GROUPS,
  LUCIDE_IDS,
  LUCIDE_PATHS,
  LUCIDE_VERSION,
  iconPaths,
  type ConfigurableIconName,
  type IconOverrides,
} from '../../momo/icons'
import { DEFAULT_BRAND_NAME, sanitizeIconOverrides } from '../../momo/types'
import { applyFontVars } from '../../ui/shared/fontStyle'
import { h, iconSvg, pathsSvg } from './dom'
import type { SettingsCtx } from './context'

/** 选择器网格每次追加的格数（7 列 × 8 行；2111 枚全挂 DOM 太重，按需追加） */
const PICKER_BATCH = 56
/** 网格列数（CSS 的 grid-template-columns 同值；方向键上下跳一行用） */
const PICKER_COLS = 7

export function buildIconConfigCard(ctx: SettingsCtx): void {
  const lk = copy.settingsPage.look
  const ic = lk.iconCard
  const card = ctx.card('momo-set-look', 'momo-set-look-icons', lk.cards.icons.title, '', {
    onReset: () => {
      ctx.setPref({ icons: {} })
      ctx.rerender()
    },
  })

  const prefsIcons = (): IconOverrides => ctx.service.data.prefs.icons
  const brandNow = (): string => ctx.service.data.prefs.brandName || DEFAULT_BRAND_NAME

  // ---- 汇总行：改了几枚 + 全部恢复原形（状态条，与下面的图标行用底色分开） ----
  const summary = h('div', 'momo-set-icon-summary')
  const sumName = h('div', 'momo-set-icon-summary-name')
  const sumDesc = h('div', 'momo-set-icon-summary-desc', ic.desc(brandNow()))
  const resetAll = h('button', 'momo-set-btn momo-set-icon-reset-all', ic.resetAll)
  resetAll.type = 'button'
  resetAll.addEventListener('click', () => {
    if (Object.keys(prefsIcons()).length === 0) return
    ctx.setPref({ icons: {} })
    paint()
  })
  summary.append(sumName, sumDesc, resetAll)
  card.append(summary)

  interface IconRow {
    name: ConfigurableIconName
    glyph: HTMLElement
    cur: HTMLElement
    change: HTMLButtonElement
  }
  const rows: IconRow[] = []

  for (const group of ICON_GROUPS) {
    const head = h('div', 'momo-set-icon-group')
    head.append(
      h('span', 'momo-set-icon-group-name', copy.meta.iconGroup[group.id]),
      h('span', 'momo-set-icon-group-n', String(group.icons.length)),
    )
    card.append(head)
    for (const name of group.icons) {
      const [label, hint] = copy.meta.iconName[name]
      const row = h('div', 'momo-set-icon-row')
      row.dataset.icon = name
      const glyph = h('span', 'momo-set-icon-row-glyph')
      const info = h('div', 'momo-set-icon-row-info')
      info.append(
        h('div', 'momo-set-icon-row-name', label),
        h('div', 'momo-set-icon-row-desc', hint),
      )
      const ctrl = h('div', 'momo-set-icon-row-ctrl')
      const cur = h('span', 'momo-set-icon-row-cur')
      const change = h('button', 'momo-set-icon-change', ic.change)
      change.type = 'button'
      change.setAttribute('aria-label', ic.changeFor(label))
      change.addEventListener('click', () => openPicker(name, change))
      ctrl.append(cur, change)
      row.append(glyph, info, ctrl)
      card.append(row)
      rows.push({ name, glyph, cur, change })
    }
  }

  /** 把一枚图标行重画成盘上当前的样子（覆写取库形状，否则 PATHS 原形） */
  const paintRow = (row: IconRow): void => {
    const icons = prefsIcons()
    const id = icons[row.name]
    row.glyph.replaceChildren(pathsSvg(iconPaths(row.name, icons), 20))
    if (id) {
      row.cur.textContent = id
      row.cur.classList.add('is-id')
      const alias = copy.meta.iconAlias(id)[0]
      row.cur.title = alias ? `${id} · ${alias}` : id
    } else {
      row.cur.textContent = ic.original(brandNow())
      row.cur.classList.remove('is-id')
      row.cur.title = ''
    }
  }

  /** 全卡重画（行 + 汇总）：任何一次改动后都走这里，避免各处各画一半 */
  const paint = (): void => {
    for (const row of rows) paintRow(row)
    const count = Object.keys(prefsIcons()).length
    sumName.textContent = ic.summary({ count, total: CONFIGURABLE_ICON_NAMES.length })
    resetAll.disabled = count === 0
  }
  paint()

  const openPicker = (name: ConfigurableIconName, anchor: HTMLButtonElement): void => {
    openIconPicker({
      app: ctx.service.app,
      colorScheme: ctx.service.data.prefs.colorScheme,
      slotName: copy.meta.iconName[name][0],
      original: ic.original(brandNow()),
      current: prefsIcons()[name],
      onPick: (id) => {
        ctx.setPref({ icons: sanitizeIconOverrides({ ...prefsIcons(), [name]: id }) })
        paint()
      },
      onRestore: () => {
        const next = { ...prefsIcons() }
        delete next[name]
        ctx.setPref({ icons: next })
        paint()
      },
      onClosed: () => anchor.focus(),
    })
  }
}

interface IconPickerOptions {
  app: App
  colorScheme: string
  /** 正在改的那枚语义图标的名字（浮层标题用） */
  slotName: string
  /** 当前没有覆写时底栏显示的「原形」标签（带品牌词，由调用方传入） */
  original: string
  /** 当前 Lucide id（无覆写 = undefined） */
  current: string | undefined
  onPick: (id: string) => void
  onRestore: () => void
  onClosed?: () => void
}

/**
 * 图标选择器浮层（Obsidian Modal）。复用 `.momo-confirm` 的骨架 / 令牌宿主 /
 * 主题类（与确认弹窗同一套视觉，不为它另造一套浮层）；样式在
 * `styles.src/80-settings/110-icon-config.css`。
 */
function openIconPicker(opts: IconPickerOptions): void {
  const p = copy.settingsPage.look.iconCard.picker
  const modal = new Modal(opts.app)
  modal.modalEl.addClass('momo-confirm')
  modal.modalEl.addClass(`momo-theme-${opts.colorScheme}`)
  modal.modalEl.addClass('momo-icon-picker')
  // 遮罩父节点挂显式类（与 caps.ts 的 openConfirmModal 同一行、同一理由，BUG-227）
  modal.containerEl.addClass('momo-confirm-container')
  // 弹窗挂在 body 下，不在 .momo-app 里：新宿主自己领一次字体变量（BUG-217）
  applyFontVars(modal.modalEl)

  const head = h('div', 'momo-ip-head')
  head.append(
    h('span', 'momo-ip-title', p.title(opts.slotName)),
    h('span', 'momo-ip-count', p.count({ total: LUCIDE_IDS.length, version: LUCIDE_VERSION })),
  )

  const searchWrap = h('div', 'momo-ip-search')
  const box = h('div', 'momo-ip-search-box')
  const input = h('input', 'momo-ip-input')
  input.type = 'text'
  input.placeholder = p.searchPlaceholder
  input.setAttribute('aria-label', p.searchLabel)
  input.spellcheck = false
  box.append(iconSvg('search', 15), input, h('kbd', 'momo-ip-kbd', 'ESC'))
  searchWrap.append(box)

  const grid = h('div', 'momo-ip-grid')
  grid.setAttribute('role', 'listbox')
  grid.setAttribute('aria-label', p.title(opts.slotName))

  const empty = h('div', 'momo-ip-empty')
  empty.hidden = true

  const more = h('button', 'momo-ip-more', p.loadMore)
  more.type = 'button'
  more.hidden = true

  const foot = h('div', 'momo-ip-foot')
  const restore = h('button', 'momo-ip-restore', p.restore)
  restore.type = 'button'
  restore.disabled = opts.current === undefined
  const curId = h('span', 'momo-ip-cur-id', opts.current ?? '')
  const curAlias = h(
    'span',
    'momo-ip-cur-zh',
    opts.current ? (copy.meta.iconAlias(opts.current)[0] ?? '') : opts.original,
  )
  foot.append(restore, h('span', 'momo-ip-spacer'), curId, curAlias)

  let matches: string[] = []
  let shown = 0

  const tileOf = (id: string): HTMLButtonElement => {
    const tile = h('button', 'momo-ip-tile')
    tile.type = 'button'
    tile.dataset.iconId = id
    tile.setAttribute('role', 'option')
    tile.setAttribute('aria-label', id)
    tile.setAttribute('aria-selected', String(id === opts.current))
    const alias = copy.meta.iconAlias(id)[0]
    tile.title = alias ? `${id} · ${alias}` : id
    if (id === opts.current) tile.classList.add('is-on')
    tile.append(pathsSvg(LUCIDE_PATHS[id], 18))
    tile.addEventListener('click', () => {
      opts.onPick(id)
      modal.close()
    })
    return tile
  }

  const appendBatch = (): void => {
    const next = matches.slice(shown, shown + PICKER_BATCH)
    for (const id of next) grid.append(tileOf(id))
    shown += next.length
    more.hidden = shown >= matches.length
    // roving tabindex：网格里始终有一枚格子可 Tab 进入（优先当前选中那枚）
    if (grid.querySelector('.momo-ip-tile[tabindex="0"]') === null) {
      const first = grid.querySelector<HTMLButtonElement>('.momo-ip-tile')
      if (first) first.tabIndex = 0
    }
  }

  /** 搜索：空查询 = 全部（库声明序）；否则 id 英文子串或本地别名命中 */
  const filter = (raw: string): string[] => {
    const q = raw.trim().toLowerCase()
    if (q === '') return [...LUCIDE_IDS]
    return LUCIDE_IDS.filter((id) => {
      if (id.includes(q)) return true
      return copy.meta.iconAlias(id).some((alias) => alias.toLowerCase().includes(q))
    })
  }

  const render = (): void => {
    grid.replaceChildren()
    matches = filter(input.value)
    shown = 0
    if (matches.length === 0) {
      empty.textContent = p.empty(input.value.trim())
      empty.hidden = false
      more.hidden = true
      return
    }
    empty.hidden = true
    appendBatch()
  }

  // 方向键在格间移动焦点（不激活——Enter / 空格才选中）；roving tabindex 跟着焦点走
  grid.addEventListener('focusin', (ev) => {
    const target = ev.target as HTMLElement | null
    if (!target?.classList.contains('momo-ip-tile')) return
    for (const t of Array.from(grid.querySelectorAll<HTMLButtonElement>('.momo-ip-tile'))) {
      t.tabIndex = t === target ? 0 : -1
    }
  })
  grid.addEventListener('keydown', (ev) => {
    if (
      ev.key !== 'ArrowLeft' &&
      ev.key !== 'ArrowRight' &&
      ev.key !== 'ArrowUp' &&
      ev.key !== 'ArrowDown'
    ) {
      return
    }
    const tiles = Array.from(grid.querySelectorAll<HTMLButtonElement>('.momo-ip-tile'))
    const idx = tiles.indexOf(document.activeElement as HTMLButtonElement)
    if (idx < 0) return
    ev.preventDefault()
    const delta =
      ev.key === 'ArrowLeft'
        ? -1
        : ev.key === 'ArrowRight'
          ? 1
          : ev.key === 'ArrowUp'
            ? -PICKER_COLS
            : PICKER_COLS
    const next = tiles[idx + delta]
    if (!next) return
    tiles[idx].tabIndex = -1
    next.tabIndex = 0
    next.focus()
  })

  grid.addEventListener('scroll', () => {
    if (shown >= matches.length) return
    if (grid.scrollTop + grid.clientHeight >= grid.scrollHeight - 80) appendBatch()
  })
  more.addEventListener('click', () => appendBatch())
  input.addEventListener('input', () => render())
  restore.addEventListener('click', () => {
    opts.onRestore()
    modal.close()
  })

  modal.contentEl.append(head, searchWrap, grid, empty, more, foot)
  modal.onClose = () => opts.onClosed?.()
  modal.open()
  render()
  input.focus()
}
