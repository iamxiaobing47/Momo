// 语义图标的分组（设置页「图标」卡的展示顺序）。
//
// 分组键是「这枚图标出现在界面的哪一块」，不是「形状像什么」——用户要在
// 设置页里找到某枚图标，靠的是「我记得它在顶栏见过」，不是「我记得它是圆的」。
// 每组内的顺序 = 用户扫视界面的顺序（顶栏从左到右 → 侧栏从上到下 → 卡片操作
// 从左到右 → 日期 / 状态 → 方向与翻页）。
//
// 为什么住在 momo 层：`i18n/*/meta.ts` 的 `iconGroup: Record<IconGroupId, string>`
// 要用这个联合类型做编译锚（漏一个组名编译不过）；momo 不能向上 import views。
//
// 2026-12-29（P3 落地）：2.0.0 移除地点 / 星球 / 网格档之后，有 7 枚语义图标
// 已经零消费者（grid / more / chevron-up / info / mappin / mappin-off / globe），
// 一并从 IconName / PATHS / ICON_NAMES 剪掉——设置页不再列出「换了也没地方生效」
// 的槽位；`CONFIGURABLE_ICON_NAMES` 从 40 枚收成 33 枚，分组表按这 33 枚铺满。

import type { ConfigurableIconName } from './icons'

/** 分组 id 联合（`satisfies` 会把 ICON_GROUPS 里的每个 id 卡在这个联合内） */
export type IconGroupId = 'topbar' | 'sidebar' | 'card' | 'meta' | 'direction'

/** 五个分组（顺序即设置页展示顺序；名字在 `copy.meta.iconGroup`） */
export const ICON_GROUPS = [
  {
    id: 'topbar',
    icons: ['rows', 'focus', 'filter', 'search', 'select', 'sort-desc', 'sort-asc', 'venn'],
  },
  {
    id: 'sidebar',
    icons: ['stack', 'shuffle', 'chart', 'trash'],
  },
  {
    id: 'card',
    icons: ['plus', 'tag', 'tag-off', 'pin', 'copy', 'pencil', 'palette', 'share', 'reset', 'close', 'upload'],
  },
  {
    id: 'meta',
    icons: ['clock', 'calendar', 'check', 'flame', 'minus'],
  },
  {
    id: 'direction',
    icons: ['arrow-down', 'arrow-up', 'chevron-down', 'chevron-left', 'chevron-right'],
  },
] as const satisfies readonly { id: IconGroupId; icons: readonly ConfigurableIconName[] }[]

/** 分组 id 列表（运行期遍历 / 测试用） */
export const ICON_GROUP_IDS: readonly IconGroupId[] = ICON_GROUPS.map((g) => g.id)

// 编译期守卫：可配置的语义图标必须**全部**落进某一组，否则设置页会漏掉它
// （漏登记 = 用户找不到这枚图标，但编译一声不响）。形式同 icons.ts 的
// `_MissingIcon`：`export` 只为消掉「未使用」告警。
type _GroupedIcon = (typeof ICON_GROUPS)[number]['icons'][number]
type _MissingGroupedIcon = Exclude<ConfigurableIconName, _GroupedIcon>
type _AssertNever<T extends never> = T
export type _AllConfigurableIconsGrouped = _AssertNever<_MissingGroupedIcon>
