import { existsSync } from 'fs'
import { getDb } from '~/server/utils/db'
import { requireRole } from '~/server/utils/auth'
import { audit } from '~/server/utils/audit'
import { kickForwarder, uploadPath } from '~/server/utils/uploader'

// 把转发失败（failed）的提交重新放回队列；文件已被清理的无法重试
export default defineEventHandler(async (event) => {
  const admin = requireRole(event, ['admin'])
  const body = await readBody(event)
  const hash = String(body?.hash || '').toLowerCase()
  if (!/^[0-9a-f]{32}$/.test(hash)) throw createError({ statusCode: 400, message: '参数错误' })
  const db = getDb()
  const row = db.prepare(`SELECT lucy_status FROM uploader_submissions WHERE hash = ?`).get(hash) as any
  if (!row) throw createError({ statusCode: 404, message: '记录不存在' })
  if (row.lucy_status !== 'failed') throw createError({ statusCode: 409, message: '只有转发失败的记录可以重试' })
  if (!existsSync(uploadPath(hash))) throw createError({ statusCode: 410, message: '服务器上的录像文件已清理，无法重试' })
  db.prepare(`UPDATE uploader_submissions SET lucy_status = 'pending', lucy_error = '', lucy_attempts = 0, next_attempt_at = 0 WHERE hash = ?`).run(hash)
  audit(admin.id, 'uploader.retry', 'submission', hash)
  kickForwarder()
  return { success: true }
})
