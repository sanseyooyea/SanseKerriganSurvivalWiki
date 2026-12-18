import { getDb } from '~/server/utils/db'
import { requireRole } from '~/server/utils/auth'
import { pageParams } from '~/server/utils/audit'

const STATUSES = ['pending', 'sending', 'sent', 'rejected', 'failed']

// 录像上传器转发状态（管理视角）
export default defineEventHandler((event) => {
  requireRole(event, ['admin'])
  const q = getQuery(event)
  const { page, size, offset } = pageParams(q, 30)
  const status = typeof q.status === 'string' && STATUSES.includes(q.status) ? q.status : ''
  const db = getDb()
  const where = status ? 'WHERE s.lucy_status = ?' : ''
  const params = status ? [status] : []
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM uploader_submissions s ${where}`).get(...params) as any).n
  const counts = Object.fromEntries((db.prepare(`SELECT lucy_status AS s, COUNT(*) AS n FROM uploader_submissions GROUP BY lucy_status`).all() as any[]).map(r => [r.s, r.n]))
  const last24h = (db.prepare(`SELECT COUNT(*) AS n FROM uploader_submissions WHERE created_at >= datetime('now', '-1 day')`).get() as any).n
  const rows = db.prepare(`
    SELECT s.hash, s.file_name, s.size, s.played_at, s.lucy_status, s.lucy_error, s.lucy_attempts,
           s.next_attempt_at, s.source, s.created_at, s.sent_at, u.username
    FROM uploader_submissions s LEFT JOIN users u ON u.id = s.user_id
    ${where}
    ORDER BY s.created_at DESC, s.rowid DESC
    LIMIT ? OFFSET ?
  `).all(...params, size, offset)
  return { total, page, size, counts, last24h, submissions: rows }
})
