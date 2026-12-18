import { getDb } from '~/server/utils/db'
import { requireRole } from '~/server/utils/auth'
import { pageParams, likeEscape } from '~/server/utils/audit'

// 管理操作日志，可按动作前缀（user / feedback / comment / replay / uploader / review）过滤
export default defineEventHandler((event) => {
  requireRole(event, ['admin'])
  const q = getQuery(event)
  const { page, size, offset } = pageParams(q, 50)
  const domain = typeof q.domain === 'string' && /^[a-z]+$/.test(q.domain) ? q.domain : ''
  const db = getDb()
  const kw = typeof q.q === 'string' ? q.q.trim().slice(0, 64) : ''
  const conds: string[] = []
  const params: any[] = []
  if (domain) { conds.push('l.action LIKE ?'); params.push(`${domain}.%`) }
  if (kw) {
    conds.push(`(l.detail LIKE ? ESCAPE '\\' OR l.target_id = ? OR u.username LIKE ? ESCAPE '\\')`)
    params.push(likeEscape(kw), kw, likeEscape(kw))
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM admin_audit_log l LEFT JOIN users u ON u.id = l.admin_id ${where}`).get(...params) as any).n
  const rows = db.prepare(`
    SELECT l.*, u.username AS admin_name FROM admin_audit_log l
    LEFT JOIN users u ON u.id = l.admin_id
    ${where} ORDER BY l.id DESC LIMIT ? OFFSET ?
  `).all(...params, size, offset)
  return { total, page, size, logs: rows }
})
