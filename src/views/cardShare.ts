import { DEFAULT_CARD_SHARE_CONTENT } from '../momo/types'
import type { CardShareContent, CardShareTheme } from '../momo/types'
import type { CardShareRenderResult } from '../ui/store/types'
import { copy } from '../momo/i18n'
import { applyFontVars } from '../ui/shared/fontStyle'

// 卡片图片分享的宿主实现：DOM 克隆 + 本地资源清洗 + html-to-image 栅格化。
// 只读 vault、不上传、不写附件目录；远程资源在进渲染库之前替换或移除。

const EXPORT_PIXEL_RATIO = 2
const MAX_EXPORT_HEIGHT = 4096
const REMOTE_URL = /^(?:https?:)?\/\//i
const REMOTE_CSS_URL = /url\(\s*['"]?(?:https?:)?\/\/[^)]+\)/gi
const REMOTE_IMPORT = /@import\s+[^;]+;/gi

/** 远程图片的本地占位图：纯 data URI，不含任何外部资源。 */
const REMOTE_IMAGE_PLACEHOLDER = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">' +
    '<rect width="640" height="360" fill="whitesmoke"/>' +
    '<rect x="236" y="126" width="168" height="108" rx="12" fill="none" stroke="darkgray" stroke-width="8"/>' +
    '<circle cx="286" cy="166" r="14" fill="darkgray"/>' +
    '<path d="M250 214l54-48 42 38 30-24 34 34" fill="none" stroke="darkgray" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>',
)}`

export interface CardShareRendererDeps {
  /** 测试可替换栅格化；真实路径按需加载 html-to-image */
  toBlob?: typeof import('html-to-image').toBlob
}

function isRemoteResource(value: string | null): boolean {
  return value !== null && REMOTE_URL.test(value.trim())
}

function hasRemoteCss(value: string): boolean {
  REMOTE_CSS_URL.lastIndex = 0
  REMOTE_IMPORT.lastIndex = 0
  return REMOTE_CSS_URL.test(value) || REMOTE_IMPORT.test(value)
}

function cleanCss(value: string): string {
  return value.replace(REMOTE_CSS_URL, 'none').replace(REMOTE_IMPORT, '')
}

/** 由笔记路径生成安全文件名；日期取本地日，避免 UTC 日期错位。 */
export function safeCardShareFilename(path: string, now: Date = new Date()): string {
  const raw = path.split(/[\\/]/).pop() ?? 'momo-card'
  const stem = raw
    .replace(/\.md$/i, '')
    .replace(/[<>:"/\\|?*]/g, '-')
    .split('')
    .filter((ch) => {
      const code = ch.charCodeAt(0)
      return code >= 32 && code !== 127
    })
    .join('')
    .replace(/[. ]+$/g, '')
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  return `${(stem || 'momo-card').slice(0, 80)}-${day}.png`
}

function replaceWithPlaceholder(el: HTMLElement): void {
  const span = createSpan({ cls: 'momo-share-media-placeholder', text: copy.card.share.remoteMedia })
  el.replaceWith(span)
}

/**
 * 按分享内容开关收掉克隆树里的对应区块。
 *
 * 文字固定保留；元信息行（日期 / 字数 / 标签）与底部标签行按开关移除。
 * 日期只留第一个时间戳（第二个是字数），标签同时管 meta 行与卡片底部两个挂点。
 * **不改卡片本体**，只动克隆树。
 */
function applyCardShareContent(root: HTMLElement, content: CardShareContent): void {
  for (const meta of Array.from(root.querySelectorAll<HTMLElement>('.momo-card-meta'))) {
    // 补记 / 预写痕迹与字数都不在用户点名的三项里，一律不进分享图。
    meta.querySelectorAll<HTMLElement>('.momo-card-backfill, .momo-card-scheduled, .momo-card-dot').forEach((el) => el.remove())
    const stamps = Array.from(meta.querySelectorAll<HTMLElement>('.momo-card-stamp'))
    // CardMeta 的顺序固定：第一个是日期 / 时间，之后是字数。日期关掉时两个都收。
    const dateStamp = stamps.shift() ?? null
    stamps.forEach((el) => el.remove())
    if (!content.date) dateStamp?.remove()
    if (!content.tags) meta.querySelectorAll<HTMLElement>('.momo-card-tag').forEach((el) => el.remove())
    // 日期与标签都关时整行没有内容，留着只会多一截 margin-bottom。
    if ((meta.textContent ?? '').trim() === '' && meta.querySelectorAll('img, svg, canvas').length === 0) meta.remove()
  }

  if (!content.tags) {
    for (const foot of Array.from(root.querySelectorAll<HTMLElement>('.momo-card-foot'))) {
      foot.querySelectorAll<HTMLElement>('.momo-card-tag').forEach((el) => el.remove())
      if ((foot.textContent ?? '').trim() === '' && foot.querySelectorAll('img, svg, canvas').length === 0) foot.remove()
    }
  }
}

/**
 * 清洗分享副本。函数只碰传入的克隆树，不改原卡片；所有写操作都走 DOM API，
 * 不解析字符串 HTML。测试直接调用本函数验证远程资源零残留。
 */
export function sanitizeCardShareDom(
  root: HTMLElement,
  content: CardShareContent = DEFAULT_CARD_SHARE_CONTENT,
): void {
  root.querySelectorAll<HTMLElement>('script, link, source').forEach((el) => el.remove())
  root.querySelectorAll<HTMLElement>('iframe, object, embed, audio, video').forEach((el) => replaceWithPlaceholder(el))

  root.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    img.removeAttribute('srcset')
    img.removeAttribute('sizes')
    if (isRemoteResource(img.getAttribute('src'))) img.src = REMOTE_IMAGE_PLACEHOLDER
  })

  root.querySelectorAll<HTMLElement>('svg use, svg image').forEach((el) => {
    for (const attr of ['href', 'xlink:href']) {
      const value = el.getAttribute(attr)
      if (isRemoteResource(value)) el.remove()
    }
  })

  root.querySelectorAll<HTMLElement>('style').forEach((style) => {
    if (hasRemoteCss(style.textContent ?? '')) style.textContent = cleanCss(style.textContent ?? '')
  })

  for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))]) {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.startsWith('on')) el.removeAttribute(attr.name)
      if (attr.name === 'tabindex' || attr.name === 'contenteditable' || attr.name.startsWith('aria-') || attr.name === 'role') {
        el.removeAttribute(attr.name)
      }
      if (['src', 'srcset', 'poster', 'data', 'xlink:href'].includes(attr.name) && isRemoteResource(attr.value)) {
        el.removeAttribute(attr.name)
      }
      if (attr.name === 'href' && el.namespaceURI === 'http://www.w3.org/2000/svg' && isRemoteResource(attr.value)) {
        el.removeAttribute(attr.name)
      }
    }
    const inline = el.style
    for (const prop of ['background-image', 'border-image-source', 'mask-image', 'list-style-image', 'cursor'] as const) {
      const value = inline.getPropertyValue(prop)
      if (hasRemoteCss(value)) inline.setProperty(prop, prop === 'cursor' ? 'default' : 'none')
    }
  }

  // 标签 pill 在图片里只是展示；转成 span，避免带上按钮语义与宿主 hover 规则。
  root.querySelectorAll<HTMLButtonElement>('button.momo-card-tag').forEach((button) => {
    const span = createSpan({ cls: button.className, text: button.textContent ?? '' })
    button.replaceWith(span)
  })

  root.querySelectorAll<HTMLElement>('.momo-card-actions, .momo-card-pinmark, .momo-card-related').forEach((el) => el.remove())
  root.querySelectorAll<HTMLElement>('.momo-card-meta .momo-flex1').forEach((el) => el.remove())
  for (const card of [root, ...Array.from(root.querySelectorAll<HTMLElement>('.momo-card'))]) {
    if (!card.classList.contains('momo-card')) continue
    card.classList.remove('momo-card-select', 'momo-card-checked', 'momo-card-readonly')
    card.classList.add('momo-share-card-normalized')
    card.removeAttribute('data-path')
    for (const prop of ['width', 'max-height', 'overflow', 'transform', 'filter', 'opacity', 'box-shadow', 'cursor']) {
      card.style.removeProperty(prop)
    }
  }

  applyCardShareContent(root, content)
}

/** 导出前最后一道闸：任何 http(s) / 协议相对资源都不许进渲染库。 */
export function cardShareDomHasRemoteResources(root: HTMLElement): boolean {
  for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))]) {
    for (const attr of Array.from(el.attributes)) {
      if (['src', 'srcset', 'poster', 'data', 'xlink:href'].includes(attr.name) && isRemoteResource(attr.value)) {
        return true
      }
      if (attr.name === 'href' && el.namespaceURI === 'http://www.w3.org/2000/svg' && isRemoteResource(attr.value)) {
        return true
      }
      if (attr.name === 'style' && hasRemoteCss(attr.value)) return true
    }
    if (el.tagName === 'STYLE' && hasRemoteCss(el.textContent ?? '')) return true
    const style = el.ownerDocument.defaultView?.getComputedStyle(el)
    if (style) {
      for (const prop of ['background-image', 'border-image-source', 'mask-image', 'list-style-image', 'cursor'] as const) {
        if (hasRemoteCss(style.getPropertyValue(prop))) return true
      }
    }
  }
  return false
}

function copyCardSizeVars(source: HTMLElement, host: HTMLElement): void {
  const computed = source.ownerDocument.defaultView?.getComputedStyle(source)
  if (!computed) return
  for (const key of ['--momo-ui-fs-body', '--momo-ui-fs-title', '--momo-ui-r-card', '--momo-font-card']) {
    const value = computed.getPropertyValue(key).trim()
    if (value) host.style.setProperty(key, value)
  }
}

async function waitForImages(root: HTMLElement): Promise<void> {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>('img'))
  await Promise.all(
    images.map(async (img) => {
      if (typeof img.decode === 'function') {
        try {
          await img.decode()
          return
        } catch {
          // 占位图或坏图交给 html-to-image 的 imagePlaceholder
        }
      }
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          const done = (): void => {
            window.clearTimeout(timer)
            resolve()
          }
          const timer = window.setTimeout(done, 1500)
          img.addEventListener('load', done, { once: true })
          img.addEventListener('error', done, { once: true })
        })
      }
    }),
  )
}

/** 生成一张本地 PNG。失败返回可本地化原因，不向调用方抛原始 DOM / canvas 错误。 */
export async function renderCardImage(
  card: HTMLElement,
  theme: CardShareTheme,
  content: CardShareContent = DEFAULT_CARD_SHARE_CONTENT,
  deps: CardShareRendererDeps = {},
): Promise<CardShareRenderResult> {
  if (!card.isConnected) return { ok: false, reason: 'source-gone' }
  const doc = card.ownerDocument
  let host: HTMLElement | null = null
  try {
    host = createDiv({ cls: `momo-app momo-share-export momo-theme-${theme}` })
    copyCardSizeVars(card, host)
    applyFontVars(host)

    const clone = card.cloneNode(true) as HTMLElement
    host.append(clone)
    doc.body.append(host)
    sanitizeCardShareDom(clone, content)
    if (cardShareDomHasRemoteResources(host)) return { ok: false, reason: 'render-failed' }

    if (doc.fonts) await doc.fonts.ready
    await waitForImages(host)
    if (host.scrollHeight > MAX_EXPORT_HEIGHT) return { ok: false, reason: 'too-long' }

    const toBlob = deps.toBlob ?? (await import('html-to-image')).toBlob
    const blob = await toBlob(host, {
      pixelRatio: EXPORT_PIXEL_RATIO,
      backgroundColor: doc.defaultView?.getComputedStyle(host).getPropertyValue('--momo-page').trim() || undefined,
      skipFonts: true,
      cacheBust: false,
      imagePlaceholder: REMOTE_IMAGE_PLACEHOLDER,
      // 离屏宿主靠 left 移出视口，但 html-to-image 会连 inset-inline / inset-block
      // 一起克隆；只归零 left/top 会被逻辑 inset 重新压回画布外。导出副本改为
      // 静态定位并清掉 inset，原宿主仍保持离屏。
      style: { position: 'static', inset: 'auto' },
    })
    if (!blob) return { ok: false, reason: 'render-failed' }
    const png = blob.type === 'image/png' ? blob : new Blob([blob], { type: 'image/png' })
    return {
      ok: true,
      blob: png,
      width: Math.round(host.offsetWidth * EXPORT_PIXEL_RATIO),
      height: Math.round(host.offsetHeight * EXPORT_PIXEL_RATIO),
    }
  } catch {
    return { ok: false, reason: 'render-failed' }
  } finally {
    host?.remove()
  }
}

/** 下载已生成的 PNG；只创建临时 anchor，不写 vault。 */
export async function downloadCardShareImage(blob: Blob, filename: string): Promise<void> {
  const url = URL.createObjectURL(blob)
  let anchor: HTMLAnchorElement | null = null
  try {
    anchor = createEl('a')
    anchor.href = url
    anchor.download = safeCardShareFilename(filename.replace(/\.png$/i, ''))
    anchor.hidden = true
    document.body.append(anchor)
    anchor.click()
  } finally {
    anchor?.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
