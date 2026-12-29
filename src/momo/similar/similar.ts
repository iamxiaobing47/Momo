// 相似 Momo（ADR-005 本地智能第 3 项）：纯本地、确定性、只读的相似度排序。
//
// 形态：卡片下方「相关」最多 3 条（ui/card/CardRelated.tsx）。
// 算法：正文归一化后的**字符 bigram** TF-IDF 余弦相似度（CJK 用 bigram 即
// 「两个字一组」的常见做法；拉丁字符同样按 bigram 处理，无需分词库 / 新依赖）。
//
// 硬约束（ADR-005 §1）：
//   · 离线 / 确定性：不联网、无随机；同样输入 → 同样输出（并列按 path 升序）；
//   · 只读：只读条目内容，不写回、不落盘；
//   · 零新依赖：纯 TS 手写；
//   · 不拖慢交互：**限定窗口**（只看最近 `SIMILAR_WINDOW` 条，默认 300——与
//     roadmap §1「库内 300+ 条后才看得出价值、算法必须限定窗口」同口径）；
//     索引按 entries 数组引用缓存（WeakMap），单条查询结果也按索引缓存——同一次
//     列表渲染里 N 张可见卡只付一遍索引构建，重复渲染零成本。
//
// 为什么不用 Jaccard：常见 bigram（「一个」「我们」）在短笔记里占比很高，Jaccard
// 会把两条只是都写了「今天」的笔记判成高相似；TF-IDF 把高频 bigram 的权重压低，
// 留下真正有辨识度的词面重合。短于 2 字的正文没有 bigram → 不参与相似匹配。

import type { MomoEntry } from '../types'
import { searchableContentOf } from '../core'
import { compareTimeKey } from '../dates'

/** 参与比较的候选窗口大小（最近 N 条） */
export const SIMILAR_WINDOW = 300
/** 每张卡最多展示几条相关 */
export const SIMILAR_TOP = 3
/** 相似度门槛（TF-IDF 余弦，0..1）；低于它的不展示，避免「相关」全是噪声 */
export const SIMILAR_MIN_SCORE = 0.12
/** 单条正文参与 bigram 化的最大字符数（长文截断，保证最坏情况可预期） */
const MAX_TEXT_CHARS = 4000

export interface SimilarMatch {
  entry: MomoEntry
  /** TF-IDF 余弦相似度（0..1） */
  score: number
}

interface Doc {
  entry: MomoEntry
  /** 归一化后的 tf-idf 向量（单位向量） */
  vec: Map<string, number>
}

interface Index {
  entries: readonly MomoEntry[]
  window: number
  docs: Map<string, Doc>
  idf: Map<string, number>
  /** 默认窗口的 idf 查询（窗口外条目的新词用平滑上限） */
  defaultIdf: number
  /** path → 查询结果缓存（只缓存默认 limit/minScore 口径） */
  results: Map<string, SimilarMatch[]>
}

/** 正文 → bigram 词频（已剥 Markdown 标记 / 行内标签 / 空白，小写） */
function bigramTf(content: string): Map<string, number> {
  const text = searchableContentOf(content).slice(0, MAX_TEXT_CHARS)
  const tf = new Map<string, number>()
  for (let i = 0; i + 1 < text.length; i++) {
    const g = text.slice(i, i + 2)
    tf.set(g, (tf.get(g) ?? 0) + 1)
  }
  return tf
}

function makeIndex(entries: readonly MomoEntry[], window: number): Index {
  // 窗口 = 最近 N 条（createdAt 倒序；并列按 path 升序保证确定性）
  const sorted = [...entries].sort(
    (a, b) => compareTimeKey(b.createdAt, a.createdAt) || a.path.localeCompare(b.path),
  )
  const picked = sorted.slice(0, Math.max(0, window))
  const tfs = picked.map((entry) => ({ entry, tf: bigramTf(entry.content) }))
  const df = new Map<string, number>()
  for (const { tf } of tfs) {
    for (const g of tf.keys()) df.set(g, (df.get(g) ?? 0) + 1)
  }
  const n = picked.length
  const idf = new Map<string, number>()
  for (const [g, count] of df) idf.set(g, Math.log((n + 1) / (count + 1)) + 1)
  const defaultIdf = Math.log(n + 1) + 1
  const docs = new Map<string, Doc>()
  for (const { entry, tf } of tfs) {
    docs.set(entry.path, { entry, vec: tfidfVec(tf, idf, defaultIdf) })
  }
  return { entries, window, docs, idf, defaultIdf, results: new Map() }
}

