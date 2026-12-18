// 首次安装播种卡的内容（2026-10-13 用户裁定）：正文 / 标签两样。
//
// 这两样是**写进用户 vault 的落盘内容**，不是界面文案——所以它们**不住在 i18n 字典里**，
// 两条守卫各说了一半理由：
// - `scripts/lint-copy.mjs` 的口径是「界面上一句人话都不许内联」，例外是「会落盘的
//   默认值」这一类（`DEFAULT_BRAND_NAME` 先例）——本文件的两个常量按同一口径登记在
//   那张白名单里（理由写在那张表旁边）；
// - `scripts/i18n-glyph-guard.test.mts` 挡的正是「ja 字典里混进简体专用字形」：把
//   中文标签塞进 `ja/panel.ts` 会当场红（「问候」的「问」就是日语新字体写成
//   「問」的那一类）。
//
// 三语同一张卡是用户裁决（「中英日都是 Hello World」）。将来若要按语言播种，
// 改这里 + 上面两条守卫的登记，别偷偷往 ja 字典里塞中文。

/** 卡片正文。空了也不会被清扫（标签同样算痕迹，见 `isBlankEntry`），
 *  但空 Momo 进不了索引（`readEntry` 把它滤掉）——播种卡当然要有内容。 */
export const FIRST_CARD_CONTENT = 'Hello World'

/** frontmatter 标签（写侧过 `normalizeTags`） */
export const FIRST_CARD_TAG = '问候'
