import bcrypt from 'bcryptjs'
import { getDb } from '~/server/utils/db'
import { requireRole, PERMANENT_BAN } from '~/server/utils/auth'
import { audit, pageParams, likeEscape } from '~/server/utils/audit'

const HANDLE_RE = /^\d+-S2-\d+-\d+$/
const ROLES = ['admin', 'editor', 'user']

export default defineEventHandler(async (event) => {
  const admin = requireRole(event, ['admin'])
  const db = getDb()

  if (event.method === 'GET') {
    // ?q= 用户名/句柄/邮箱模糊搜；?role= 角色；?status=banned 只看封禁中；?sort=created|seen|id
    const q = getQuery(event)
    const { page, size, offset } = pageParams(q, 30)
    const where: string[] = []
    const params: any[] = []
    const kw = typeof q.q === 'string' ? q.q.trim().slice(0, 64) : ''
    if (kw) {
      where.push(`(u.username LIKE ? ESCAPE '\\' OR u.handle LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\' OR CAST(u.id AS TEXT) = ?)`)
      const l = likeEscape(kw)
      params.push(l, l, l, kw)
    }
    if (typeof q.role === 'string' && ROLES.includes(q.role)) {
      where.push('u.role = ?'); params.push(q.role)
    }
    if (q.status === 'banned') where.push(`u.banned_until != '' AND u.banned_until > datetime('now')`)
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const order = q.sort === 'seen'
      ? 'u.last_seen_at IS NULL, u.last_seen_at DESC'
      : q.sort === 'id' ? 'u.id' : 'u.id DESC'

    const total = (db.prepare(`SELECT COUNT(*) AS n FROM users u ${whereSql}`).get(...params) as any).n
    const users = db.prepare(`
      SELECT u.id, u.username, u.role, u.handle, u.email, u.created_at, u.last_seen_at,
             CASE WHEN u.banned_until != '' AND u.banned_until > datetime('now') THEN u.banned_until ELSE '' END AS banned_until,
             u.ban_reason,
             (SELECT COUNT(*) FROM feedback f WHERE f.user_id = u.id) AS n_feedback,
             (SELECT COUNT(*) FROM comments c WHERE c.user_id = u.id) AS n_comments,
             (SELECT COUNT(*) FROM wiki_edit_reviews r WHERE r.submitted_by = u.id) AS n_edits,
             (SELECT COUNT(*) FROM replays r WHERE r.uploader_id = u.id) AS n_replays
      FROM users u ${whereSql}
      ORDER BY ${order}
      LIMIT ? OFFSET ?
    `).all(...params, size, offset) as any[]
    // 后台列表只需知道「有没有绑邮箱」，给脱敏形式，避免截图外泄
    for (const u of users) u.email = maskEmail(u.email || '')
    return { total, page, size, users }
  }

  if (event.method === 'PATCH') {
    const body = await readBody(event)
    // 兼容旧调用：无 action 字段时按「改角色」处理
    const action = body.action || 'setRole'
    const userId = body.userId

    if (!userId || typeof userId !== 'number') {
      throw createError({ statusCode: 400, message: '缺少目标用户' })
    }
    const target = db.prepare('SELECT id, username, role, handle FROM users WHERE id = ?').get(userId) as any
    if (!target) {
      throw createError({ statusCode: 404, message: '用户不存在' })
    }
    return handleAction(db, admin, action, target, body)
  }
})

function maskEmail(e: string) {
  const at = e.indexOf('@')
  if (at < 1) return e ? '***' : ''
  return e[0] + '***' + e.slice(at)
}

async function handleAction(db: any, admin: any, action: string, target: any, body: any) {
  const userId = target.id as number

  if (action === 'setRole') {
    const { role } = body
    if (!ROLES.includes(role)) {
      throw createError({ statusCode: 400, message: '角色不合法' })
    }
    // 防止管理员把自己降级后系统再无管理员入口
    if (userId === admin.id && role !== 'admin') {
      throw createError({ statusCode: 400, message: '不能修改自己的管理员角色' })
    }
    if (role === target.role) return { success: true, role }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, userId)
    audit(admin.id, 'user.role', 'user', userId, { username: target.username, from: target.role, to: role })
    return { success: true, role }
  }

  if (action === 'resetPassword') {
    const { password } = body
    if (!password || typeof password !== 'string' || password.length < 6) {
      throw createError({ statusCode: 400, message: '密码至少6位' })
    }
    const hash = bcrypt.hashSync(password, 10)
    db.prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?').run(hash, userId)
    audit(admin.id, 'user.password', 'user', userId, { username: target.username })
    return { success: true, note: '密码已重置，该用户所有已登录会话已失效' }
  }

  if (action === 'setHandle') {
    const raw = body.handle
    const trimmed = typeof raw === 'string' ? raw.trim() : ''
    // 空串 = 清空句柄，跳过外部校验
    if (!trimmed) {
      db.prepare('UPDATE users SET handle = ? WHERE id = ?').run('', userId)
      audit(admin.id, 'user.handle', 'user', userId, { username: target.username, from: target.handle, to: '' })
      return { success: true, handle: '' }
    }
    if (!HANDLE_RE.test(trimmed)) {
      throw createError({ statusCode: 400, message: '句柄格式不正确，应为类似 5-S2-1-1194668 的格式' })
    }
    try {
      const data = await $fetch<any>(`https://194823.xyz/api/player?player_handle=${encodeURIComponent(trimmed)}`, {
        headers: { Accept: 'application/json' },
        timeout: 8000,
      })
      if (!data || !data.player_handle) {
        throw createError({ statusCode: 400, message: '未找到该句柄对应的玩家数据' })
      }
    } catch (e: any) {
      if (e.statusCode === 400) throw e
      throw createError({ statusCode: 400, message: '无法验证句柄，请检查格式是否正确' })
    }
    db.prepare('UPDATE users SET handle = ? WHERE id = ?').run(trimmed, userId)
    audit(admin.id, 'user.handle', 'user', userId, { username: target.username, from: target.handle, to: trimmed })
    return { success: true, handle: trimmed }
  }

  if (action === 'ban') {
    // days: 正整数天数；0 或缺省 = 永久
    if (userId === admin.id) throw createError({ statusCode: 400, message: '不能封禁自己' })
    if (target.role === 'admin') throw createError({ statusCode: 400, message: '不能封禁管理员，请先调整其角色' })
    const days = Math.floor(Number(body.days) || 0)
    if (days < 0 || days > 3650) throw createError({ statusCode: 400, message: '封禁天数不合法' })
    const reason = String(body.reason || '').trim().slice(0, 200)
    const until = days > 0
      ? (db.prepare(`SELECT datetime('now', ?) AS t`).get(`+${days} days`) as any).t
      : PERMANENT_BAN
    db.prepare('UPDATE users SET banned_until = ?, ban_reason = ? WHERE id = ?').run(until, reason, userId)
    audit(admin.id, 'user.ban', 'user', userId, { username: target.username, days: days || 'permanent', reason })
    return { success: true, banned_until: until, ban_reason: reason }
  }

  if (action === 'unban') {
    db.prepare(`UPDATE users SET banned_until = '', ban_reason = '' WHERE id = ?`).run(userId)
    audit(admin.id, 'user.unban', 'user', userId, { username: target.username })
    return { success: true, banned_until: '', ban_reason: '' }
  }

  if (action === 'logoutAll') {
    db.prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(userId)
    audit(admin.id, 'user.logout', 'user', userId, { username: target.username })
    return { success: true, note: '该用户所有已登录会话已失效' }
  }

  throw createError({ statusCode: 400, message: '未知操作' })
}
