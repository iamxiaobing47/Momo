import { useMemo } from 'react'
import { copy } from '../../momo/i18n'
import { similarEntries } from '../../momo/similar'
import { removeInlineTags } from '../../momo/tags'
import type { MomoEntry } from '../../momo/types'
import { useUi, type MomoCaps } from '../store'
import { stripInlineMd } from './title'

// 卡片下方「相关」行（相似 Momo，ADR-005 本地智能第 3 项）。
//
// 计算全在 `momo/similar/`（纯函数、obsidian-free、按 entries 引用缓存索引与结果），
// 本组件只负责订阅 entries / caps 与渲染最多 3 枚相关笔记按钮。点击 = 在 Obsidian
// 里打开那条笔记（与卡片正文 / 预览卡的打开路径一致，caps.openInEditor）。
//
// 只挂在**列表密度、普通卡片**上：预览卡（统计页最长笔记）与多选态不挂（它们没有
// 相关入口的语义），回收站 / 回顾 / 焦点档也不挂（回顾是单张快照、焦点档是一屏一卡）。
// 候选范围默认是当前可见列表（`pool`；由列表密度传入），缺省回落到全库 entries；
// 没有相关时整块不渲染——绝大多数短笔记不会平白多出一行 DOM。

/** 相关条目的短标题：正文第一个非空行剥 Markdown / 行内标签，超长截断 */
const RELATED_TITLE_MAX = 28
function relatedLabel(entry: MomoEntry): string {
  const line = entry.content.split('\n').find((l) => l.trim() !== '') ?? ''
  const plain = stripInlineMd(removeInlineTags(line.trim()))
  if (plain === '') return entry.name
  return plain.length > RELATED_TITLE_MAX ? `${plain.slice(0, RELATED_TITLE_MAX)}…` : plain
}

function RelatedRow({
  entry,
  pool,
  openPath,
}: {
  entry: MomoEntry
  pool: readonly MomoEntry[]
  openPath?: (path: string) => void
}): React.JSX.Element | null {
  const related = useMemo(() => similarEntries(pool, entry.path), [pool, entry.path])
  if (related.length === 0) return null
  return (
    <div className="momo-card-related">
      <span className="momo-card-related-label">{copy.card.related}</span>
      {related.map((m) => {
        const label = relatedLabel(m.entry)
        return (
          <button
            key={m.entry.path}
            type="button"
            className="momo-related-item"
            onClick={() => openPath?.(m.entry.path)}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}

/** 旧入口（没有池时）回落到全库 entries——订阅只在这个分支存在 */
function CardRelatedFromStore({
  entry,
  openPath,
}: {
  entry: MomoEntry
  openPath?: (path: string) => void
}): React.JSX.Element | null {
  const entries = useUi((s) => s.entries)
  return <RelatedRow entry={entry} pool={entries} openPath={openPath} />
}

export function CardRelated({
  entry,
  pool,
  caps,
}: {
  entry: MomoEntry
  /** 候选范围（当前可见列表）；缺省回落到全库 entries */
  pool?: readonly MomoEntry[]
  /** 打开条目的能力（列表渲染由 Card 传入，避免每张卡再订阅一次 store） */
  caps?: MomoCaps | null
}): React.JSX.Element | null {
  const openPath = caps?.openInEditor
  if (pool) return <RelatedRow entry={entry} pool={pool} openPath={openPath} />
  return <CardRelatedFromStore entry={entry} openPath={openPath} />
}
