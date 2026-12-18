/**
 * Activity heatmap (sidebar rolling window) + stats-page activity calendar.
 * Same data, same color scale, so one copy serves both.
 */
export const heatmap = {
  /** Sidebar section title */
  title: 'Activity',
  /**
   * Sidebar subtitle: `Current month` when following today; a picked historical month
   * shows its year and month. Since 2026-12-07 the heatmap is a fixed single-month
   * window (the month comes from the switch dialog), so there is no "Last N months".
   */
  range: (end?: string): string => end ?? 'Current month',
  /** Accessible name for the month button and its dialog */
  switchMonth: 'Switch activity month',
  /** Month button accessible name, including the visible range */
  monthButton: (current: string): string => `Switch activity month: ${current}`,
  /** Dialog footer: return to the rolling window that follows the current month */
  currentMonth: 'This month',
  /** Stats page card title */
  calendarTitle: 'Activity calendar',
  prevYear: 'Previous year',
  nextYear: 'Next year',
  /** Color scale legend ends */
  less: 'Less',
  more: 'More',
  /** Cell hover tip: `Sep 28 · 3 notes` (date + that day's count) */
  tip: (monthDay: string, count: number): string => `${monthDay} · ${count} notes`,
}
