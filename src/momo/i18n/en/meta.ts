/**
 * Display metadata bound to domain enums (color scheme names, icon names,
 * stats group names…). Declared with `Record<enum, …>` so that adding an enum
 * member without copy fails to compile.
 */
import type { BrandIcon, CardColor, ColorScheme, FontPackId, FontRole, StatsGroupKey, TagMatchMode, TagSortKey } from '../../types'
import type { TagAttachmentFilter, TagTimeFilter } from '../../tags'
import type { ConfigurableIconName, IconGroupId } from '../../icons'
import { CHAR_BIN_UPPER } from '../../stats/constants'

/**
 * Body-length bin labels: every number is **derived from CHAR_BIN_UPPER**
 * (BUG-105b). The upper bounds are inclusive, so the last bin is ≥ 801 —
 * hand-copying it as "800+" put 800 in two neighboring labels while the
 * drill-down filtered ≥ 801. Numbers come from the one source; a typo is
 * physically impossible, and changes only happen in constants.ts.
 */
const charBin: string[] = [
  ...CHAR_BIN_UPPER.map((upper, i) =>
    i === 0 ? `≤ ${upper} chars` : `${CHAR_BIN_UPPER[i - 1] + 1}–${upper} chars`,
  ),
  `${CHAR_BIN_UPPER[CHAR_BIN_UPPER.length - 1] + 1}+ chars`,
]

