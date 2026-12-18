// vault 部署目标的单一真源：esbuild 的部署插件与 verify-deploy 共用这一份。
//
// 为什么单独一个文件：目标列表算错过——当年用 `'../.obsidian/...'` 相对 **CWD**
// 解析，而构建脚本的 CWD 不固定，实际指向 `.code/.obsidian`，部署被静默跳过
// （esbuild.config.mjs 顶部有这件事的注释）。这里只用 import.meta.url 反推工程根，
// 再拼绝对路径，与 CWD 无关。
//
// 部署目标的唯一来源是环境变量 MOMO_VAULTS（多个绝对路径，用 `;`（path.delimiter）
// 分隔）——本文件不再内置任何开发机 vault 候选：开源分发出去，贡献者的机器上没有
// 那些 vault，留着只会让 build 打出莫名其妙的部署日志。没设 = 零目标（部署跳过、
// verify-deploy 报错 exit 1），这正是 CI / release 流水线的依赖：CI 里没有
// MOMO_VAULTS，部署按设计被跳过、build 仍 exit 0（见 .github/workflows/release.yml）。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { projectRoot } from './project-root.mjs'

const projectDir = projectRoot(import.meta.url)

/** 要同步进 vault 的产物（顺序即校验顺序）。Obsidian 只认 main/manifest/styles；
 *  tex-earth-cube_*.png / tex-day-cube_*.png（两套各六面）因源在 src/ 下单独映射
 *  （见 deployPlugin / verify-deploy）。别把 src/ 加进来。
 *
 *  2026-10-13（BUG-219）：`globe3d.js`（three.js 档的第二产物）退役——three 打进
 *  main.js，产物清单只剩三件套。部署侧会把历史遗留的 globe3d.js 从目标目录删掉。 */
export const ARTIFACTS = ['main.js', 'manifest.json', 'styles.css']

/**
 * **历史产物名**（曾经在 ARTIFACTS / releaseManifest 里，现在不再产出）：部署时从目标
 * 目录删掉，verify 时若还在就报问题——留在插件目录里的死文件既骗不过「部署目录里不再
 * 出现 globe3d.js」这条验收，也容易被当成「插件还带这个产物」。
 *
 * 与 `inter-v12-*.woff2`（CodeMirror 迁移前不再产出的字体）同一套清理纪律，区别只是
 * 这里用固定的完整文件名。
 *
 * 2026-10-13（BUG-219）：`globe3d.js`（three.js 档第二产物）退役——three 打进 main.js，
 * 运行期不再有 <script> 注入，部署与发布链里都不再出现它。
 */
export const STALE_ARTIFACTS = ['globe3d.js']

// v1.0.0：内置开源字体（`fonts/` 目录 + FONT_DIR / isFontFileSync / fontFiles /
// fontProblems 这一整套 下载 → 部署 → 校验 链）退役——改用 Obsidian 自带的字体
// 角色（见 types/prefs.ts 的 FONT_ROLES），发布包不再背 fonts/，也不再需要字体侧
// 的魔数校验。
//
// 2026-10-13：字体以**按需下载**复活（用户要求「下载开源字体放 Release、提供字体
// 卡片」）——fonts/ 由 scripts/fetch-fonts.mjs 从上游取回（gitignore），作为
// **release 资产**挂上 GitHub Release（不在 vault 部署面：商店安装器只发三件套，
// 重字体照旧到不了自动安装的用户手里，运行期由插件显式点击时下载，
// 见 src/momo/fonts/pack.ts）。清单真源 = FONT_PACK_ASSETS（与 pack.ts 的
// FONT_PACKS 同表，守卫 scripts/fonts-pack.test.mts 钉 parity）。

/** 字体包的 release 资产名（顺序即发布链拼接顺序；与 src/momo/fonts/pack.ts 的
 *  FONT_PACKS 逐一对应——改一边要一边起看）。许可文本 OFL.txt 跟在后面。 */
export const FONT_PACK_ASSETS = [
  'font-lxgw-wenkai-lite-regular.ttf',
  'font-lxgw-wenkai-lite-medium.ttf',
  'font-noto-sans-sc.ttf',
  'font-noto-serif-sc.ttf',
  'font-jetbrains-mono.ttf',
  'OFL.txt',
]

/** 字体包在工程内的源目录（gitignore；由 scripts/fetch-fonts.mjs 铺） */
export const FONT_PACK_SRC_DIR = 'fonts'

/**
 * 所有 vault 的插件目录（绝对路径）——**唯一来源：环境变量 MOMO_VAULTS**
 * （多个绝对路径，`;`（path.delimiter）分隔）。开源分发版不含任何开发机内置候选：
 * 贡献者的机器上没有那些 vault，内置它们只会让 build 打出莫名其妙的部署日志。
 * 没设 MOMO_VAULTS = 零目标：部署跳过（build 仍 exit 0），verify-deploy exit 1。
 * 返回的是**候选**：vault 不存在时由调用方决定——部署时跳过并打印，校验时算问题。
 */
export function vaultPluginDirs() {
  return (process.env.MOMO_VAULTS ?? '')
    .split(path.delimiter)
    .filter(Boolean)
    .map((v) => path.join(v, '.obsidian', 'plugins', 'momo'))
}

export function pluginProjectDir() {
  return projectDir
}

/**
 * 发布包清单（BUG-117b）：`{ src, dest }` 对，src 相对工程根、dest 相对包根（= vault 插件目录
 * 的平铺布局）。与 vault 部署**同一份**产物口径：ARTIFACTS + 字体包资产。
 *
 * 为什么不在 release.yml 的 `path:` 里手列：那是第二份真源（BUG-117b 手列漏过重资产，
 * 包残缺而 CI 恒绿）。workflow 只跑 `node scripts/stage-release.mjs <目录>` 按本清单
 * 铺平再整目录上传，守卫 `scripts/release-assets-guard.test.mts` 钉住两头。
 *
 * 2026-12-06：星球贴图随地点功能移除，发布资产只剩三件套 + 字体包。
 */
export function releaseManifest(dir = projectDir) {
  const out = ARTIFACTS.map((f) => ({ src: f, dest: f }))
  for (const asset of FONT_PACK_ASSETS) {
    out.push({ src: path.join(FONT_PACK_SRC_DIR, asset), dest: asset })
  }
  return out
}

