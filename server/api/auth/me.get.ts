import { requireUser, isBanned } from '~/server/utils/auth'

export default defineEventHandler(async (event) => {
  const user = requireUser(event)
  return { user: { id: user.id, username: user.username, role: user.role, handle: user.handle || '', email: user.email || '', banned_until: isBanned(user) ? user.banned_until : '', ban_reason: isBanned(user) ? user.ban_reason : '' } }
})