/** tf → 归一化 tf-idf 单位向量（空文本返回空 Map） */
function tfidfVec(tf: Map<string, number>, idf: Map<string, number>, defaultIdf: number): Map<string, number> {
  const raw = new Map<string, number>()
  let norm = 0
  for (const [g, count] of tf) {
    const w = count * (idf.get(g) ?? defaultIdf)
    if (w <= 0) continue
    raw.set(g, w)
    norm += w * w
  }
  if (norm === 0) return new Map()
  const inv = 1 / Math.sqrt(norm)
  const vec = new Map<string, number>()
  for (const [g, w] of raw) vec.set(g, w * inv)
  return vec
}

/** entries 引用 → 索引缓存（WeakMap：entries 换新数组自动失效，不泄漏） */
const indexCache = new WeakMap<readonly MomoEntry[], Index>()

function getIndex(entries: readonly MomoEntry[], window: number): Index {
  const cached = indexCache.get(entries)
  if (cached && cached.window === window) return cached
  const idx = makeIndex(entries, window)
  if (window === SIMILAR_WINDOW) indexCache.set(entries, idx)
  return idx
}

/**
 * 找与 `targetPath` 最相似的条目（默认窗口最近 300 条、最多 3 条、分数 ≥ 门槛）。
 * 结果按分数降序、并列按 path 升序；不包含目标自身；窗口外的目标也可查（用它自己
 * 现算的词向量与窗口内条目比）。
 */
export function similarEntries(
  entries: readonly MomoEntry[],
  targetPath: string,
  opts?: { window?: number; limit?: number; minScore?: number },
): SimilarMatch[] {
  const window = opts?.window ?? SIMILAR_WINDOW
  const limit = opts?.limit ?? SIMILAR_TOP
  const minScore = opts?.minScore ?? SIMILAR_MIN_SCORE
  if (limit <= 0) return []
  const idx = getIndex(entries, window)
  const useCache = window === SIMILAR_WINDOW && limit === SIMILAR_TOP && minScore === SIMILAR_MIN_SCORE
  if (useCache) {
    const hit = idx.results.get(targetPath)
    if (hit) return hit
  }
  // 目标向量：在窗口里就用索引里的；不在窗口里（老条目）现算一份，idf 沿用窗口口径
  let targetVec: Map<string, number> | undefined = idx.docs.get(targetPath)?.vec
  if (!targetVec) {
    const target = entries.find((e) => e.path === targetPath)
    if (!target) return []
    targetVec = tfidfVec(bigramTf(target.content), idx.idf, idx.defaultIdf)
  }
  const out: SimilarMatch[] = []
  if (targetVec.size > 0) {
    for (const [path, doc] of idx.docs) {
      if (path === targetPath) continue
      // 只遍历较短的向量做点积（两个都是单位向量）；同时数共享 bigram 数——
      // 只有 1 个罕见 bigram 重合的短笔记不配叫「相关」（防偶然撞词）。
      let dot = 0
      let shared = 0
      const [small, large] = targetVec.size <= doc.vec.size ? [targetVec, doc.vec] : [doc.vec, targetVec]
      for (const [g, w] of small) {
        const other = large.get(g)
        if (other !== undefined) {
          dot += w * other
          shared++
        }
      }
      if (dot >= minScore && shared >= 2) out.push({ entry: doc.entry, score: dot })
    }
  }
  out.sort((a, b) => b.score - a.score || a.entry.path.localeCompare(b.entry.path))
  const top = out.slice(0, limit)
  if (useCache) idx.results.set(targetPath, top)
  return top
}
