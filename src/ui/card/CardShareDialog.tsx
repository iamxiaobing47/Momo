import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { CARD_SHARE_THEMES, defaultCardShareTheme } from '../../momo/types'
import type { CardShareTheme } from '../../momo/types'
import { copy } from '../../momo/i18n'
import { useUi } from '../store'
import type { CardShareRenderResult, MomoCaps } from '../store'
import { PopDialog, useFreePopPlacement } from '../kit'
import type { CardActionAnchor } from './actionAnchor'
import { ShareStyleTile } from './ShareStyleTile'

const SHARE_DIALOG_W = 520
const SHARE_DIALOG_H = 470

/** 文字固定保留；只让用户切换标签与日期。 */
const SHARE_CONTENT_KEYS = ['tags', 'date'] as const

type ShareFailure = Extract<CardShareRenderResult, { ok: false }>['reason']
type ShareRenderState =
  | { status: 'rendering' }
  | { status: 'ready'; blob: Blob; url: string; width: number; height: number }
  | { status: 'error'; reason: ShareFailure }

export interface CardShareDialogProps {
  card: HTMLElement
  path: string
  caps: MomoCaps | null
  anchor: CardActionAnchor
  onClose: () => void
  returnFocus?: () => HTMLElement | null
}

function failureText(reason: ShareFailure): string {
  if (reason === 'too-long') return copy.card.share.tooLong
  if (reason === 'source-gone') return copy.card.share.sourceGone
  return copy.card.share.renderFailed
}

