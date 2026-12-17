import { requireUser, signToken } from '~/server/utils/auth'
import { getDb } from '~/server/utils/db'

/**
 * 上传器常驻托盘，token 7 天过期后每周都要重新输密码太麻烦：
 * 客户端在 token 还有效时调用本接口换一个新的（滑动续期）。
 * 改密码会让 tokenVersion 变化，旧 token 在 requireUser 里就被拒，续期链随之断开。
 */
export default defineEventHandler((event) => {
  const user = requireUser(event)
  const row = getDb().prepare('SELECT token_version FROM users WHERE id = ?').get(user.id) as { token_version: number }
  const token = signToken({ userId: user.id, username: user.username, role: user.role, tokenVersion: row?.token_version ?? 0 })
  return { token, user }
})
