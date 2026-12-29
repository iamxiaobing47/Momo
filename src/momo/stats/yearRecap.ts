// 年度回忆（原 roadmap §8，已落地）：纯本地、确定性、只读的年度汇总。
//
// 旧实现（v0.7.1 移除）把统计画成 PNG 塞剪贴板，产物一次性、不能回看也不能下钻。
// 这次重做的硬要求：能回看（按年份翻）、能下钻（点击指标回列表筛）、不写 vault。
// 本模块只负责「按年汇总」的纯计算——不 import obsidian、不读写文件、零新依赖；
// UI 在 `src/ui/stats/YearRecap.tsx`，只做展示与下钻接线。
//
// 口径：
//   · 日期只认 `createdAt` 折算的本地日历日（`dayKey`，与热力图 / 统计页一致）；
//     无效日期不进年度回忆（它们没有可归属的年份）。
//   · 未来日期（预写条目）不计入：与 `computeStats` 的「今天及以前」口径一致。
//   · 字数 = 正文 trim 后的字符数（与统计页字数口径一致）。
//   · 标签按身份键（`tagKey`）去重计数，显示名取首次出现的原样写法。

import { dayDiff, localDay, pad2 } from '../dates'
import { tagKey } from '../tags'
import { safeDay } from './window'
import type { MomoEntry } from '../types'

export interface YearRecapTopTag {
  /** 身份键（点击下钻用 `filterByTag(key)`） */
  key: string
  /** 显示路径（首次出现的原样写法） */
  displayPath: string
  /** 这一年的条目里含该标签的条数（每条去重） */
  count: number
}

export interface YearRecap {
  year: number
  total: number
  activeDays: number
  totalChars: number
  longestStreak: number
  bestMonth: { month: number; count: number } | null
  bestDay: { day: string; count: number } | null
  topTags: YearRecapTopTag[]
  longestNote: MomoEntry | null
  firstDay: string | null
  lastDay: string | null
  /** 12 个月份的条数（下标 0 = 1 月） */
  months: number[]
  /** 这一年有记录的日期键（升序；下钻整年 / 某月用） */
  days: string[]
}

/** 有效日期键：与统计页 `safeDay` 同一把尺（无效 / 滚动脏键返回 null） */
function validDayOf(entry: MomoEntry): string | null {
  return safeDay(entry.createdAt)
}

/** 有记录的年份（降序；未来日期不计）。空库返回 []。 */
export function yearsWithEntries(entries: readonly MomoEntry[], now: Date = new Date()): number[] {
  const today = localDay(now)
  const years = new Set<number>()
  for (const e of entries) {
    const day = validDayOf(e)
    if (day === null || day > today) continue
    years.add(Number(day.slice(0, 4)))
  }
  return [...years].sort((a, b) => b - a)
}

/** 某一年的年度回忆汇总（无记录时返回 total=0 的骨架，调用方渲染空态）。 */
export function computeYearRecap(
  entries: readonly MomoEntry[],
  year: number,
  now: Date = new Date(),
): YearRecap {
  const today = localDay(now)
  const prefix = `${year}-`
  const months = Array.from({ length: 12 }, () => 0)
  const dayCounts = new Map<string, number>()
  const tagCounts = new Map<string, { displayPath: string; count: number }>()
  let total = 0
  let totalChars = 0
  let longestNote: MomoEntry | null = null
  let longestChars = -1

  for (const e of entries) {
    const day = validDayOf(e)
    if (day === null || !day.startsWith(prefix) || day > today) continue
    total++
    const chars = e.content.trim().length
    totalChars += chars
    if (chars > longestChars || (chars === longestChars && longestNote !== null && e.path < longestNote.path)) {
      longestChars = chars
      longestNote = e
    }
    const month = Number(day.slice(5, 7)) - 1
    if (month >= 0 && month < 12) months[month]++
    dayCounts.set(day, (dayCounts.get(day) ?? 0) + 1)
    const seen = new Set<string>()
    for (const tag of e.tags) {
      const key = tagKey(tag)
      if (key === '' || seen.has(key)) continue
      seen.add(key)
      const cur = tagCounts.get(key)
      if (cur) cur.count++
      else tagCounts.set(key, { displayPath: tag, count: 1 })
    }
  }

  const days = [...dayCounts.keys()].sort()
  let longestStreak = 0
  let run = 0
  let prev: string | null = null
  for (const day of days) {
    run = prev !== null && dayDiff(prev, day) === 1 ? run + 1 : 1
    if (run > longestStreak) longestStreak = run
    prev = day
  }

  let bestDay: { day: string; count: number } | null = null
  for (const day of days) {
    const count = dayCounts.get(day) ?? 0
    if (bestDay === null || count > bestDay.count || (count === bestDay.count && day < bestDay.day)) {
      bestDay = { day, count }
    }
  }

  let bestMonth: { month: number; count: number } | null = null
  for (let i = 0; i < 12; i++) {
    const count = months[i]
    if (count === 0) continue
    if (bestMonth === null || count > bestMonth.count) bestMonth = { month: i + 1, count }
  }

  const topTags: YearRecapTopTag[] = [...tagCounts.entries()]
    .map(([key, v]) => ({ key, displayPath: v.displayPath, count: v.count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .slice(0, 5)

  return {
    year,
    total,
    activeDays: days.length,
    totalChars,
    longestStreak,
    bestMonth,
    bestDay,
    topTags,
    longestNote,
    firstDay: days[0] ?? null,
    lastDay: days[days.length - 1] ?? null,
    months,
    days,
  }
}

/** 某年某月覆盖的日期键（供下钻；双闭自然月） */
export function yearRecapMonthDays(year: number, month: number): string[] {
  const out: string[] = []
  const end = new Date(year, month, 0).getDate()
  for (let d = 1; d <= end; d++) out.push(`${year}-${pad2(month)}-${pad2(d)}`)
  return out
}
