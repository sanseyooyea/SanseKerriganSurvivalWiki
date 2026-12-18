import { getDb } from '~/server/utils/db'
import { requireUser, verifyToken } from '~/server/utils/auth'
import { pageParams, likeEscape } from '~/server/utils/audit'
import { FB_CATEGORIES, FB_STATUSES, feedbackPostLimit } from '~/server/utils/feedback'

// 可选地从请求里解析当前用户 id（用于标记“我是否点过赞”），未登录返回 0
function optionalUserId(event: any): number {
  const auth = getHeader(event, 'authorization')
  if (!auth?.startsWith('Bearer ')) return 0
  const payload = verifyToken(auth.slice(7))
  return payload?.userId || 0
}

export default defineEventHandler(async (event) => {
  const db = getDb()

  if (event.method === 'GET') {
    // ?category ?status ?q 关键词 ?mine=1 ?sort=hot|new|active ?page ?size
    // ?similar=标题 → 只返回最多 5 条可能重复的（提交前查重用）
    const meId = optionalUserId(event)
    const query = getQuery(event)

    if (typeof query.similar === 'string') {
      const words = query.similar.trim().slice(0, 100).split(/[\s,，。.!！?？、]+/).filter(w => w.length >= 2).slice(0, 5)
      if (!words.length) return { similar: [] }
      const conds = words.map(() => `(title LIKE ? ESCAPE '\\' OR content LIKE ? ESCAPE '\\')`).join(' OR ')
      const params = words.flatMap(w => [likeEscape(w), likeEscape(w)])
      const similar = db.prepare(`
        SELECT id, title, status, category FROM feedback
        WHERE status != 'duplicate' AND (${conds})
        ORDER BY (status IN ('pending', 'accepted')) DESC, id DESC LIMIT 5
      `).all(...params)
      return { similar }
    }

    const { page, size, offset } = pageParams(query, 20, 50)
    const where: string[] = []
    const params: any[] = []
    const category = query.category as string | undefined
    const status = query.status as string | undefined
    if (category && (FB_CATEGORIES as readonly string[]).includes(category)) {
      where.push('f.category = ?'); params.push(category)
    }
    if (status && (FB_STATUSES as readonly string[]).includes(status)) {
      where.push('f.status = ?'); params.push(status)
    } else if (status !== 'all') {
      // 默认不显示已合并的重复项
      where.push(`f.status != 'duplicate'`)
    }
    const kw = typeof query.q === 'string' ? query.q.trim().slice(0, 64) : ''
    if (kw) {
      where.push(`(f.title LIKE ? ESCAPE '\\' OR f.content LIKE ? ESCAPE '\\' OR CAST(f.id AS TEXT) = ?)`)
      params.push(likeEscape(kw), likeEscape(kw), kw.replace(/^#/, ''))
    }
    if (query.mine && meId) { where.push('f.user_id = ?'); params.push(meId) }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''

    const order = query.sort === 'new'
      ? 'f.created_at DESC'
      : query.sort === 'active'
        ? 'COALESCE(f.last_activity_at, f.updated_at, f.created_at) DESC'
        : `CASE f.status WHEN 'pending' THEN 0 WHEN 'accepted' THEN 1 WHEN 'done' THEN 2 ELSE 3 END, votes DESC, f.created_at DESC`

    const total = (db.prepare(`SELECT COUNT(*) AS n FROM feedback f ${whereSql}`).get(...params) as any).n
    const list = db.prepare(`
      SELECT f.id, f.category, f.title, f.content, f.status, f.admin_note, f.duplicate_of,
             f.created_at, f.updated_at, f.last_activity_at, f.user_id, u.username,
             (SELECT COUNT(*) FROM feedback_votes v WHERE v.feedback_id = f.id) AS votes,
             (SELECT COUNT(*) FROM feedback_replies r WHERE r.feedback_id = f.id AND r.kind = 'comment') AS replies,
             EXISTS(SELECT 1 FROM feedback_votes v WHERE v.feedback_id = f.id AND v.user_id = ?) AS voted
      FROM feedback f
      LEFT JOIN users u ON f.user_id = u.id
      ${whereSql}
      ORDER BY ${order}
      LIMIT ? OFFSET ?
    `).all(meId, ...params, size, offset)

    // 各状态计数（按当前分类/关键词过滤，不按状态过滤），用于筛选条上的数字
    const cntWhere: string[] = []
    const cntParams: any[] = []
    if (category && (FB_CATEGORIES as readonly string[]).includes(category)) { cntWhere.push('category = ?'); cntParams.push(category) }
    const counts = Object.fromEntries((db.prepare(
      `SELECT status, COUNT(*) AS n FROM feedback ${cntWhere.length ? 'WHERE ' + cntWhere.join(' AND ') : ''} GROUP BY status`,
    ).all(...cntParams) as any[]).map(r => [r.status, r.n]))

    return { feedback: list, total, page, size, counts }
  }

  if (event.method === 'POST') {
    const user = requireUser(event)
    const body = await readBody(event)
    const title = String(body.title || '').trim()
    const content = String(body.content || '').trim()
    let category = String(body.category || 'feature').trim()
    if (!(FB_CATEGORIES as readonly string[]).includes(category)) category = 'feature'
    if (!title) throw createError({ statusCode: 400, message: '标题不能为空' })
    if (title.length > 100) throw createError({ statusCode: 400, message: '标题过长（最多100字）' })
    if (content.length > 5000) throw createError({ statusCode: 400, message: '内容过长（最多5000字）' })
    if (user.role !== 'admin' && !feedbackPostLimit(user.id, 5, true)) {
      throw createError({ statusCode: 429, message: '提交太频繁，请稍后再试' })
    }

    const info = db.prepare(
      `INSERT INTO feedback (user_id, category, title, content, last_activity_at) VALUES (?, ?, ?, ?, datetime('now'))`,
    ).run(user.id, category, title, content)

    return { success: true, id: Number(info.lastInsertRowid) }
  }
})