export const meta = {
  /** The semantic groups on the stats page (order from STATS_GROUPS) */
  statsGroup: {
    output: 'My output',
    rhythm: 'Recording rhythm',
    tagSystem: 'Tag system',
    content: 'Content & review',
  } satisfies Record<StatsGroupKey, string>,

  /** Color schemes: name + one-line description (scheme cards).
   *  Key order = display order (COLOR_SCHEMES): mist-blue first = default since 2026-10-11.
   *  Names mirror the scheme ids (2026-10-12 rename — no borrowed product names). */
  colorScheme: {
    'mist-blue': {
      name: 'Mist blue',
      desc: 'Pure white base, thin grey lines, mist-blue accent.',
    },
    'moss-green': {
      name: 'Moss green',
      desc: 'Cool grey-white base, white cards, teal theme.',
    },
    'clam-white': {
      name: 'Clam white',
      desc: 'Warm clam-white paper, azurite interactions, cinnabar activity. Dunhuang mineral pigments.',
    },
    stepfun: {
      name: 'StepFun',
      desc: 'Sky-cyan surfaces + electric step blue + mint→cyan→blue→violet activity ramp; violet primary action.',
    },
    'ink-night': {
      name: 'Ink night',
      desc: 'Charcoal base, light text, amber theme (dark mode).',
    },
  } satisfies Record<ColorScheme, { name: string; desc: string }>,

  /** Card mark colors (2026-12-07): fixed six-color palette, read by the swatch menu. */
  cardColor: {
    yellow: 'Yellow',
    orange: 'Orange',
    red: 'Red',
    green: 'Green',
    blue: 'Blue',
    purple: 'Purple',
  } satisfies Record<CardColor, string>,

  /** Brand icon names (shape picker in settings; kept short) */
  brandIcon: {
    leaf: 'Leaf',
    stack: 'Stack',
    flame: 'Flame',
    pencil: 'Pencil',
    tag: 'Tag',
    clock: 'Clock',
    shuffle: 'Shuffle',
    chart: 'Bars',
  } satisfies Record<BrandIcon, string>,

  /** Obsidian font-role names (v1.0.0; ids = FONT_ROLES in types/prefs.ts).
   *  These map to the font settings under Obsidian's Appearance settings.
   *  2026-10-13 (request: only "Default" and "Monospace" in the font tiles):
   *  the interface / text roles retired from the settings UI — their on-disk
   *  values keep working (see RETIRED_FONT_ROLES in prefs.ts), so only the
   *  monospace name is left here. */
  fontRole: {
    monospace: 'Monospace',
  } satisfies Record<FontRole, string>,

  /** Open-source font pack names (2026-10-13, on-demand download revival of the
   *  retired bundled fonts; ids = FontPackId in types/prefs.ts, pack table in
   *  momo/fonts/pack.ts). Kept short — the tile's name row has a 94px content box
   *  (BUG-87 truncation lesson: "LXGW WenKai" at 15 characters is the ceiling). */
  fontPack: {
    wenkai: 'LXGW WenKai',
    'noto-sans': 'Noto Sans SC',
    'noto-serif': 'Noto Serif SC',
    'jetbrains-mono': 'JetBrains Mono',
  } satisfies Record<FontPackId, string>,

  /** Icon card groups (2026-12-29 P3; group table in momo/icons/iconGroups.ts, order = display order) */
  iconGroup: {
    topbar: 'Views & top bar',
    sidebar: 'Sidebar',
    card: 'Card actions',
    meta: 'Date · count · status',
    direction: 'Direction & paging',
  } satisfies Record<IconGroupId, string>,

  /** Row name + usage hint for each configurable semantic icon (icon card; keyed by
   *  ConfigurableIconName, a missing key fails to compile). Short names; hints say where
   *  the icon appears — people find icons by location, not by guessing shapes. */
  iconName: {
    rows: ['List', 'List view button'],
    focus: ['Focus', 'Focus view button'],
    filter: ['Filter', 'Save filter and sidebar tag filter'],
    search: ['Search', 'Search box prefix icon'],
    select: ['Select', 'Top bar multi-select toggle'],
    'sort-desc': ['Sort · newest first', 'Direction arrow on the sort button'],
    'sort-asc': ['Sort · oldest first', 'Direction arrow on the sort button'],
    venn: ['Tag match', 'Union / intersection switch for selected tags'],
    stack: ['All notes', 'Sidebar "All notes" row'],
    shuffle: ['Review', 'Sidebar "Review" row'],
    chart: ['Stats', 'Sidebar "Stats" row'],
    trash: ['Trash', 'Sidebar "Trash" row'],
    plus: ['New', 'New / add (menus and stepper +1)'],
    tag: ['Add tag', 'Add-tag entry'],
    'tag-off': ['Remove tag', 'Batch remove tag'],
    pin: ['Pin', 'Pin / unpin'],
    copy: ['Copy text', 'Copy button in the card action row'],
    pencil: ['Edit', 'Open in Obsidian to edit'],
    palette: ['Card color', 'Card color menu entry'],
    share: ['Share', 'Share the card as an image'],
    reset: ['Reset', 'Reset-to-default button in settings'],
    close: ['Close', 'Close / clear popovers and inputs'],
    upload: ['Upload image', 'Upload tile for the corner icon'],
    clock: ['Time', 'Card time and sort by updated'],
    calendar: ['Date', 'Card date, sort by created, date filter'],
    check: ['Done', 'Copy success and selection feedback'],
    flame: ['Streak', 'Streak badge on the review page'],
    minus: ['Decrease', 'Stepper minus one'],
    'arrow-down': ['Down', 'Descending item in the sort direction menu'],
    'arrow-up': ['Up', 'Ascending item in the sort direction menu'],
    'chevron-down': ['Expand', 'Dropdown / expand and collapse'],
    'chevron-left': ['Previous', 'Previous card in review'],
    'chevron-right': ['Next', 'Next card in review'],
  } satisfies Record<ConfigurableIconName, readonly [name: string, desc: string]>,

  /** Lucide icon search aliases (empty in en — ids are already English) */
  iconAlias: (_id: string): readonly string[] => [],

  /** The body-length bins (indices match charBins in stats.ts); numbers come from charBin above */
  charBin,

  /** The four tags-per-entry bins (indices match tagCountBuckets) */
  tagCountBin: ['No tags', '1 tag', '2 tags', '3+ tags'],

  /** Locations per note, four bins (v0.9.33, index-aligned with locCountBuckets) */

  /** Sidebar tag sort keys (v0.9.18). The popover renders them in TAG_SORT_KEYS order */
  tagSort: {
    count: 'Count',
    attachments: 'Attachments',
    name: 'Name',
  } satisfies Record<TagSortKey, string>,

  /** Sidebar tag filter · time group (v0.9.18) */
  tagTimeFilter: {
    all: 'All',
    '7d': 'Within 7 days',
    '30d': 'Within 30 days',
    '90d': 'Within 90 days',
    older: 'Older',
  } satisfies Record<TagTimeFilter, string>,

  /** Sidebar tag filter · attachments group (v0.9.18) */
  tagAttachmentFilter: {
    all: 'All',
    with: 'With images',
    without: 'Text only',
  } satisfies Record<TagAttachmentFilter, string>,

  /** Combining multiple selected tags (2026-10-12): the two option names in the
   *  popover right of the filter input. `union` = the default (ADR-004 §5),
   *  `intersection` = the new opt-in. Each row's rule lives in
   *  copy.tags.matchUnionHint / matchIntersectionHint — names stay one line long. */
  tagMatch: {
    union: 'Union',
    intersection: 'Intersection',
  } satisfies Record<TagMatchMode, string>,

}
