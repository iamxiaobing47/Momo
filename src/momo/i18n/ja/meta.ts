/**
 * **列挙型に結びついた**表示メタデータ（配色名、アイコン名、統計グループ名…）。
 *
 * `Record<列挙, …>` で宣言するので、「列挙にメンバーを足したのに文言を書き忘れる」
 * とコンパイルで弾かれる。
 */
import type { BrandIcon, CardColor, ColorScheme, FontPackId, FontRole, StatsGroupKey, TagMatchMode, TagSortKey } from '../../types'
import type { TagAttachmentFilter, TagTimeFilter } from '../../tags'
import type { ConfigurableIconName, IconGroupId } from '../../icons'
import { CHAR_BIN_UPPER } from '../../stats/constants'

/**
 * 文字数分布の段ラベル：数字はすべて **CHAR_BIN_UPPER から派生**（BUG-105b）。
 * 上界は「含む」なので最終段は ≥ 801 —— 手で写した「800字以上」は 800 を
 * 隣り合う二つの段に出現させ、ドリルダウンの絞り込み（≥ 801）と画面上で食い違っていた。
 * 数字は一つの真源から来るので写し間違いは物理的に起こらず、変更は
 * constants.ts の一箇所で済む。
 */
const charBin: string[] = [
  ...CHAR_BIN_UPPER.map((upper, i) =>
    i === 0 ? `≤ ${upper}字` : `${CHAR_BIN_UPPER[i - 1] + 1}–${upper}字`,
  ),
  `${CHAR_BIN_UPPER[CHAR_BIN_UPPER.length - 1] + 1}字以上`,
]

