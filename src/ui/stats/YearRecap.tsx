import { useMemo, useState } from 'react'
import { copy } from '../../momo/i18n'
import { parseDay } from '../../momo/dates'
import { computeYearRecap, yearRecapMonthDays, yearsWithEntries, type YearRecap as Recap } from '../../momo/stats'
import { removeInlineTags } from '../../momo/tags'
import type { MomoEntry } from '../../momo/types'
import { stripInlineMd } from '../card/title'
import { useTodayKey } from '../hooks/useTodayKey'
import { useUi } from '../store'
import { Icon } from '../shared/icons'
import { HabitCell } from './cells'
import type { StatsDrill } from './types'

// 年度回忆卡片（原 roadmap §8，已落地）：
//   · 能回看：卡头按「有记录的年份」翻页，任何一年的汇总都能重新打开；
//   · 能下钻：整年 / 最高产的一天 / 最高产的月份 / 常用标签 / 最长一篇，
//     点击带着筛选跳回全部笔记（或直接在 Obsidian 打开最长一篇）；
//   · 不写 vault：纯派生投影，不落盘、不生成图片、不改任何文件。
// 数据口径全在 `momo/stats/yearRecap.ts`（纯函数、可注入 now），本组件只做展示。

function firstLine(entry: MomoEntry): string {
  const line = entry.content.split('\n').find((l) => l.trim() !== '') ?? ''
  const plain = stripInlineMd(removeInlineTags(line.trim()))
  if (plain === '') return entry.name
  return plain.length > 28 ? `${plain.slice(0, 28)}…` : plain
}

function RecapBody({ recap, drill }: { recap: Recap; drill: StatsDrill }) {
  const caps = useUi((s) => s.caps)
  if (recap.total === 0) {
    return <div className="momo-recap-empty">{copy.statsPage.yearRecap.empty}</div>
  }
  const maxMonth = Math.max(1, ...recap.months)
  const bestDay = recap.bestDay
  const bestMonth = recap.bestMonth
  const longest = recap.longestNote
  return (
    <>
      <div className="momo-habit-grid momo-recap-grid">
        <HabitCell
          name={copy.statsPage.yearRecap.total}
          num={recap.total}
          unit={copy.common.unit.note}
          strong
          onDrill={() => drill.filterByDates(recap.days)}
        />
        <HabitCell
          name={copy.statsPage.yearRecap.activeDays}
          num={recap.activeDays}
          unit={copy.common.unit.day}
        />
        <HabitCell
          name={copy.statsPage.yearRecap.totalChars}
          num={recap.totalChars}
          unit={copy.common.unit.char}
        />
        <HabitCell
          name={copy.statsPage.yearRecap.longestStreak}
          num={recap.longestStreak}
          unit={copy.common.unit.day}
        />
        <HabitCell
          name={
            bestDay
              ? `${copy.statsPage.yearRecap.bestDay} · ${copy.date.monthDay(
                  Number(bestDay.day.slice(5, 7)),
                  Number(bestDay.day.slice(8, 10)),
                )}`
              : copy.statsPage.yearRecap.bestDay
          }
          num={bestDay?.count ?? 0}
          unit={copy.common.unit.note}
          onDrill={bestDay ? () => drill.filterByDates([bestDay.day]) : undefined}
        />
        <HabitCell
          name={
            bestMonth
              ? `${copy.statsPage.yearRecap.bestMonth} · ${copy.date.month(bestMonth.month)}`
              : copy.statsPage.yearRecap.bestMonth
          }
          num={bestMonth?.count ?? 0}
          unit={copy.common.unit.note}
          onDrill={
            bestMonth
              ? () =>
                  drill.filterByDates(
                    yearRecapMonthDays(recap.year, bestMonth.month).filter((d) => recap.days.includes(d)),
                  )
              : undefined
          }
        />
      </div>

      <div className="momo-recap-months" aria-hidden="true">
        {recap.months.map((count, i) => (
          <span key={i} className="momo-recap-month">
            <span
              className={`momo-recap-month-fill${count === 0 ? ' momo-recap-month-zero' : ''}`}
              style={{ height: `${count === 0 ? 2 : Math.max(8, Math.round((count / maxMonth) * 100))}%` }}
            />
          </span>
        ))}
      </div>

      {recap.topTags.length > 0 && (
        <div className="momo-recap-tags">
          <span className="momo-recap-section-label">{copy.statsPage.yearRecap.topTags}</span>
          <div className="momo-recap-tag-list">
            {recap.topTags.map((tag) => (
              <button
                key={tag.key}
                type="button"
                className="momo-recap-tag"
                aria-label={copy.statsPage.drill.tag(tag.displayPath)}
                onClick={() => drill.filterByTag(tag.key)}
              >
                <span>#{tag.displayPath}</span>
                <span className="momo-recap-tag-count">{tag.count}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {longest && (
        <button
          type="button"
          className="momo-recap-longest"
          onClick={() => caps?.openInEditor(longest.path)}
        >
          <span className="momo-recap-section-label">{copy.statsPage.yearRecap.longestNote}</span>
          <span className="momo-recap-longest-title">{firstLine(longest)}</span>
        </button>
      )}
    </>
  )
}

export function YearRecap({ entries, drill }: { entries: readonly MomoEntry[]; drill: StatsDrill }) {
  const today = useTodayKey()
  const now = useMemo(() => parseDay(today), [today])
  const years = useMemo(() => yearsWithEntries(entries, now), [entries, now])
  const [picked, setPicked] = useState<number | null>(null)
  const year = picked !== null && years.includes(picked) ? picked : (years[0] ?? now.getFullYear())
  const yearIdx = years.indexOf(year)
  const recap = useMemo(() => computeYearRecap(entries, year, now), [entries, year, now])

  const step = (delta: number): void => {
    const next = years[yearIdx + delta]
    if (next !== undefined) setPicked(next)
  }

  return (
    <section className="momo-stats-card momo-recap-card">
      <div className="momo-card-head">
        <span className="momo-card-title">{copy.statsPage.yearRecap.title}</span>
        <div className="momo-recap-years">
          {years.length > 1 && (
            <button
              type="button"
              className="momo-recap-nav"
              aria-label={copy.statsPage.yearRecap.prev}
              disabled={yearIdx >= years.length - 1}
              onClick={() => step(1)}
            >
              <Icon name="chevron-left" size={14} />
            </button>
          )}
          <span className="momo-recap-year">{copy.statsPage.yearRecap.year(year)}</span>
          {years.length > 1 && (
            <button
              type="button"
              className="momo-recap-nav"
              aria-label={copy.statsPage.yearRecap.next}
              disabled={yearIdx <= 0}
              onClick={() => step(-1)}
            >
              <Icon name="chevron-right" size={14} />
            </button>
          )}
        </div>
      </div>
      <RecapBody recap={recap} drill={drill} />
    </section>
  )
}