/** 卡片图片分享弹层：先渲染真实 PNG 预览，复制 / 下载直接复用同一份 Blob。 */
export function CardShareDialog({
  card,
  path,
  caps,
  anchor,
  onClose,
  returnFocus,
}: CardShareDialogProps): React.JSX.Element {
  const currentTheme = useUi((s) => s.colorScheme)
  // 上次分享选中的内容开关（落盘偏好）：打开弹层时直接沿用，切换即写回。
  // 它是一次分享的选项，不是卡片展示偏好——卡片本身仍按 tagPosition / cardStamp 渲染。
  const content = useUi((s) => s.shareContent)
  const setPrefs = useUi((s) => s.setPrefs)
  const [theme, setTheme] = useState<CardShareTheme>(() => defaultCardShareTheme(currentTheme))
  const [render, setRender] = useState<ShareRenderState>({ status: 'rendering' })
  const [rendering, setRendering] = useState(true)
  const [busy, setBusy] = useState<'copy' | 'download' | null>(null)
  const renderSeq = useRef(0)
  const objectUrlRef = useRef<string | null>(null)
  const { dialogRef, style } = useFreePopPlacement(anchor.x, anchor.y, { w: SHARE_DIALOG_W, h: SHARE_DIALOG_H }, {
    style: { width: SHARE_DIALOG_W },
    // 按最大预留高度定位并锁定；之后切选项只在原地换图。
    lockPlacement: true,
  })

  useEffect(() => {
    const seq = ++renderSeq.current
    setRendering(true)
    // 切换选项时保留上一张预览，避免图片先清空导致弹层高度塌一下。
    setRender((current) => current.status === 'ready' ? current : { status: 'rendering' })
    if (!caps) {
      setRender({ status: 'error', reason: 'render-failed' })
      setRendering(false)
      return
    }
    let cancelled = false
    caps.renderCardImage(card, theme, { ...content, text: true }).then(
      (result) => {
        if (cancelled || seq !== renderSeq.current) return
        if (!result.ok) {
          if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
          objectUrlRef.current = null
          setRender({ status: 'error', reason: result.reason })
          setRendering(false)
          return
        }
        const previousUrl = objectUrlRef.current
        const url = URL.createObjectURL(result.blob)
        objectUrlRef.current = url
        setRender({ status: 'ready', blob: result.blob, url, width: result.width, height: result.height })
        setRendering(false)
        if (previousUrl) URL.revokeObjectURL(previousUrl)
      },
      () => {
        if (cancelled || seq !== renderSeq.current) return
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
        objectUrlRef.current = null
        setRender({ status: 'error', reason: 'render-failed' })
        setRendering(false)
      },
    )
    return () => {
      cancelled = true
    }
  }, [caps, card, content, theme])

  useEffect(
    () => () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
    },
    [],
  )

  const ready = render.status === 'ready' && !rendering
  const statusText = rendering
    ? copy.card.share.rendering
    : render.status === 'ready'
      ? copy.card.share.ready(render.width, render.height)
      : render.status === 'error'
        ? failureText(render.reason)
        : copy.card.share.rendering

  const onStyleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const dir = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1
    const next = (index + dir + CARD_SHARE_THEMES.length) % CARD_SHARE_THEMES.length
    setTheme(CARD_SHARE_THEMES[next])
    const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('.momo-share-style')
    buttons?.[next]?.focus()
  }

  const toggleContent = (key: (typeof SHARE_CONTENT_KEYS)[number]): void => {
    setPrefs({ shareContent: { ...content, text: true, [key]: !content[key] } })
  }

  const copyImage = async (): Promise<void> => {
    if (!ready || busy || !caps || render.status !== 'ready') return
    setBusy('copy')
    try {
      await caps.copyImage(render.blob)
      onClose()
    } catch {
      // caps 已发 Notice：保留弹层与预览，用户可直接改选下载
    } finally {
      setBusy(null)
    }
  }

  const downloadImage = async (): Promise<void> => {
    if (!ready || busy || !caps || render.status !== 'ready') return
    setBusy('download')
    try {
      await caps.downloadImage(render.blob, path)
      onClose()
    } catch {
      // caps 已发 Notice：保留弹层重试
    } finally {
      setBusy(null)
    }
  }

  return (
    <PopDialog
      variant="free"
      ariaLabel={copy.card.share.open}
      style={style}
      dialogRef={dialogRef}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing || busy) return
        event.preventDefault()
        // 弹层 portal 到 .momo-app，但 React 事件仍会冒泡回 Card / Review——
        // 回顾页的 Esc = 结束回顾，不能被弹层这一下连带触发
        event.stopPropagation()
        onClose()
      }}
      onMaskClick={() => {
        if (!busy) onClose()
      }}
      returnFocus={returnFocus}
      footerLeft={<div className="momo-pop-status momo-share-status">{ready ? statusText : ''}</div>}
      footerActions={
        <div className="momo-pop-acts">
          <button type="button" className="momo-pop-btn" onClick={onClose} disabled={busy !== null}>
            {copy.common.cancel}
          </button>
          <button type="button" className="momo-pop-btn" onClick={() => void downloadImage()} disabled={!ready || busy !== null}>
            {copy.card.share.download}
          </button>
          <button type="button" className="momo-pop-btn momo-pop-btn-primary" onClick={() => void copyImage()} disabled={!ready || busy !== null}>
            {copy.card.share.copyImage}
          </button>
        </div>
      }
    >
      <div className="momo-share-preview" aria-busy={rendering}>
        {render.status === 'ready' ? (
          <img src={render.url} alt={copy.card.share.previewAlt} draggable={false} />
        ) : (
          <div className={`momo-share-preview-status${render.status === 'error' ? ' is-error' : ''}`}>{statusText}</div>
        )}
      </div>
      <div className="momo-share-options" role="group" aria-label={copy.card.share.includeLabel}>
        <span className="momo-share-options-label">{copy.card.share.includeLabel}</span>
        {SHARE_CONTENT_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            className={`momo-share-toggle${content[key] ? ' is-on' : ''}`}
            role="switch"
            aria-checked={content[key]}
            onClick={() => toggleContent(key)}
          >
            <span className="momo-share-toggle-track" aria-hidden="true" />
            {copy.card.share.include[key]}
          </button>
        ))}
      </div>
      <div className="momo-share-styles" role="group" aria-label={copy.card.share.open}>
        {CARD_SHARE_THEMES.map((style, index) => (
          <ShareStyleTile
            key={style}
            theme={style}
            selected={theme === style}
            onSelect={() => setTheme(style)}
            onKeyDown={(event) => onStyleKeyDown(event, index)}
          />
        ))}
      </div>
    </PopDialog>
  )
}
