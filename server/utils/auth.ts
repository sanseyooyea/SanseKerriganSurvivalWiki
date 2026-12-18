import jwt from 'jsonwebtoken'
import type { H3Event } from 'h3'
import { getDb } from '~/server/utils/db'

const JWT_SECRET = process.env.JWT_SECRET
// 生产环境必须显式配置密钥；缺失则直接拒绝启动，避免用可预测的默认值签发 token。
if (!JWT_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('JWT_SECRET 环境变量未配置，拒绝以默认密钥启动')
}
const SECRET = JWT_SECRET || 'ks2-wiki-dev-secret-change-in-prod'

export interface TokenPayload {
  userId: number
  username: string
  role: string
  tokenVersion?: number
}

export interface AuthUser {
  id: number
  username: string
  role: 'admin' | 'editor' | 'user'
  handle: string
  email: string
  /** 封禁截止（UTC datetime 文本），'' 表示未封禁 */
  banned_until: string
  ban_reason: string
}

/** 永久封禁的哨兵值 */
export const PERMANENT_BAN = '9999-12-31 00:00:00'

/** 当前是否处于封禁期（banned_until 是 SQLite datetime('now') 同格式的 UTC 文本，可直接字典序比较） */
export function isBanned(u: { banned_until?: string | null }): boolean {
  const b = u.banned_until || ''
  if (!b) return false
  return b > new Date().toISOString().replace('T', ' ').slice(0, 19)
}

// last_seen_at 节流写：同一用户 10 分钟内只写一次库
const lastSeenWritten = new Map<number, number>()
function touchLastSeen(id: number) {
  const now = Date.now()
  if (now - (lastSeenWritten.get(id) || 0) < 10 * 60 * 1000) return
  lastSeenWritten.set(id, now)
  try { getDb().prepare(`UPDATE users SET last_seen_at = datetime('now') WHERE id = ?`).run(id) } catch {}
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, SECRET, { expiresIn: '7d' })
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, SECRET) as TokenPayload
  } catch {
    return null
  }
}

/**
 * 校验请求携带的有效 token，并从数据库取出最新的用户记录。
 * token 里的 role 只是签发时的快照，权限判断必须以库里当前 role 为准，
 * 否则降权后 7 天内旧 token 仍能越权操作。
 * 同时校验 tokenVersion：密码重置后旧 token 立即失效。
 * 封禁中的用户：读请求（GET/HEAD）照常放行，写请求一律 403。
 * 个别只读但需要知道封禁状态的端点（如 /api/auth/me）传 allowBanned 也不影响——GET 本就放行。
 */
export function requireUser(event: H3Event): AuthUser {
  const auth = getHeader(event, 'authorization')
  if (!auth?.startsWith('Bearer ')) {
    throw createError({ statusCode: 401, message: '未登录' })
  }
  const payload = verifyToken(auth.slice(7))
  if (!payload) {
    throw createError({ statusCode: 401, message: '登录已过期' })
  }
  const db = getDb()
  const user = db
    .prepare('SELECT id, username, role, handle, email, token_version, banned_until, ban_reason FROM users WHERE id = ?')
    .get(payload.userId) as (AuthUser & { token_version: number }) | undefined
  if (!user) {
    throw createError({ statusCode: 401, message: '用户不存在' })
  }
  // tokenVersion 校验：旧 token 无此字段视为 0，与默认值匹配
  if ((payload.tokenVersion ?? 0) !== (user.token_version ?? 0)) {
    throw createError({ statusCode: 401, message: '密码已变更，请重新登录' })
  }
  touchLastSeen(user.id)
  const method = event.method || 'GET'
  if (method !== 'GET' && method !== 'HEAD' && isBanned(user)) {
    const forever = user.banned_until >= PERMANENT_BAN
    const until = forever ? '永久' : `至 ${user.banned_until} (UTC)`
    throw createError({
      statusCode: 403,
      message: `账号已被封禁（${until}）${user.ban_reason ? '：' + user.ban_reason : ''}`,
    })
  }
  const { token_version: _tv, ...rest } = user
  return { ...rest, handle: user.handle || '', email: user.email || '', banned_until: user.banned_until || '', ban_reason: user.ban_reason || '' }
}

/** 在 requireUser 基础上，要求用户角色在 roles 白名单内。 */
export function requireRole(event: H3Event, roles: AuthUser['role'][]): AuthUser {
  const user = requireUser(event)
  if (!roles.includes(user.role)) {
    throw createError({ statusCode: 403, message: '权限不足' })
  }
  return user
}
