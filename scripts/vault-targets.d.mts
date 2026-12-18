// vault-targets.mjs 的类型声明（scripts 层 typecheck 用，见 tsconfig.scripts.json；
// 先例 scripts/project-root.d.mts）。部署侧（esbuild.config.mjs / verify-deploy.mjs）
// 与测试都 import 这个 .mjs，esbuild 剥类型跑、类型只在 tsc 那层用——这里照抄导出形状，
// 改了 .mjs 的导出记得同步。

/** 要同步进 vault 的工程根产物（顺序即校验顺序） */
export declare const ARTIFACTS: string[]

/** 历史产物名（曾产出、现已退役）：部署时从目标目录清掉，verify 时还在就报问题 */
export declare const STALE_ARTIFACTS: string[]

/** 发布包清单（BUG-117b）：src 相对工程根、dest 相对包根（vault 插件目录平铺布局） */
export declare function releaseManifest(dir?: string): { src: string; dest: string }[]

/** 所有 vault 的插件目录（MOMO_VAULTS 派生） */
export declare function vaultPluginDirs(): string[]

/** 工程根（产物源目录）。入参只为对齐调用方 `pluginProjectDir(import.meta.url)`
 *  的写法（.mjs 本体不收参、直接返回工程根） */
export declare function pluginProjectDir(start?: string): string

/**
 * 字体包的 release 资产名（2026-10-13 按需下载复活；顺序即发布链拼接顺序）。
 * 与 src/momo/fonts/pack.ts 的 FONT_PACKS 同表（守卫 scripts/fonts-pack.test.mts
 * 钉 parity）；末位 OFL.txt 是四份许可拼成的发布伴随件。
 */
export declare const FONT_PACK_ASSETS: string[]

/** 字体包在工程内的源目录（gitignore；由 scripts/fetch-fonts.mjs 铺，可选资产） */
export declare const FONT_PACK_SRC_DIR: string
