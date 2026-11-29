/**
 * 搜索归一化：把正文 / 查询词折叠成同一个「扁平可比串」。
 *
 * 搜索是**字面子串**匹配（`ui/store/matched.ts`），而正文是原始 Markdown——
 * 用户眼里连续的一句话，在原文里常被标记与换行切开：
 *
 *   这**是重点**            搜「这是重点」 ✗
 *   第一句 ⏎ 第二句          搜「第一句第二句」 ✗
 *   > 引用的话               搜「他说引用的话」 ✗
 *   ## 标题                  搜「## 标题」 ✗（标题符不是正文）
 *   见 [文档](https://…)     搜「见文档」 ✗
 *
 * 于是两侧走同一把尺子：
 *   ① 整行丢弃：代码围栏行、水平线、表格分隔行；
 *   ② 行首剥离：引用 / 标题 / 列表 / 任务框前缀（可叠加，如 `> - 项`）；
 *   ③ 行内剥离：链接只留文字、图片只留 alt、强调 / 删除线 / 高亮标记、裸 HTML
 *      标签、行内代码的反引号；
 *   ④ 去空白（换行 / 缩进 / 多空格一并消失）与表格竖线，最后小写。
 *
 * **对称性是唯一硬约束**：内容与查询必须走同一个函数——任何一侧多剥一层，
 * 「明明有却搜不到」就会原样回来。代码段里的标记也照剥（不特殊识别代码段）：
 * 代价是搜代码里的字面标记少一档，换来的是两侧口径完全一致（`__init__` 在两侧
 * 都归一成 `init`，只搜 `init` 照样命中）。逐段识别代码 / 保留行结构是渲染器的
 * 活；搜索要的只是「用户看得见的文字」的无序近似。
 *
 * 纯逻辑（不引 obsidian），查询词与条目正文共用。缓存按条目对象身份住在
 * `ui/store/caches.ts` 的 `searchHaystackOf`——这里不缓存，调用方决定。
 *
 * **只搜正文，不搜标签 / 地点**（用户裁定 2026-11-01）：条目的 `tags` / `locations`
 * 不参与匹配；行内 `#标签` 也要剥掉（`removeInlineTags`，与卡片渲染同一套口径——
 * 卡片正文本来就不显示它们）。地点没有行内形态、只活在 frontmatter，`content`
 * 天然不含它。注意这层不对称是**有意的**：查询词走 `searchTextOf` 不剥 `#标签`，
 * 否则搜「#读书」会被归一化成空串、退化成「不过滤」。
 */

import { removeInlineTags } from '../tags'

/** 代码围栏行（含语言标记与未闭合的尾围栏）整行丢弃 */
const FENCE_LINE_RE = /^[ \t]*(?:`{3,}|~{3,})[^\n]*$/gm

/** 水平线 / setext 下划线 / 表格分隔行整行丢弃 */
const RULE_LINE_RE =
  /^[ \t]*(?:(?:[-*_=][ \t]*){3,}|\|?[ \t]*:?-{3,}:?[ \t]*(?:\|[ \t]*:?-{3,}:?[ \t]*)*\|?)[ \t]*$/gm

/** 行首块级前缀：引用 / ATX 标题 / 列表 / 任务框；`+` 让 `> - 项` 这种叠加一次剥净 */
const BLOCK_PREFIX_RE =
  /^[ \t]*(?:(?:>[ \t]?)+|#{1,6}[ \t]+|(?:[-*+]|\d{1,9}[.)])[ \t]+|\[[ xX]\][ \t]+)+/gm

/** ATX 标题的收尾井号（`## 标题 ##`） */
const HEADING_TAIL_RE = /[ \t]+#+[ \t]*$/gm

/** 强调 / 删除线 / 高亮：成对分隔符连同标记换成内容（反引用保证开闭同种；
 *  `(?=\S)` 避免把 `2 * 3` 里的乘号吃成强调） */
const EMPHASIS_RE = /(\*{3}|\*{2}|\*|___|__|_|~~|==)(?=\S)([\s\S]*?)\1/g

/** 链接 / 图片 / 维基链接 / 裸 HTML 标签：有捕获组 = 保留里面的文字，无 = 整个丢掉 */
const LINK_RE =
  /!\[([^\]]*)\]\([^)]*\)|\[\[([^\]]*)\]\]|\[([^\]]*)\]\([^)]*\)|\[([^\]]*)\]\[[^\]]*\]|<[A-Za-z/!][^>]*>/g

/** 空白、表格竖线、行内代码的残留反引号（两侧都去，查询词同样受益） */
const BLANK_RE = /[\s|`]+/g

/** 条目正文 → 搜索用折叠串：先剥行内 `#标签`（与卡片渲染同一口径），再归一化 */
export function searchableContentOf(content: string): string {
  return searchTextOf(removeInlineTags(content))
}

/** 正文 / 查询词 → 归一化串（小写、无空白、无 Markdown 标记） */
export function searchTextOf(text: string): string {
  if (text === '') return ''
  let out = text
    .replace(FENCE_LINE_RE, '')
    .replace(RULE_LINE_RE, '')
    .replace(BLOCK_PREFIX_RE, '')
    .replace(HEADING_TAIL_RE, '')
  // 强调**要反复剥到不动**：`**粗 *斜* 体**` 一趟只削外层，内层 `*斜*` 留在结果里，
  // 用户搜「粗斜体」还是搜不到。嵌套通常一两层，给 4 趟上限兜圈（真循环不了——
  // 每趟都严格变短，是收敛的）；没有标记的正文第一趟就 no-op。
  for (let i = 0; i < 4; i++) {
    const next = out.replace(EMPHASIS_RE, '$2')
    if (next === out) break
    out = next
  }
  return out
    .replace(
      LINK_RE,
      (_m: string, img?: string, wiki?: string, link?: string, ref?: string): string =>
        img ?? wiki ?? link ?? ref ?? '',
    )
    .replace(BLANK_RE, '')
    .toLowerCase()
}
