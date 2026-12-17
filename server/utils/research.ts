/**
 * 上传器「研究留存」：用户自愿同意后，把他之后通过上传器上传的录像长期保存一份，供站内研究
 * （如 ks2_econ_points 经济点位模型训练）。声明见 pages/uploader/privacy.vue。
 *
 * 规则：
 *  - 默认不同意。只有服务器记录的同意状态（且同意的声明版本不低于当前版本）和这次上传时客户端
 *    声明的同意（X-Research-Consent: 1）都成立，才留存；旧版客户端不带这个头，一律不留存。
 *  - 只留存同意之后上传的录像，不追溯之前的。声明升级后，旧版下留存的继续保留，新上传需重新同意。
 *  - 撤回同意：立即删除该用户的留存记录；不再有任何人同意留存的录像文件随即删除。
 *  - 服务器预检判定不是 KS2 录像的，删除留存。
 *  - 文件存 data/research/<hash>.SC2Replay，同一局多人同意只存一份，每人一条记录。
 */
import { existsSync, mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'fs'
import { join } from 'path'
import { getDb } from '~/server/utils/db'

/** 当前声明版本。声明有实质变更时加 1：旧版本的同意失效，客户端会重新询问 */
export const RESEARCH_TERMS_VERSION = 1

export const RESEARCH_DIR = join(process.cwd(), 'data', 'research')
const researchPath = (hash: string) => join(RESEARCH_DIR, `${hash}.SC2Replay`)

export interface ConsentState {
  consent: boolean
  version: number
  updatedAt: string | null
  currentVersion: number
  /** 当前因本人同意而留存的录像数 */
  retained: number
}

function consentRow(userId: number) {
  return getDb().prepare(`SELECT consent, version, updated_at FROM research_consent WHERE user_id = ?`)
    .get(userId) as { consent: number; version: number; updated_at: string } | undefined
}

/** 用户当前是否有效同意（同意且版本不低于当前声明） */
export function hasValidConsent(userId: number): boolean {
  const r = consentRow(userId)
  return !!r && r.consent === 1 && r.version >= RESEARCH_TERMS_VERSION
}

export function getConsent(userId: number): ConsentState {
  const r = consentRow(userId)
  const retained = (getDb().prepare(`SELECT COUNT(*) AS n FROM research_replays WHERE user_id = ?`).get(userId) as { n: number }).n
  return {
    consent: !!r && r.consent === 1 && r.version >= RESEARCH_TERMS_VERSION,
    version: r?.version ?? 0,
    updatedAt: r?.updated_at ?? null,
    currentVersion: RESEARCH_TERMS_VERSION,
    retained,
  }
}

/** 记录同意 / 撤回。撤回时删除该用户的全部留存，返回删除的记录数 */
export function setConsent(userId: number, consent: boolean, version: number): { removed: number } {
  const db = getDb()
  let removed = 0
  db.transaction(() => {
    db.prepare(`
      INSERT INTO research_consent (user_id, consent, version, updated_at) VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET consent = excluded.consent, version = excluded.version, updated_at = excluded.updated_at
    `).run(userId, consent ? 1 : 0, version)
    db.prepare(`INSERT INTO research_consent_log (user_id, consent, version) VALUES (?, ?, ?)`).run(userId, consent ? 1 : 0, version)
    if (!consent) {
      removed = db.prepare(`DELETE FROM research_replays WHERE user_id = ?`).run(userId).changes
    }
  })()
  if (removed) removeOrphanFiles()
  return { removed }
}

/** 上传时调用：同意有效才留存。失败只记日志，不影响上传本身 */
export function retainForResearch(hash: string, userId: number, data: Buffer, clientConsent: boolean) {
  if (!clientConsent || !hasValidConsent(userId)) return
  const db = getDb()
  // 先登记再写文件：清理孤儿文件时不会误删刚写入的
  const added = db.prepare(`INSERT OR IGNORE INTO research_replays (hash, user_id) VALUES (?, ?)`).run(hash, userId).changes
  try {
    if (!existsSync(RESEARCH_DIR)) mkdirSync(RESEARCH_DIR, { recursive: true })
    const p = researchPath(hash)
    if (!existsSync(p)) writeFileSync(p, data)
  } catch (e) {
    console.error('[research] 留存失败', hash, e)
    if (added) db.prepare(`DELETE FROM research_replays WHERE hash = ? AND user_id = ?`).run(hash, userId)
  }
}

/** 录像未通过服务器校验（不是 KS2 等）：删除留存 */
export function dropResearch(hash: string) {
  getDb().prepare(`DELETE FROM research_replays WHERE hash = ?`).run(hash)
  try { unlinkSync(researchPath(hash)) } catch {}
}

/** 删除没有任何留存记录的文件（撤回、账号删除后） */
export function removeOrphanFiles() {
  const db = getDb()
  // 兜底：已撤回同意的用户不应还有留存记录。声明升级不删旧留存（按旧版声明继续使用），只是新上传需要重新同意
  db.prepare(`DELETE FROM research_replays WHERE user_id NOT IN (SELECT user_id FROM research_consent WHERE consent = 1)`).run()
  let files: string[] = []
  try { files = readdirSync(RESEARCH_DIR) } catch { return }
  const keep = new Set((db.prepare(`SELECT DISTINCT hash FROM research_replays`).all() as { hash: string }[]).map(r => r.hash))
  for (const f of files) {
    const h = f.replace(/\.SC2Replay$/, '')
    if (!keep.has(h)) {
      try { unlinkSync(join(RESEARCH_DIR, f)) } catch {}
    }
  }
}
