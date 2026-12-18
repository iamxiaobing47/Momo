import { useShallow } from 'zustand/react/shallow'
import { useUi } from '../../store'
import { copy } from '../../../momo/i18n'
import { Icon } from '../../shared/icons'
import type { IconName } from '../../shared/icons'
import { Segmented, type SegmentedItem } from '../../kit'
import { TextButton } from '../../kit'
import { DENSITY_VIEWS } from '../../registry/densityViews'
import type { ViewId } from '../../../momo/types'
import { SortControl } from './SortControl'

// 列表模式的顶栏控件：搜索 + 视图分段 + 排序 + 进入多选。
// 从 shell/Topbar.tsx 拆出（Topbar 只按 mode 分发，自身不再订阅这些字段）。
//
// 排序那一格 v0.9.19 起是独立组件 SortControl（一颗图标按钮 + 两段式弹层）：
// 原来是「排序依据」文字分段 + 方向文字按钮并排，合计 238px，是本排最占宽的一块。

/**
 * 视图 id → 顶栏那颗按钮的图标（形状来自注册表的 manifest）。
 * 查不到就抛，与 CardFlow 找不到视图时同一口径：**不静默回退**——回退会把
 * 「加了密度档却漏登记 manifest」这件事藏进界面里（图标悄悄变成列表那一枚）。
 * 注册表的 `_MissingDensity` 守卫本该在编译期拦下这种情况，这是运行时的第二道。
 */
function iconOfView(id: ViewId): IconName {
  const view = DENSITY_VIEWS.find((x) => x.id === id)
  if (!view) throw new Error(`density view not registered: ${id}`)
  return view.icon
}

/** 视图 id → 顶栏那颗按钮的无障碍名 */
function ariaOfView(id: ViewId): string {
  return copy.panel.density[id]
}

/**
 * 视图分段：顶栏那排视图图标按钮，**按用户配置渲染**（v0.9.17）。
 *
 * 显示哪几档、按什么顺序，全部读 `prefs.densityViews`（设置页「视图」卡里开关 +
 * 上移 / 下移）。图标由 `DENSITY_VIEWS` 提供，所以加一档密度只需改注册表，不必回来
 * 动这里。
 *
 * `filter(v => v.on)` 的空结果由上游兜住：sanitizeDensityViews 保证至少一档密度
 * 开着（全关整体回默认），store 初值与启动回灌都过它。这里不叠防御性回退——
 * 那只会把「上游漏了收口」这个真问题藏起来。
 *
 * **是幂等的 select，不是 toggle**（BUG-139，2026-10-09 用户裁定「多次点击视图
 * 选择，保持原地不动」）：点当前那颗 = 原地不动，双击 / 连点 / 停顿后再点都停在
 * 原处。`Segmented` 里的双击闸仍然要留着——另外三个消费者（回顾模式 / 排序菜单 /
 * 发布框入口）的 onChange 不是幂等的，见 BUG-136。
 *
 * **窄档瘦身（2026-10-01 用户窄面板反馈 · CAP-7 ①）**：这一档**分段留着**，反倒把
 * 搜索框与窄档功能分段收掉（95-responsive.css 的 560 块）。前一版是反过来——整段
 * `display: none`、搜索改可收缩，用户明确否决了那个取舍。分段是「按什么视图看」
 * 的常驻入口，窄面板里最该留的就是它：搜索收走之后，分段 + 排序 + 「多选」
 * 三项在 480 档的面板也摆得下一行。挂**标记类**
 * `.momo-density-seg` 仍然是必要的（CSS 侧要按档读它，与 `.momo-topbar-modes` /
 * `.momo-composer-top` 同一套路），只是语义从「收起我」变成「我是窄档保留项」。
 * 回顾 / 统计那两套 tablist 不是密度分段，不挂这个类。
 */
export function DensitySegmented({ onIntent }: { onIntent?: (view: ViewId) => void }) {
  const { density, densityViews, setPrefs } = useUi(
    useShallow((s) => ({
      density: s.density,
      densityViews: s.densityViews,
      setPrefs: s.setPrefs,
    })),
  )

  const items: SegmentedItem<ViewId>[] = densityViews
    .filter((v) => v.on)
    .map((v) => ({
      value: v.id,
      label: <Icon name={iconOfView(v.id)} size={15} />,
      aria: ariaOfView(v.id),
    }))
  return (
    <Segmented
      ariaLabel={copy.panel.density.aria}
      variant="icon"
      value={density}
      onChange={(v) => setPrefs({ density: v })}
      onIntent={onIntent}
      className="momo-density-seg"
      items={items}
    />
  )
}

export interface ListControlsProps {
  searchInput: string
  searchRef: React.RefObject<HTMLInputElement | null>
  onSearchInput: (value: string) => void
  onEnterSelectMode: () => void
  /** 悬停 / 聚焦视图分段的某一档（切密度的意图期）：预热可见条目正文，切过去即缓存命中 */
  onDensityIntent?: (view: ViewId) => void
}

/** 列表模式的控件：搜索 + 分段 + 排序 + 进入多选 */
export function ListControls({
  searchInput,
  searchRef,
  onSearchInput,
  onEnterSelectMode,
  onDensityIntent,
}: ListControlsProps): React.JSX.Element {
  return (
    <>
      <div className="momo-search-wrap">
        <Icon name="search" size={15} />
        <input
          ref={searchRef}
          className="momo-search momo-input"
          type="text"
          placeholder={copy.panel.searchPlaceholder}
          value={searchInput}
          onChange={(e) => onSearchInput(e.target.value)}
        />
        {/* 清除键（2026-11-01）：只在有内容时出现，点一下清空并把焦点还给输入框——
            继续打字不用再点回输入框。清空走 onSearchInput('')，与打字同一条草稿机
            路径（输入框立刻清，列表等 100ms 防抖落地），不另开一条立即提交的旁路。 */}
        {searchInput !== '' && (
          <button
            type="button"
            className="momo-input-clear"
            aria-label={copy.common.clear}
            onClick={() => {
              onSearchInput('')
              searchRef.current?.focus()
            }}
          >
            <Icon name="close" size={12} strokeWidth={1.9} />
          </button>
        )}
      </div>
      <DensitySegmented onIntent={onDensityIntent} />
      <SortControl />
      <TextButton icon={<Icon name="select" size={14} />} onClick={onEnterSelectMode}>
        {copy.panel.select.enter}
      </TextButton>
    </>
  )
}
