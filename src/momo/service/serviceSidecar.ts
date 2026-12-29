// sidecar 域（云操作索引 + 账号段）——obsidian-free。
//
// C2 拆分（2026-12-30）：原先住在 service/index.ts 的 MomoService 里。本模块
// **不 import obsidian**（分层红线：src/momo 只有 service/index.ts 可以碰宿主
// API）；adapter 的 exists/read/write/remove 由 SidecarHost 注入，MomoService
// 在 index.ts 里组装适配器并把路径（cloudIndexPath / accountSidecarPath）传进来。
//
// 两个 sidecar 的形态与失败口径原样保留：
//   · 云索引（`<root>/.momo-cloud.json`，R9）：缺文件 / 读坏 / 脏盘 → 空机制，
//     不创建、不报错、不阻塞 onload；顶层残留键只报 stray（调用方置位后自愈擦除）。
//   · 账号段（`<configDir>/plugins/<插件 id>/account.json`，v3）：三态读取——
//     确认没有 / JSON 坏 = 未登录（unreadable:false）；读 IO 失败 = unreadable:true
//     （调用方必须跳过搬迁写盘，否则「null=删文件」会把真实 token 擦掉）。
//     null = 删文件（不是写空文件）。

import { accountFromDisk, serializeAccount, type MomoAccount } from './serviceDisk'
import {
  cloudStrayKeys,
  emptyCloudIndex,
  sanitizeCloudIndex,
  serializeCloudIndex,
  type MomoCloudIndex,
} from './serviceCloud'

/** sidecar 域与宿主之间的最小接口（vault.adapter 的四个动作） */
export interface SidecarHost {
  exists(path: string): Promise<boolean>
  read(path: string): Promise<string>
  write(path: string, data: string): Promise<void>
  remove(path: string): Promise<void>
}

/** 读云操作索引的结果：cloud 恒为合法索引；stray = 撞见顶层残留键（调用方记账自愈） */
export interface CloudIndexRead {
  cloud: MomoCloudIndex
  stray: boolean
}

/**
 * 读云操作索引（R9）：缺文件 / 读坏 / 脏盘一律收敛到空机制——**不创建、不报错、
 * 不阻塞 onload**。撞见顶层残留键只报 stray，由调用方在本次 init 收尾时顺手擦掉
 * （与 data.json 的自愈同一模式）。
 */
export async function readCloudIndex(host: SidecarHost, path: string): Promise<CloudIndexRead> {
  try {
    if (!(await host.exists(path))) return { cloud: emptyCloudIndex(), stray: false }
    const raw = JSON.parse(await host.read(path)) as unknown
    return { cloud: sanitizeCloudIndex(raw), stray: cloudStrayKeys(raw).length > 0 }
  } catch (e) {
    // JSON 坏 / 权限：按空索引处理，日志走 console.debug（AGENTS.md §8：构建时消失）
    console.debug('[Momo] 云索引读取失败，按空索引处理', e)
    return { cloud: emptyCloudIndex(), stray: false }
  }
}

/** 写云操作索引（R9 只有自愈路径会调；P4/P5 的功能写入随后接上） */
export async function writeCloudIndex(
  host: SidecarHost,
  path: string,
  cloud: MomoCloudIndex,
): Promise<void> {
  await host.write(path, serializeCloudIndex(cloud))
}

/**
 * 读账号段（BUG-147 起三态）：**确认没有**（文件不存在 / JSON 坏）→ `account: null,
 * unreadable: false`（未登录，允许搬迁擦除）；**读 IO 失败**（占用 / 锁 / 权限抖动）→
 * `unreadable: true`，调用方必须**跳过**搬迁写盘，保留 sidecar 与 data.json 里的 token。
 * 不创建文件、不抛出（与 readCloudIndex 同口径），形状净化在 accountFromDisk。
 */
export async function readAccount(
  host: SidecarHost,
  path: string,
): Promise<{ account: MomoAccount | null; unreadable: boolean }> {
  let exists: boolean
  try {
    exists = await host.exists(path)
  } catch (e) {
    console.debug('[Momo] 账号 sidecar 存在性检查失败，按「读不到」处理', e)
    return { account: null, unreadable: true }
  }
  if (!exists) return { account: null, unreadable: false }
  let raw: string
  try {
    raw = await host.read(path)
  } catch (e) {
    // 读 IO 失败：**不等于未登录**。旧实现一律返回 null，迁移分支据此 persistAccount
    // 的「null=删文件」把真实 token 删掉，并把 data.json 的 account 段一并擦除——不可逆。
    console.error('[Momo] 账号 sidecar 读取失败，按「不可读」处理（跳过搬迁写盘）', e)
    return { account: null, unreadable: true }
  }
  try {
    // 读到了：JSON 坏 = 确认是空（可搬迁擦除），不是「读不到」
    return { account: accountFromDisk(JSON.parse(raw) as unknown), unreadable: false }
  } catch (e) {
    console.debug('[Momo] 账号 sidecar JSON 坏，按未登录处理', e)
    return { account: null, unreadable: false }
  }
}

/**
 * 写账号段（登录 / 刷新 / 退出登录都走它；当前调用方只有 init 的 v3 搬迁，
 * P4 登录流程接上）。null = **删文件**（不是写空文件——盘上「没有这个文件」
 * 与「未登录」必须同一种形态，与 v2 时 data.json 丢 account 键同口径）。
 * 与 persist 分工：那条写 data.json（快照里没有 account），这条写 sidecar。
 */
export async function writeAccount(
  host: SidecarHost,
  path: string,
  account: MomoAccount | null,
): Promise<void> {
  if (account === null) {
    if (await host.exists(path)) await host.remove(path)
    return
  }
  await host.write(path, serializeAccount(account))
}
