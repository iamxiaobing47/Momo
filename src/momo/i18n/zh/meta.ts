/**
 * 与**枚举/类型绑定**的展示元数据（配色名、图标名、统计分组名……）。
 *
 * 为什么这些不按界面域分：它们的键是**领域枚举**（`ColorScheme` / `BrandIcon` /
 * `StatsGroupKey`），用 `Record<枚举, …>` 声明后，
 * 「枚举加了成员却忘了写文案」会在编译期被抓到——这正是原来那些表里内联中文时的好处，
 * 抽字典不能把它丢掉。
 *
 * `import type` 指回 domain：**只取类型、运行时被擦除**，不构成 i18n ↔ types 的运行时循环
 * （types.ts 需要 copy 才能填这些表，两边只能靠 type-only 引用解开）。
 */
import type { BrandIcon, CardColor, ColorScheme, FontPackId, FontRole, StatsGroupKey, TagMatchMode, TagSortKey } from '../../types'
import type { TagAttachmentFilter, TagTimeFilter } from '../../tags'
import type { ConfigurableIconName, IconGroupId } from '../../icons'
import { CHAR_BIN_UPPER } from '../../stats/constants'

/**
 * Lucide 图标的中文搜索别名（设置页「图标」卡的选择器用；按库 id 索引，值是
 * 可被搜索命中的中文词）。只收高频图标——英文 id 本身永远可搜，这张表只补
 * 「记得形状 / 意思但不记得英文名」的路径；没有条目的图标退回只按 id 搜。
 *
 * 放在 zh 字典里而不是 icons/ 下：中文只允许住在 i18n 目录（`lint:copy` 的硬规矩）。
 * en / ja 的 `iconAlias` 返回空表（它们的 id 就是英文；要加本地语言别名照这个形状补）。
 */
