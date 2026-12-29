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

/** 剥 Markdown 语法但**保留空白 / 换行**（查询语法解析前先走这一趟，`## 标题` 这种
 *  带空格的标题 / 列表查询才会先去掉前缀，剩下的词再按空格分 AND）。 */
function stripMarkdownSyntax(text: string): string {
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
  return out.replace(
    LINK_RE,
    (_m: string, img?: string, wiki?: string, link?: string, ref?: string): string =>
      img ?? wiki ?? link ?? ref ?? '',
  )
}

/** 正文 / 查询词 → 归一化串（小写、无空白、无 Markdown 标记） */
export function searchTextOf(text: string): string {
  if (text === '') return ''
  return stripMarkdownSyntax(text).replace(BLANK_RE, '').toLowerCase()
}

// ---- 查询语法（搜索增强）----
//
// 旧实现把整个查询串归一化成一个连续子串：搜「读书 笔记」被归一成「读书笔记」，
// 两词中间隔着别的字就永远搜不到。现在按**空格分词**（AND），支持三种写法：
//   · `词`       正词：正文归一化串里必须包含它；多个正词全部命中（AND）
//   · `"短语"`   短语：引号里的空白保留为一个整体（归一化后仍去空白，等价于连续匹配）
//   · `-词`      排除：正文归一化串里不能包含它（`-"短语"` 同理）
// 归一化仍统一走 searchTextOf（与正文同一把尺子）；纯空白查询 = 不过滤，
// 输入非空但归一化后什么都不剩（如 `---`、单独的 `-`、`""`）= 无命中（调用方判）。

/** 查询里的一个原始 token（未归一化） */
interface RawQueryToken {
  text: string
  negated: boolean
}

/** 空格分词 + 双引号短语 + 前导 `-` 排除；引号内支持 `\"` 转义 */
function tokenizeQuery(raw: string): RawQueryToken[] {
  const src = stripMarkdownSyntax(raw)
  const out: RawQueryToken[] = []
  let i = 0
  while (i < src.length) {
    while (i < src.length && /\s/.test(src[i])) i++
    if (i >= src.length) break
    let negated = false
    // 单个前导 `-` 才是排除；`--` / `---` 当字面 token（继续走 searchTextOf 归一化），
    // 保持旧口径「纯规则线 --- 归一化成空 → 无命中」而不是「排除 -- → 匹配全库」。
    if (src[i] === '-' && i + 1 < src.length && raw[i + 1] !== '-') {
      negated = true
      i++
    }
    let text = ''
    while (i < src.length && !/\s/.test(src[i])) {
      if (src[i] === '"') {
        i++
        while (i < src.length && src[i] !== '"') {
          if (src[i] === '\\' && i + 1 < src.length) {
            text += raw[i + 1]
            i += 2
          } else {
            text += src[i]
            i++
          }
        }
        if (i < src.length && src[i] === '"') i++
      } else {
        text += src[i]
        i++
      }
    }
    if (text !== '') out.push({ text, negated })
  }
  return out
}

export interface SearchQuery {
  /** 必须全部命中的正词（AND；已 searchTextOf 归一化） */
  include: string[]
  /** 必须全部不命中的排除词（已 searchTextOf 归一化） */
  exclude: string[]
}

/** 查询串 → 归一化后的正词 / 排除词列表（保序去重） */
export function parseSearchQuery(raw: string): SearchQuery {
  const include: string[] = []
  const exclude: string[] = []
  const seenInclude = new Set<string>()
  const seenExclude = new Set<string>()
  for (const tok of tokenizeQuery(raw)) {
    const term = searchTextOf(tok.text)
    if (term === '') continue
    if (tok.negated) {
      if (!seenExclude.has(term)) {
        seenExclude.add(term)
        exclude.push(term)
      }
    } else if (!seenInclude.has(term)) {
      seenInclude.add(term)
      include.push(term)
    }
  }
  return { include, exclude }
}

/** 查询是否没有任何有效词（纯空白 / 纯标记噪声如 `---` / `|`） */
export function searchQueryIsEmpty(q: SearchQuery): boolean {
  return q.include.length === 0 && q.exclude.length === 0
}

/** 归一化正文是否命中查询：正词全含（AND）、排除词全不含 */
export function matchesSearchText(haystack: string, q: SearchQuery): boolean {
  for (const term of q.include) if (!haystack.includes(term)) return false
  for (const term of q.exclude) if (haystack.includes(term)) return false
  return true
}

/**
 * 高亮用的正词表（不含排除词）：同时给「保留空白小写」与「归一化写法」两种候选，
 * 去重后按长度降序——这样 `"foo bar"` 在渲染后的 DOM 文本里也能找到对应片段
 * （渲染文本里没有 Markdown 标记，但可能保留空格）。
 */
export function searchHighlightTerms(raw: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const tok of tokenizeQuery(raw)) {
    if (tok.negated) continue
    for (const candidate of [tok.text.trim().toLowerCase(), searchTextOf(tok.text)]) {
      if (candidate === '' || seen.has(candidate)) continue
      seen.add(candidate)
      out.push(candidate)
    }
  }
  return out.sort((a, b) => b.length - a.length)
}
