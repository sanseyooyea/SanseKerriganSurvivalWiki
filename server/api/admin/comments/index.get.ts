import { getDb } from '~/server/utils/db'
import { requireRole } from '~/server/utils/auth'
import { pageParams, likeEscape } from '~/server/utils/audit'

// 全站评论列表（最新在前），支持关键词 / 页面 / 用户过滤
export default defineEventHandler((event) => {
  requireRole(event, ['admin'])
  const q = getQuery(event)
  const { page, size, offset } = pageParams(q, 30)
  const where: string[] = []
  const params: any[] = []
  const kw = typeof q.q === 'string' ? q.q.trim().slice(0, 64) : ''
  if (kw) { where.push(`c.content LIKE ? ESCAPE '\\'`); params.push(likeEscape(kw)) }
  if (typeof q.slug === 'string' && q.slug) { where.push('c.page_slug = ?'); params.push(q.slug.slice(0, 200)) }
  const uid = Number(q.user)
  if (Number.isInteger(uid) && uid > 0) { where.push('c.user_id = ?'); params.push(uid) }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
  const db = getDb()
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM comments c ${whereSql}`).get(...params) as any).n
  const comments = db.prepare(`
    SELECT c.id, c.page_slug, c.content, c.created_at, c.user_id, u.username,
           CASE WHEN u.banned_until != '' AND u.banned_until > datetime('now') THEN 1 ELSE 0 END AS user_banned
    FROM comments c LEFT JOIN users u ON u.id = c.user_id
    ${whereSql} ORDER BY c.id DESC LIMIT ? OFFSET ?
  `).all(...params, size, offset)
  return { total, page, size, comments }
})
