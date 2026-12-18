import esbuild from 'esbuild'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { buildCss } from './scripts/build-css.mjs'
import { ARTIFACTS, STALE_ARTIFACTS, vaultPluginDirs, FONT_PACK_ASSETS } from './scripts/vault-targets.mjs'
import { neutralizeScriptElements, scriptElementProblems } from './scripts/react-dom-script-guard.mjs'

const production = process.argv[2] === 'production'

// 本文件所在目录 = 插件工程根。所有相对路径都以它为基准，不取决于 CWD
// （此前用 '../.obsidian/...' 相对 CWD 解析，实际指向 .code/.obsidian，部署被静默跳过）
const projectDir = path.dirname(fileURLToPath(import.meta.url))

// bundle 不 import 任何 CSS：
// 样式全部手写（styles.css 由 build-css 那条链产出），插件侧只有 React + Zustand。
//
// 「编辑器一律用 Obsidian 原生编辑器，插件不封装第二套编辑器」这条不变——正文
// 仍由 Obsidian 渲染与保存。但**扩展原生编辑器**要用到 CodeMirror 的 Extension，
// 所以 `@codemirror/view` / `@codemirror/state` 进 external：这两包必须由 Obsidian
// 运行时 `require`（公开 API `registerEditorExtension` 就是收 Extension 的，不给
// 这条路插件就没法写扩展）。打进 bundle 会更糟——会得到**第二份** CodeMirror，
// 它的 ViewPlugin 认不出宿主编辑器实例，扩展静默不生效。

// **先重建 CSS，再 bundle**（v0.7.6 的教训）：esbuild 只产 main.js，styles.css 是
// build-css 那条链。此前改完 CSS 只跑 npm run build，部署进 vault 的就是旧样式——
// Obsidian 只认一个 styles.css，用户眼里就是「改了没生效」。放在这里，两条链自动同源，
// 不需要谁记得先跑 build:css；门禁不过会直接 exit，不会带着坏 CSS 往下部署。
buildCss()

// ---- react-dom 的运行期 <script>（2026-10-13 / BUG-233）----------------------------
//
// 评审把「运行期建 <script>」列为 Error，判据是**产物里的字面串**。BUG-219 之后我们自己的
// 代码已经一处不剩，但 react-dom 19 的 client 入口（CJS，树摇不掉）自带三个「资源提升」
// 分支会 `createElement("script")`——插件从不渲染 `<script>` 子节点、也从不调
// `ReactDOM.preinit`，那是**死代码**。这里在装载期把它换成惰性的 `<template>`：死代码
// 永远建不出 `<script>`，且换的是标签名、不是把字面量藏起来（藏字面量才是评审说的代码混淆）。
// 完整理由、先例与「为什么不是 postinstall」见 scripts/react-dom-script-guard.mjs 的文件头。
const reactDomScriptNeutralizer = {
  name: 'react-dom-no-runtime-script-elements',
  setup(build) {
    let replaced = 0
    // 每轮构建从零计：watch 下不重置的话，第一轮之后「本轮一处都没中和」就再也报不出来了
    build.onStart(() => {
      replaced = 0
    })
    build.onLoad({ filter: /react-dom[\\/]cjs[\\/][^\\/]+\.js$/ }, (args) => {
      const { code, replaced: n } = neutralizeScriptElements(fs.readFileSync(args.path, 'utf8'))
      replaced += n
      return { contents: code, loader: 'js' }
    })
    build.onEnd((result) => {
      if (result.errors.length > 0) return
      if (replaced === 0) {
        // 不拦构建：上游哪天自己修了，这是好消息，不该把发版卡住。但也不能静默——
        // 说明这条补丁的靶子没了，该复核后退役（而不是留一段永远空转的代码）。
        console.warn(
          '[build] react-dom 里没找到 createElement("script")：中和补丁已无用武之地' +
            '（react-dom 升级了 / 换了打包形态）——去 scripts/react-dom-script-guard.mjs 复核后再决定是否退役它',
        )
      }
    })
  },
}

