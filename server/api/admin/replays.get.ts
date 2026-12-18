import { getDb } from '~/server/utils/db'
import { requireRole } from '~/server/utils/auth'
import { pageParams } from '~/server/utils/audit'

const STATUSES = ['queued', 'processing', 'done', 'failed']

// 录像解析队列（管理视角）：含未完成和失败的
export default defineEventHandler((event) => {
  requireRole(event, ['admin'])
  const q = getQuery(event)
  const { page, size, offset } = pageParams(q, 30)
  const status = typeof q.status === 'string' && STATUSES.includes(q.status) ? q.status : ''
  const db = getDb()
  const where = status ? 'WHERE r.status = ?' : ''
  const params = status ? [status] : []
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM replays r ${where}`).get(...params) as any).n
  const counts = Object.fromEntries((db.prepare(`SELECT status, COUNT(*) AS n FROM replays GROUP BY status`).all() as any[]).map(r => [r.status, r.n]))
  const disk = (db.prepare(`SELECT COALESCE(SUM(size + json_size), 0) AS b FROM replays WHERE status = 'done'`).get() as any).b
  const replays = db.prepare(`
    SELECT r.hash, r.status, r.error, r.file_name, r.size, r.json_size, r.attempts, r.created_at, r.parsed_at,
           u.username AS uploader
    FROM replays r LEFT JOIN users u ON u.id = r.uploader_id
    ${where}
    ORDER BY CASE r.status WHEN 'processing' THEN 0 WHEN 'queued' THEN 1 WHEN 'failed' THEN 2 ELSE 3 END, r.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, size, offset)
  return { total, page, size, counts, disk, replays }
})
