/** Copy shared by Momo cards and the random review card */
export const card = {
  /** Read-only browsing mode: the top-right "open in Obsidian (edit)" on cards */
  openInEditor: 'Open in Obsidian (edit)',
  copyBody: 'Copy body text',
  /** BUG-205: transient hint while in the success state (1400ms check icon), same rename mechanism as the failure state */
  copied: 'Copied',
  /** B12: button hint when the clipboard is unavailable (insecure context / permission denied) */
  copyFailed: 'Copy failed: the browser does not allow clipboard access',
  /** 2nd button in the card action row: opens the per-card tag editor (checkbox style, add or remove) */
  editTags: 'Edit tags',
  /** Card mark color (2026-12-07): palette button in the action row and its menu */
  color: {
    open: 'Mark color',
    menu: 'Card color',
    none: 'No color',
  },
  /** Local card-image sharing: entry, dialog, export and failure feedback */
  share: {
    open: 'Share card',
    copyImage: 'Copy image',
    download: 'Download PNG',
    copied: 'Image copied',
    downloaded: 'Image downloaded',
    copyFailed: 'Could not copy the image. Try Download PNG instead.',
    downloadFailed: 'Could not download the image',
    rendering: 'Generating preview…',
    ready: (width: number, height: number) => `PNG · ${width} × ${height}`,
    previewAlt: 'Card share image preview',
    includeLabel: 'Image content',
    /** Labels for the two optional content switches; text is always included */
    include: { tags: 'Tags', date: 'Date' },
    remoteMedia: 'Remote content not loaded',
    tooLong: 'This card is too long to generate a share image.',
    sourceGone: 'The card changed. Close this dialog and try again.',
    renderFailed: 'Could not generate the image. Please try again.',
  },
  /** 卡片下方「相关」行（相似 Momo，ADR-005 第 3 项）的标签 */
  related: 'Related',
  /** Backfill trace: hover tip on the small calendar before the card timestamp */
  backfilled: {
    tip: 'Backfilled from a past day: created on that day, modified just now',
  },
  /** Scheduled trace: the mirror of backfill — hover tip on the small clock before the timestamp */
  scheduled: {
    tip: 'Written to a future day: created on that day, modified just now',
  },
}