const iconAliasTable: Record<string, readonly string[]> = {
  search: ['搜索'],
  'zoom-in': ['放大'],
  'zoom-out': ['缩小'],
  copy: ['复制'],
  clipboard: ['剪贴板', '粘贴'],
  'clipboard-check': ['剪贴板', '完成'],
  'clipboard-list': ['剪贴板', '清单'],
  'clipboard-paste': ['粘贴'],
  trash: ['删除', '垃圾桶'],
  'trash-2': ['删除', '垃圾桶'],
  pin: ['置顶', '图钉'],
  pencil: ['编辑', '铅笔'],
  'pen-line': ['编辑', '笔'],
  edit: ['编辑'],
  plus: ['添加', '新建'],
  minus: ['减少', '移除'],
  x: ['关闭', '取消'],
  check: ['勾', '完成', '确认'],
  clock: ['时间', '时钟'],
  calendar: ['日历', '日期'],
  'calendar-days': ['日历', '日期'],
  flame: ['火', '连续'],
  'chart-bar': ['图表', '统计'],
  'bar-chart-3': ['图表', '统计'],
  filter: ['筛选', '过滤'],
  funnel: ['筛选', '过滤'],
  share: ['分享'],
  'share-2': ['分享'],
  upload: ['上传'],
  download: ['下载'],
  'arrow-up': ['上', '向上'],
  'arrow-down': ['下', '向下'],
  'arrow-left': ['左', '向左'],
  'arrow-right': ['右', '向右'],
  'chevron-up': ['上', '收起'],
  'chevron-down': ['下', '展开'],
  'chevron-left': ['左', '上一条'],
  'chevron-right': ['右', '下一条'],
  heart: ['心', '喜欢', '收藏'],
  star: ['星', '收藏'],
  home: ['首页', '家'],
  user: ['用户', '人'],
  users: ['用户', '多人'],
  settings: ['设置', '齿轮'],
  file: ['文件'],
  'file-text': ['文件', '文本'],
  folder: ['文件夹', '目录'],
  book: ['书', '阅读'],
  'book-open': ['书', '阅读'],
  bookmark: ['书签'],
  sun: ['太阳', '白天', '亮色'],
  moon: ['月亮', '夜晚', '暗色'],
  info: ['信息', '提示'],
  'alert-circle': ['警告', '提醒'],
  'alert-triangle': ['警告', '注意'],
  eye: ['查看', '眼睛', '显示'],
  'eye-off': ['隐藏', '眼睛'],
  lock: ['锁', '锁定'],
  unlock: ['解锁'],
  mail: ['邮件', '邮箱'],
  link: ['链接'],
  image: ['图片', '图像'],
  camera: ['相机', '拍照'],
  music: ['音乐'],
  play: ['播放'],
  pause: ['暂停'],
  'refresh-cw': ['刷新', '循环'],
  'rotate-ccw': ['重置', '恢复'],
  save: ['保存'],
  printer: ['打印'],
  globe: ['地球', '世界'],
  'map-pin': ['地点', '位置'],
  bell: ['铃铛', '通知'],
  flag: ['旗帜', '标记'],
  gift: ['礼物'],
  smile: ['微笑', '开心'],
  'thumbs-up': ['点赞', '赞'],
  'thumbs-down': ['踩'],
  list: ['列表'],
  'list-ordered': ['列表', '有序'],
  'layout-grid': ['网格', '宫格'],
  'layout-list': ['列表'],
  'panel-left': ['侧栏', '左栏'],
  'panel-right': ['侧栏', '右栏'],
  menu: ['菜单'],
  'more-horizontal': ['更多'],
  'more-vertical': ['更多'],
  ellipsis: ['更多'],
  circle: ['圆'],
  square: ['方'],
  triangle: ['三角'],
  zap: ['闪电', '快速'],
  sparkles: ['星光', '闪烁'],
  brain: ['大脑', '思考'],
  lightbulb: ['灯泡', '灵感'],
  target: ['目标', '靶心'],
  trophy: ['奖杯'],
  award: ['奖章'],
  crown: ['皇冠'],
  rocket: ['火箭', '启动'],
  compass: ['指南针', '探索'],
  map: ['地图'],
  coffee: ['咖啡'],
  'shopping-cart': ['购物车'],
  'credit-card': ['卡片', '银行卡'],
  wallet: ['钱包'],
  'trending-up': ['上升', '趋势'],
  'trending-down': ['下降', '趋势'],
  activity: ['活动', '脉搏'],
  'pie-chart': ['饼图', '统计'],
  'line-chart': ['折线图', '统计'],
  layers: ['图层', '层'],
  grid: ['网格'],
  maximize: ['放大', '最大化'],
  minimize: ['缩小', '最小化'],
  move: ['移动'],
  'mouse-pointer': ['鼠标', '指针'],
  keyboard: ['键盘'],
  volume: ['音量', '声音'],
  wifi: ['无线', '网络'],
  battery: ['电池'],
  power: ['电源', '开关'],
  'log-in': ['登录'],
  'log-out': ['退出'],
  'message-circle': ['消息', '聊天'],
  send: ['发送'],
  inbox: ['收件箱'],
  archive: ['归档'],
  package: ['包裹', '盒子'],
  box: ['盒子'],
  briefcase: ['公文包'],
  building: ['建筑', '大楼'],
  truck: ['卡车'],
  plane: ['飞机'],
  car: ['汽车'],
  bike: ['自行车'],
  apple: ['苹果'],
  flower: ['花'],
  leaf: ['叶子'],
  mountain: ['山'],
  waves: ['波浪', '水'],
  cloud: ['云'],
  snowflake: ['雪花', '冬天'],
  wind: ['风'],
  thermometer: ['温度计'],
  droplet: ['水滴'],
  bug: ['虫子', '调试'],
  wrench: ['扳手', '工具'],
  hammer: ['锤子'],
  scissors: ['剪刀'],
  ruler: ['尺子'],
  paintbrush: ['画笔', '绘制'],
  brush: ['刷子'],
  eraser: ['橡皮'],
  highlighter: ['荧光笔', '高亮'],
  paperclip: ['回形针', '附件'],
  'external-link': ['外部链接'],
  undo: ['撤销', '返回'],
  redo: ['重做', '前进'],
  history: ['历史', '记录'],
  timer: ['计时器'],
  hourglass: ['沙漏'],
  'alarm-clock': ['闹钟', '提醒'],
  megaphone: ['喇叭', '公告'],
  monitor: ['显示器', '屏幕'],
  smartphone: ['手机'],
  laptop: ['笔记本电脑'],
  scan: ['扫描'],
  fingerprint: ['指纹'],
  shield: ['盾牌', '安全'],
  key: ['钥匙'],
  database: ['数据库'],
  server: ['服务器'],
  'hard-drive': ['硬盘'],
  cpu: ['处理器'],
  terminal: ['终端'],
  code: ['代码'],
  'file-code': ['代码文件'],
  'folder-open': ['文件夹', '打开'],
  'folder-plus': ['新建文件夹'],
  'file-plus': ['新建文件'],
  'file-check': ['完成文件'],
  files: ['文件'],
  library: ['图书馆', '资料库'],
  'graduation-cap': ['学位帽', '学习'],
  type: ['文字', '字体'],
  bold: ['粗体'],
  italic: ['斜体'],
  underline: ['下划线'],
  quote: ['引用'],
  heading: ['标题'],
  text: ['文本'],
  'align-left': ['左对齐'],
  'align-center': ['居中'],
  'align-right': ['右对齐'],
  'list-checks': ['清单', '待办'],
  'list-todo': ['待办'],
  'circle-check': ['完成', '勾'],
  'circle-x': ['关闭', '取消'],
  'circle-alert': ['警告', '提醒'],
  'circle-help': ['帮助', '问号'],
  ban: ['禁止'],
  'power-off': ['关闭', '电源'],
  repeat: ['重复'],
  shuffle: ['随机', '洗牌'],
  'sliders-horizontal': ['设置', '调节'],
  'toggle-left': ['开关'],
  'toggle-right': ['开关'],
}

