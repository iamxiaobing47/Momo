// icons 域纯逻辑（obsidian-free，可被 ui/ 与 views/ 共用）。包内模块直连，包外经本 barrel。

export type { IconName, ConfigurableIconName, IconOverrides } from './icons'
export { PATHS, ICON_NAMES, LUCIDE_ID_SET, CONFIGURABLE_ICON_NAMES, iconPaths } from './icons'
export { LUCIDE_PATHS, LUCIDE_IDS, LUCIDE_SKIPPED, LUCIDE_VERSION } from './lucideIcons'
export { ICON_GROUPS, ICON_GROUP_IDS, type IconGroupId } from './iconGroups'