export const meta = {
  /** 統計ページの5グループの見出し（順序は types.ts の STATS_GROUPS 次第） */
  statsGroup: {
    output: 'アウトプット',
    rhythm: '記録のリズム',
    tagSystem: 'タグ体系',
    content: '内容とふりかえり',
  } satisfies Record<StatsGroupKey, string>,

  /** 配色スキーム：名前 + 一言説明（スキームカードの主・副テキスト）。
   *  鍵の順序 = 表示順（COLOR_SCHEMES）：2026-10-11 から先頭の mist-blue（霧藍）がデフォルト。
   *  2026-10-12 の改名で id はスキーム名そのものの英語に（notion→mist-blue …）——表示名は変更なし。 */
  colorScheme: {
    'mist-blue': {
      name: '霧藍',
      desc: '純白のベース + 細いグレーの線 + 霧藍のアクセント。',
    },
    'moss-green': {
      name: '苔緑',
      desc: '冷灰白のベース + 白いカード + 青緑のテーマ。',
    },
    'clam-white': {
      name: '蛤白',
      desc: '温かな蛤の紙色 + 石青の操作色 + 朱砂のアクティビティ。敦煌の鉱物顔料。',
    },
    stepfun: {
      name: 'StepFun',
      desc: '晴空青の紙面 + 電光ステップブルー + ミント→シアン→青→紫のアクティビティ、右上是ピクセル紫。',
    },
    'ink-night': {
      name: '墨夜',
      desc: '濃炭のベース + 明るい文字 + 琥珀のテーマ（ダーク）。',
    },
  } satisfies Record<ColorScheme, { name: string; desc: string }>,

  /** カードのマーキング色（2026-12-07）：固定六色。色見本メニューの読み上げ名。 */
  cardColor: {
    yellow: '黄',
    orange: 'オレンジ',
    red: '赤',
    green: '緑',
    blue: '青',
    purple: '紫',
  } satisfies Record<CardColor, string>,

  /** 左上のブランドアイコン名（名前は短く。「デフォルト」は名前に書かない） */
  brandIcon: {
    leaf: '葉',
    stack: '三段の山',
    flame: '炎',
    pencil: '鉛筆',
    tag: 'タグ',
    clock: '時計',
    shuffle: 'シャッフル',
    chart: '棒グラフ',
  } satisfies Record<BrandIcon, string>,

  /** Obsidian のフォント役割名（v1.0.0、id = types/prefs.ts の FONT_ROLES。
   *  Record 全キー保証——1 つでも欠けたらコンパイルエラー）。Obsidian の
   *  「外観」にある三つのフォント設定に対応する。2026-10-13 ユーザー要望
   *  「デフォルトと等幅の2つだけ」により、インターフェース / 本文の2枠は設定
   *  ページから退役（盤上の古い値は引き続き有効、prefs.ts の RETIRED_FONT_ROLES
   *  参照）——辞書に残るは等幅のみ。 */
  fontRole: {
    monospace: '等幅',
  } satisfies Record<FontRole, string>,

  /** オープンソース字体パックの名前（2026-10-13、按需ダウンロードで复活した内置
   *  字体；id = types/prefs.ts の FontPackId、包表は momo/fonts/pack.ts）。名前は
   *  短く——タイルの名前行の内容枠は 94px（BUG-87 の截断教训）。 */
  fontPack: {
    wenkai: '霞鶩文楷',
    'noto-sans': 'Noto Sans SC',
    'noto-serif': 'Noto Serif SC',
    'jetbrains-mono': 'JetBrains Mono',
  } satisfies Record<FontPackId, string>,

  /** アイコンカードのグループ名（2026-12-29 P3；グループ表は momo/icons/iconGroups.ts） */
  iconGroup: {
    topbar: 'ビューとトップバー',
    sidebar: 'サイドバー',
    card: 'カード操作',
    meta: '日付・件数・状態',
    direction: '方向とページ送り',
  } satisfies Record<IconGroupId, string>,

  /** 設定できる各セマンティックアイコンの行名と用途（アイコンカードの行内容） */
  iconName: {
    rows: ['リスト', '「リスト」ビューのボタン'],
    focus: ['フォーカス', '「フォーカス」ビューのボタン'],
    filter: ['絞り込み', 'フィルター保存とサイドバーのタグ絞り込み'],
    search: ['検索', '検索ボックスの先頭アイコン'],
    select: ['複数選択', 'トップバーの複数選択スイッチ'],
    'sort-desc': ['並べ替え · 新しい順', '並べ替えボタンの向き矢印'],
    'sort-asc': ['並べ替え · 古い順', '並べ替えボタンの向き矢印'],
    venn: ['タグの組み合わせ', '選択タグの和集合 / 積集合の切り替え'],
    stack: ['すべてのノート', 'サイドバー「すべてのノート」行'],
    shuffle: ['ランダム振り返り', 'サイドバー「振り返り」行'],
    chart: ['統計', 'サイドバー「統計」行'],
    trash: ['ゴミ箱', 'サイドバー「ゴミ箱」行'],
    plus: ['新規', '新規 / 追加（メニューとステッパーの +1）'],
    tag: ['タグを追加', 'タグ追加の入口'],
    'tag-off': ['タグを削除', '一括タグ削除'],
    pin: ['ピン留め', 'ピン留め / 解除'],
    copy: ['本文をコピー', 'カード操作行のコピーボタン'],
    pencil: ['編集', 'Obsidian で開いて編集'],
    palette: ['マーク色', 'カードのマーク色メニューの入口'],
    share: ['共有', 'カードを画像として共有'],
    reset: ['既定に戻す', '設定ページの既定に戻すボタン'],
    close: ['閉じる', 'ポップアップと入力欄を閉じる / 消す'],
    upload: ['画像をアップロード', '左上アイコンのアップロード枠'],
    clock: ['時刻', 'カードの時刻と更新順の並べ替え'],
    calendar: ['日付', 'カードの日付、作成順の並べ替え、日付絞り込み'],
    check: ['完了', 'コピー成功と選択のフィードバック'],
    flame: ['連続記録', '振り返りページの連続記録マーク'],
    minus: ['減らす', 'ステッパーを 1 段減らす'],
    'arrow-down': ['下', '並べ替え方向メニューの降順項目'],
    'arrow-up': ['上', '並べ替え方向メニューの昇順項目'],
    'chevron-down': ['展開', 'ドロップダウン / 展開と折りたたみ'],
    'chevron-left': ['前へ', '振り返りの前のカード'],
    'chevron-right': ['次へ', '振り返りの次のカード'],
  } satisfies Record<ConfigurableIconName, readonly [name: string, desc: string]>,

  /** Lucide アイコンの検索別名（ja は空 — id がそのまま英語） */
  iconAlias: (_id: string): readonly string[] => [],

  /** 文字数分布の5段（添字は stats.ts の charBins と対応）；数字は上の charBin から派生 */
  charBin,

  /** 1件あたりのタグ数の4段（tagCountBuckets の添字と対応） */
  tagCountBin: ['タグなし', '1個', '2個', '3個以上'],

  /** ノート一件あたりの場所数の四段（v0.9.33、locCountBuckets と添字対応） */

  /** サイドバーのタグ並べ替えキー名（v0.9.18）。TAG_SORT_KEYS の順に表示 */
  tagSort: {
    count: '件数',
    attachments: '添付数',
    name: '名前',
  } satisfies Record<TagSortKey, string>,

  /** サイドバーのタグ絞り込み · 最近の使用（v0.9.18） */
  tagTimeFilter: {
    all: 'すべて',
    // 「以内」不能省：光写『7日』在日语里最自然的读法是『7天前那一天』，
    // 与口径（最近 7 天之内）相反（BUG-32；zh『7 天内』/ en『Within 7 days』同义）
    '7d': '7日以内',
    '30d': '30日以内',
    '90d': '90日以内',
    older: 'それ以前',
  } satisfies Record<TagTimeFilter, string>,

  /** サイドバーのタグ絞り込み · 添付（v0.9.18） */
  tagAttachmentFilter: {
    all: 'すべて',
    with: '画像あり',
    without: 'テキストのみ',
  } satisfies Record<TagAttachmentFilter, string>,

  /** 複数選択タグの組み合わせ（2026-10-12）：絞り込み入力欄の右のポップアップにある
   *  2つの選択肢名。`union` = 和集合（既定値、ADR-004 §5）、`intersection` = 積集合（新規）。
   *  各行の説明は copy.tags.matchUnionHint / matchIntersectionHint——名前は一行に収まる長さで。 */
  tagMatch: {
    union: '和集合',
    intersection: '積集合',
  } satisfies Record<TagMatchMode, string>,

}
