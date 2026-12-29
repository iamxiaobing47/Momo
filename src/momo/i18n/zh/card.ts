/** Momo 卡片（列表 / 网格）与随机回顾卡共用的文案 */
export const card = {
  /** 只读浏览模式下卡片右上角的「在 Obsidian 中打开（编辑）」 */
  openInEditor: '在 Obsidian 中打开（编辑）',
  copyBody: '复制正文',
  /** BUG-205：成功态（1400ms check 图标）的瞬时提示，与失败态换名同机制 */
  copied: '已复制',
  /** B12：剪贴板不可用（非安全上下文 / 权限被拒）时的按钮提示（失败态瞬时文案） */
  copyFailed: '复制失败：浏览器不允许访问剪贴板',
  /** 卡片操作行第 2 颗：开单卡标签编辑弹层（勾选式，可增可删） */
  editTags: '编辑标签',
  /** 卡片标记色（2026-12-07）：操作行调色盘按钮 + 弹层 */
  color: {
    open: '标记颜色',
    menu: '卡片标记颜色',
    none: '无颜色',
  },
  /** 本地卡片图片分享：入口、弹层、导出与失败反馈 */
  share: {
    open: '分享卡片',
    copyImage: '复制图片',
    download: '下载 PNG',
    copied: '图片已复制',
    downloaded: '图片已下载',
    copyFailed: '复制图片失败，请尝试下载 PNG',
    downloadFailed: '下载图片失败',
    rendering: '正在生成预览…',
    ready: (width: number, height: number) => `PNG · ${width} × ${height}`,
    previewAlt: '卡片分享图片预览',
    includeLabel: '图片内容',
    /** 两个可选内容的展示名；文字固定保留 */
    include: { tags: '标签', date: '日期' },
    remoteMedia: '远程内容未加载',
    tooLong: '这张卡片太长，暂时无法生成分享图片',
    sourceGone: '卡片已变化，请关闭后重试',
    renderFailed: '生成图片失败，请重试',
  },
  /** 卡片下方「相关」行（相似 Momo，ADR-005 第 3 项）的标签 */
  related: '相关',
  /** 补记痕迹（卡片元信息行日期戳前那枚小日历的 hover 说明） */
  backfilled: {
    tip: '这条是从过去补记的：创建时间在补的那天，修改时间是刚刚',
  },
  /** 预写痕迹（日期戳前那枚小时钟的 hover 说明）：与补记对称，只是方向相反 */
  scheduled: {
    tip: '这条是写到未来的：创建时间在那天，修改时间是刚刚',
  },
}