// 构建产物同步到各 vault 的插件目录（dev 热更新与 production 都生效）。
// 目标列表与 verify-deploy 共用 scripts/vault-targets.mjs（单一真源，别在这再抄一份）。
// 追加 vault 用环境变量 MOMO_VAULTS（多个绝对路径，用 ; 分隔）。
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const sameFile = (a, b) => fs.existsSync(a) && fs.existsSync(b) && sha256(a) === sha256(b)

/** 字体包的本地源目录（gitignore；由 scripts/fetch-fonts.mjs 铺，可选资产） */
const fontDir = path.join(projectDir, 'fonts')
const hasFonts = fs.existsSync(fontDir)

// 同步部署到 vault 的插件目录；vault 不存在时跳过，但一定打印结果（不静默失败）
const deployPlugin = {
  name: 'deploy-to-vault',
  setup(build) {
    build.onEnd((result) => {
      if (result.errors.length > 0) return
      const deployed = []
      const skipped = []
      const problems = []
      for (const dest of vaultPluginDirs()) {
        const vault = path.resolve(dest, '../../..')
        if (!fs.existsSync(vault)) {
          skipped.push(vault)
          continue
        }
        fs.mkdirSync(dest, { recursive: true })
        for (const file of ARTIFACTS) {
          const src = path.join(projectDir, file)
          if (!fs.existsSync(src)) {
            problems.push(`${dest} 缺产物 ${file}`)
            continue
          }
          fs.copyFileSync(src, path.join(dest, file))
          // 复制成功 ≠ 内容一致：半写盘 / 目标只读 / 落到别的路径，都会静默留下旧产物。
          // 逐个字节校验，把「以为部署了」变成看得见的失败（v0.7.6 就是这么白屏一轮的）。
          if (!sameFile(src, path.join(dest, file))) problems.push(`${dest}\\${file} 与源不一致`)
        }
        // 清理历史产物：CodeMirror 迁移后不再产出 Inter 字体文件（旧 CSS 也只引用它们）
        for (const name of fs.readdirSync(dest)) {
          if (/^inter-v12-.*\.woff2?$/.test(name)) fs.rmSync(path.join(dest, name))
        }
        // 同类清理：**已退役的产物**（STALE_ARTIFACTS）留在目标目录里就是死文件——
        // 2026-10-13（BUG-219）起 globe3d.js 不再产出（three 打进 main.js），老 vault
        // 里那份必须删掉，否则「部署目录里不许再出现 globe3d.js」永远不成立。
        for (const name of STALE_ARTIFACTS) {
          const stale = path.join(dest, name)
          if (fs.existsSync(stale)) fs.rmSync(stale)
        }
        // 开源字体包（2026-10-13，按需下载复活）：本地构建把 fonts/ 铺进插件目录的
        // fonts/ 子目录——与运行期下载的落盘布局一致（service.fontPackStatus 按文件
        // 齐不齐判「装没装」），于是设置页的字体格直接是「已下载」可用态。fonts/
        // 是 gitignore 的可选资产：contributor 没跑 fetch-fonts 也照样能构建，所以
        // 缺失只提示、不算问题（真实用户那条路是运行期从 release 按需下载）。
        if (hasFonts) {
          const fontDst = path.join(dest, 'fonts')
          fs.mkdirSync(fontDst, { recursive: true })
          for (const name of fs.readdirSync(fontDir)) {
            const src = path.join(fontDir, name)
            if (!fs.statSync(src).isFile()) continue
            fs.copyFileSync(src, path.join(fontDst, name))
            if (!sameFile(src, path.join(fontDst, name))) problems.push(`${dest}\\fonts\\${name} 与源不一致`)
          }
          // 清死文件：v1.0.0 之前铺进插件目录的旧字体（LXGWWenKaiLite-*.ttf 那批）
          // 不在当前资产清单里，留着只是占地方——运行期只认 FONT_PACK_ASSETS 这五个名字。
          // 仅在本地 fonts/ 存在时清（那时才知道「当前资产集」是什么；没有它就不动
          // 插件目录，免得把用户运行期下载下来的字体误删）。
          for (const name of fs.readdirSync(fontDst)) {
            if (!FONT_PACK_ASSETS.includes(name)) fs.rmSync(path.join(fontDst, name), { force: true })
          }
        }
        deployed.push(dest)
      }
      const note = skipped.length > 0 ? `（未找到 vault：${skipped.length} 个，已跳过）` : ''
      console.log(`[deploy] → ${deployed.join('\n           ') || '(无)'}${note}`)
      if (!hasFonts) {
        console.log(
          '[deploy] fonts/ 不在（没跑 node scripts/fetch-fonts.mjs）→ 不铺字体；' +
            '设置页的字体格是「未下载」态，点一下会走 release 下载（需要这一版已发布）',
        )
      }
      // 零目标（既没部署、也没遇到「vault 不存在」）与「配了路径但机器上没有那些 vault」
      // 是两回事：后者是 skipped，前者说明 MOMO_VAULTS 整个没设。对开源贡献者
      // 「(无)」莫名其妙，这里说清修法。
      // 只提示、不拦人：零目标 = 跳过部署、build 仍 exit 0——CI/release 流水线正是
      // 依赖这一点（CI 里没有 MOMO_VAULTS，产物照常产出并上传为 artifact）。
      if (deployed.length === 0 && skipped.length === 0) {
        console.log(
          '[deploy] 未配置部署目标（MOMO_VAULTS 没设）→ 跳过部署；产物仍在工程根。多个绝对路径用 `;` 分隔',
        )
      }
      // 发布阻断自检（2026-10-13 / BUG-233）：产物里不许出现运行期建 <script> 的调用。
      // 上面的 onLoad 负责中和 react-dom 的死代码，这一条是**兜底门禁**——补丁失效、
      // react-dom 换了打包形态、新依赖带进来，三种都在这里红，而不是等商店评审打回。
      // 放在部署循环之外：CI 里没有 vault（deployed / skipped 都是空）时同样要查，
      // 而发版链（本仓 `npm run build` 与公开仓 CI 的同一条命令）正是靠 exit 1 停下。
      const mainJs = path.join(projectDir, 'main.js')
      if (fs.existsSync(mainJs)) {
        problems.push(...scriptElementProblems(fs.readFileSync(mainJs, 'utf8')))
      }
      if (process.exitCode === 1 || problems.length > 0) {
        console.error(`[deploy] 校验失败 ${problems.length} 项：\n  ${problems.join('\n  ')}`)
        process.exitCode = 1
      }
    })
  },
}

const context = await esbuild.context({
  entryPoints: [path.join(projectDir, 'src/main.ts')],
  bundle: true,
  external: ['obsidian', 'electron', '@codemirror/view', '@codemirror/state'],
  format: 'cjs',
  target: 'es2021',
  logLevel: 'info',
  sourcemap: production ? false : 'inline',
  treeShaking: true,
  outfile: path.join(projectDir, 'main.js'),
  minify: production,
  // N09（AGENTS.md §8）：console.debug 标成 pure → 树 shaking 时整条调用可被摘掉，
  // 生产产物不留排查日志。不用的 drop: ['console']：那会把 service.ts 里
  // 十处 console.error 一起删光，错误上报不能丢。
  pure: ['console.debug'],  jsx: 'automatic',
  conditions: ['style', 'browser', 'default'],
  loader: { '.png': 'dataurl', '.svg': 'dataurl' },
  plugins: [reactDomScriptNeutralizer, deployPlugin],
})

if (production) {
  await context.rebuild()
  // 别写死 exit(0)：部署校验失败时 onEnd 会把 process.exitCode 设成 1，
  // 这里原样带出去，否则「校验不过」会被这个 0 悄悄吞掉。
  process.exit(process.exitCode ?? 0)
} else {
  await context.watch()
}