/**
 * 字数分布的档位标签：**数字全部由 CHAR_BIN_UPPER 派生**（BUG-105b）。
 * 手抄过一次「末档写 800 以上」——边界是「上界含」，末档其实是 ≥ 801，
 * 于是 800 同时出现在两档标签里、下钻筛的却是 ≥ 801，屏幕上两个数字打架。
 * 数字从常量来，「抄错数」在物理上不可能发生；改动只发生在 constants.ts。
 */
const charBin: string[] = [
  ...CHAR_BIN_UPPER.map((upper, i) =>
    i === 0 ? `≤ ${upper} 字` : `${CHAR_BIN_UPPER[i - 1] + 1}–${upper} 字`,
  ),
  `${CHAR_BIN_UPPER[CHAR_BIN_UPPER.length - 1] + 1} 字以上`,
]

export const meta = {
  /** 统计页五个语义域的组标题（顺序由 types.ts 的 STATS_GROUPS 决定） */
  statsGroup: {
    output: '我的产出',
    rhythm: '记录节奏',
    tagSystem: '标签体系',
    content: '内容与回顾',
  } satisfies Record<StatsGroupKey, string>,

  /** 配色方案：全名（方案卡主文字）+ 一句话说明（卡内次文字）。
   *  v0.9.3 起不再有窄位名 short：选择器从四段分段控件换成方案卡，格子够宽，
   *  为截断服务的短名随之退场。
   *  v0.9.12 改名两处（用户反馈「颜色和名字不符」）：名字一律点明**底色家族 +
   *  签名色**，让色卡预览条上看到的三段在名字里就有——stone 的古铜签名色
   *  (#7c6647) 一直比墨 (仅主按钮) 更抢眼，旧名「石白墨黑（默认）」漏了它；
   *  「（默认）」不写进名字（同 brandIcon 的约定）。stone 已于 2026-10-09 删除，
   *  这条命名规矩留给后来的几套。
   *  v0.9.9 起六套、v0.9.10 起十套，2026-10-04 收编为四套（2026-10-07 加过
   *  qingmang「青芒」与 clam-white「蛤白」成六套，10-09 删 qingmang 与 stone 回到四套，
   *  同日加 stepfun「StepFun」成五套）：
   *  desc 一律点明**底色家族 + 签名色**——色卡的差异不只在签名色，底色也拉开了。
   *  **键序 = 展示顺序**（COLOR_SCHEMES）：2026-10-11 用户裁定「默认是雾蓝，它
   *  排在第一个」——与 brandIcon 的 leaf 同款，排第一即是默认。
   *  2026-10-12 用户裁定 id 改用方案名本身的英文（`notion`→`mist-blue` …，映射见
   *  types/prefs.ts 的改名注）——名字文案一个没改，只换键。 */
  colorScheme: {
    'mist-blue': {
      name: '雾蓝',
      desc: '纯白底 + 灰细线 + 雾蓝色强调。',
    },
    'moss-green': {
      name: '苔绿',
      desc: '近白底 + 纯白卡片 + 鲜绿主题。',
    },
    'clam-white': {
      name: '蛤白',
      desc: '暖蛤白纸面 + 石青交互 + 朱砂活跃度，取自敦煌矿物颜料。',
    },
    stepfun: {
      name: 'StepFun',
      desc: '晴空青纸面 + 电光阶跃蓝 + 薄荷青→青→蓝→紫的活跃度渐变，主行动用像素紫。',
    },
    'ink-night': {
      name: '墨夜',
      desc: '深炭底 + 浅字 + 琥珀主题（暗色）。',
    },
  } satisfies Record<ColorScheme, { name: string; desc: string }>,

  /** 卡片标记色（2026-12-07）：固定六色，菜单色块的 aria-label 与读屏名。
   *  键序 = CARD_COLORS 声明序（types/entry.ts），漏一个编译不过。 */
  cardColor: {
    yellow: '黄色',
    orange: '橙色',
    red: '红色',
    green: '绿色',
    blue: '蓝色',
    purple: '紫色',
  } satisfies Record<CardColor, string>,

  /** 左上角品牌图标名（形状由 icons.tsx 的 PATHS 决定；设置页是一格一枚的形状选择器，
   *  名字一律短——「默认」不写进名字里，leaf 排第一即是默认） */
  brandIcon: {
    leaf: '叶子',
    stack: '三层堆叠',
    flame: '火苗',
    pencil: '铅笔',
    tag: '标签',
    clock: '时钟',
    shuffle: '洗牌',
    chart: '柱状图',
  } satisfies Record<BrandIcon, string>,

  /** Obsidian 字体角色的名字（v1.0.0，设置页字体格子的主文字；id = types/prefs.ts
   *  FONT_ROLES，Record 全键覆盖，漏一个编译不过）。指的就是 Obsidian「外观」里的
   *  三档字体设置（界面 / 正文 / 等宽）。2026-10-13 按用户要求「系统字体和卡片
   *  字体，就提供默认和等宽字体两种」，界面 / 正文两格从设置页退役（盘上旧值继续
   *  生效，见 prefs.ts 的 RETIRED_FONT_ROLES），字典里只剩等宽的名字。 */
  fontRole: {
    monospace: '等宽字体',
  } satisfies Record<FontRole, string>,

  /** 开源字体包的名字（2026-10-13，按需下载复活的内置字体；id = types/prefs.ts 的
   *  FontPackId，包表在 momo/fonts/pack.ts）。名字保持短——格子名字行只有 94px
   *  内容盒（BUG-87 的截断教训：en 的 LXGW WenKai 15 字符封顶）。 */
  fontPack: {
    wenkai: '霞鹜文楷',
    'noto-sans': '思源黑体',
    'noto-serif': '思源宋体',
    'jetbrains-mono': 'JetBrains Mono',
  } satisfies Record<FontPackId, string>,

  /** 设置页「图标」卡的分组名（2026-12-29 P3；分组表在 momo/icons/iconGroups.ts，
   *  顺序即展示顺序；Record 全键覆盖，漏一个组名编译不过） */
  iconGroup: {
    topbar: '视图与顶栏',
    sidebar: '侧栏',
    card: '卡片操作',
    meta: '日期 · 计数 · 状态',
    direction: '方向与翻页',
  } satisfies Record<IconGroupId, string>,

  /** 每枚可配置语义图标的行名 + 用途说明（设置页「图标」卡的行内容；键 = 全部
   *  ConfigurableIconName，漏一个编译不过）。名字短、说明写「它出现在哪」——
   *  用户靠位置找图标，不靠猜形状。 */
  iconName: {
    rows: ['列表', '「列表」视图按钮'],
    focus: ['焦点', '「焦点」视图按钮'],
    filter: ['筛选', '保存筛选与侧栏标签筛选入口'],
    search: ['搜索', '搜索框前缀图标'],
    select: ['多选', '顶栏多选开关'],
    'sort-desc': ['排序 · 由新到旧', '排序按钮上的方向箭头'],
    'sort-asc': ['排序 · 由旧到新', '排序按钮上的方向箭头'],
    venn: ['标签匹配', '多选标签的并集 / 交集切换'],
    stack: ['全部笔记', '侧栏「全部笔记」行'],
    shuffle: ['随机回顾', '侧栏的回顾入口行'],
    chart: ['统计', '侧栏「统计」行'],
    trash: ['回收站', '侧栏「回收站」行'],
    plus: ['新建', '新建 / 添加（菜单与步进器加一档）'],
    tag: ['加标签', '加标签入口'],
    'tag-off': ['去标签', '批量去标签'],
    pin: ['置顶', '置顶 / 取消置顶'],
    copy: ['复制正文', '卡片操作行的复制按钮'],
    pencil: ['编辑', '在 Obsidian 中打开编辑'],
    palette: ['标记色', '卡片标记色菜单入口'],
    share: ['分享', '把卡片分享成图片'],
    reset: ['恢复默认', '设置页的恢复默认按钮'],
    close: ['关闭', '关闭 / 清除浮层与输入'],
    upload: ['上传图片', '左上角图标的上传格'],
    clock: ['时间', '卡片时间与按更新时间排序'],
    calendar: ['日期', '卡片日期、按创建时间排序与日期筛选'],
    check: ['完成', '复制成功与选中反馈'],
    flame: ['连续记录', '回顾页的连续记录标识'],
    minus: ['减少', '步进器减一档'],
    'arrow-down': ['向下', '排序方向菜单的降序项'],
    'arrow-up': ['向上', '排序方向菜单的升序项'],
    'chevron-down': ['展开', '下拉 / 展开与折叠'],
    'chevron-left': ['上一条', '回顾翻页的上一条'],
    'chevron-right': ['下一条', '回顾翻页的下一条'],
  } satisfies Record<ConfigurableIconName, readonly [name: string, desc: string]>,

  /** Lucide 图标的中文搜索别名：`id → 可搜索的中文词`（空表 = 只按 id 搜） */
  iconAlias: (id: string): readonly string[] => iconAliasTable[id] ?? [],

  /** 字数分布的五个档（下标与 stats.ts 的 charBins 一一对应）；数字由上方 charBin 派生 */
  charBin,

  /** 每条 Momo 标签数的四档（与 tagCountBuckets 下标一一对应） */
  tagCountBin: ['无标签', '1 个', '2 个', '3 个及以上'],

  /** 每条 Momo 地点数的四档（v0.9.33，与 locCountBuckets 下标一一对应）；
   *  0 档自含「无地点」，与 tagCountBin[0] 同款句式 */

  /** 侧栏标签区的排序键名（v0.9.18）。排序浮层按 TAG_SORT_KEYS 的顺序渲染 */
  tagSort: {
    count: '数量',
    attachments: '附件数',
    name: '名称',
  } satisfies Record<TagSortKey, string>,

  /** 侧栏标签区 · 最近使用组（v0.9.18）。窗口说的是「标签下最新一篇笔记落在几天内」，
   *  chip 带上「内」字——光写「7 天」会被读成「7 天前那一天」。 */
  tagTimeFilter: {
    all: '全部',
    '7d': '7 天内',
    '30d': '30 天内',
    '90d': '90 天内',
    older: '更早',
  } satisfies Record<TagTimeFilter, string>,

  /** 侧栏标签区 · 附件组（v0.9.18） */
  tagAttachmentFilter: {
    all: '全部',
    with: '有配图',
    without: '纯文字',
  } satisfies Record<TagAttachmentFilter, string>,

  /** 多选标签的组合方式（2026-10-12）：过滤框右侧浮层里的两行选项名。
   *  `union` = 并集（默认，ADR-004 §5 的既定口径）、`intersection` = 交集。
   *  每行的口径说明在 copy.tags.matchUnionHint / matchIntersectionHint——名字短到
   *  一行放得下，句子不进这张表（它是 Record<枚举, string>，不是散文的地方）。 */
  tagMatch: {
    union: '并集',
    intersection: '交集',
  } satisfies Record<TagMatchMode, string>,

}
