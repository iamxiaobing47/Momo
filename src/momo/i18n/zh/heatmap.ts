/**
 * 活跃度热力图（侧栏滚动窗口）+ 统计页活跃度日历（自然年）共用。
 * 两者的数据与色阶本就是同一套口径（见 StatsHeatmap.tsx 顶部注释），文案没理由各写一份。
 */
export const heatmap = {
  /** 侧栏区块标题 */
  title: '活跃度',
  /**
   * 侧栏副标题：未选历史月时写 `当前月份`；选了历史月后只写终点年月。
   * 热力图 2026-12-07 起固定单月窗口（月份由切换 dialog 自选），不再有
   * 「最近 N 个月」的说法。
   */
  range: (end?: string): string => end ?? '当前月份',
  /** 右侧月份按钮与月份切换 dialog 的无障碍名 */
  switchMonth: '切换活跃度月份',
  /** 右侧月份按钮：把当前显示范围念进无障碍名 */
  monthButton: (current: string): string => `切换活跃度月份：${current}`,
  /** 月份 dialog 底栏：回到跟随本月的滚动窗口 */
  currentMonth: '本月',
  /** 统计页卡片标题 */
  calendarTitle: '活跃度日历',
  prevYear: '上一年',
  nextYear: '下一年',
  /** 色阶图例两端 */
  less: '少',
  more: '多',
  /** 格子悬浮提示：`9月28日 · 3 条`（日期 + 当日条数） */
  tip: (monthDay: string, count: number): string => `${monthDay} · ${count} 条`,
}
