/** 卡片操作按钮相对 `.momo-app` 的落点（单卡弹层 free 变体共用）。 */
export interface CardActionAnchor {
  x: number
  y: number
}

export function cardButtonAnchor(btn: HTMLElement): CardActionAnchor {
  const app = btn.closest<HTMLElement>('.momo-app')
  const rect = btn.getBoundingClientRect()
  const base = app?.getBoundingClientRect()
  return { x: rect.left - (base?.left ?? 0), y: rect.bottom - (base?.top ?? 0) }
}
