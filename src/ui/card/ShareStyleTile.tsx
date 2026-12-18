import { useLayoutEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import type { CardShareTheme } from '../../momo/types'
import { copy } from '../../momo/i18n'
import { applyFontVars } from '../shared/fontStyle'

export interface ShareStyleTileProps {
  theme: CardShareTheme
  selected: boolean
  onSelect: () => void
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
}

/** 一张样式卡：自己持一套主题令牌，预览条直接读该方案的 page / card / accent。 */
export function ShareStyleTile({ theme, selected, onSelect, onKeyDown }: ShareStyleTileProps): React.JSX.Element {
  const ref = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (ref.current) applyFontVars(ref.current)
  }, [])
  return (
    <button
      ref={ref}
      type="button"
      className={`momo-share-style momo-set-scheme momo-theme-${theme}${selected ? ' is-on' : ''}`}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={onKeyDown}
    >
      <span className="momo-share-style-preview" aria-hidden="true">
        <span className="momo-share-style-chip is-page" />
        <span className="momo-share-style-chip is-card" />
        <span className="momo-share-style-chip is-accent" />
      </span>
      <span className="momo-share-style-name">{copy.meta.colorScheme[theme].name}</span>
    </button>
  )
}
