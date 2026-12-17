import { createHash } from 'crypto'
import { writeFileSync } from 'fs'
import { getDb } from '~/server/utils/db'
import { requireUser } from '~/server/utils/auth'
import { readCappedBody, createRateWindow } from '~/server/utils/body'
import { retainForResearch } from '~/server/utils/research'
import {
  UPLOADER_MAX_BYTES, UPLOADER_MAX_PENDING, UPLOADER_MAX_PENDING_PER_USER,
  uploadPath, prepareUploaderStorage, kickForwarder, getSubmissions, type SubmissionRow,
} from '~/server/utils/uploader'

// 上传器批量补传时一小时几十上百局很正常，限额比网页上传宽；
// 另限请求次数（含重复文件），防止拿同一文件反复刷带宽。管理员不限。
const HOUR = 60 * 60 * 1000
const QUEUE_MAX = 300
const ATTEMPT_MAX = 600
const queued = createRateWindow(HOUR)
const attempts = createRateWindow(HOUR)

// 与 Lucy 中转、原版上传器一致的文件头：MPQ UserData 魔数 + 固定的 UserData 大小/偏移
const MAGIC = Buffer.from([0x4d, 0x50, 0x51, 0x1b, 0x00, 0x02, 0x00, 0x00, 0x00, 0x04])

/**
 * 上传器提交一个录像：请求体是文件原始字节。
 * 请求头：
 *   X-File-Name    文件名（encodeURIComponent）
 *   X-Replay-Hash  客户端算的 MD5，可选；与服务端不一致说明传输出错，拒收
 *   X-Played-At    对局时间（ISO 8601），可选，仅展示用
 *   X-Lucy-Sent    "1" 表示客户端在 wiki 不可用时已直连 Lucy 送达，这里只登记、不再转发
 * 立即返回；转发在后台进行，客户端用 GET /api/uploader/submissions?hashes= 轮询。
 */
export default defineEventHandler(async (event) => {
  const user = requireUser(event)
  const isAdmin = user.role === 'admin'

  const len = Number(getHeader(event, 'content-length') || 0)
  if (len > UPLOADER_MAX_BYTES) throw createError({ statusCode: 413, message: '录像超过 3MB，Lucy 不收' })
  if (!isAdmin && !attempts(user.id, ATTEMPT_MAX, true)) {
    throw createError({ statusCode: 429, message: '请求过于频繁，请稍后再试' })
  }
  if (!isAdmin && !queued(user.id, QUEUE_MAX, false)) {
    throw createError({ statusCode: 429, message: `上传过于频繁，请稍后再试（每小时 ${QUEUE_MAX} 个）` })
  }

  const data = await readCappedBody(event, UPLOADER_MAX_BYTES, '录像超过 3MB，Lucy 不收')
  if (!data.length) throw createError({ statusCode: 400, message: '空文件' })
  if (data.length < MAGIC.length || !data.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw createError({ statusCode: 400, message: '不是有效的星际争霸 II 录像文件（.SC2Replay）' })
  }

  const hash = createHash('md5').update(data).digest('hex')
  const claimed = String(getHeader(event, 'x-replay-hash') || '').toLowerCase()
  if (claimed && claimed !== hash) throw createError({ statusCode: 400, message: '文件校验不一致，传输可能出错，请重试' })

  const direct = getHeader(event, 'x-lucy-sent') === '1'
  // 客户端声明本人同意研究留存（还要服务器记录的同意有效，见 server/utils/research.ts）
  const researchConsent = getHeader(event, 'x-research-consent') === '1'
  let fileName = 'replay.SC2Replay'
  try { fileName = decodeURIComponent(getHeader(event, 'x-file-name') || '') || fileName } catch {}
  fileName = fileName.replace(/[\u0000-\u001f]/g, '').slice(0, 120)
  let playedAt: string | null = null
  const pa = getHeader(event, 'x-played-at')
  if (pa && !Number.isNaN(Date.parse(pa))) playedAt = new Date(pa).toISOString()

  const db = getDb()
  const existing = db.prepare(`SELECT * FROM uploader_submissions WHERE hash = ?`).get(hash) as SubmissionRow | undefined
  if (existing && existing.lucy_status !== 'failed') {
    // 客户端已直连送达、而这边还在排队：标为已送达，免得重复转发
    if (direct && existing.lucy_status === 'pending') {
      db.prepare(`UPDATE uploader_submissions SET lucy_status = 'sent', source = 'direct', lucy_error = '',
        sent_at = datetime('now') WHERE hash = ?`).run(hash)
    }
    if (existing.lucy_status !== 'rejected') retainForResearch(hash, user.id, data, researchConsent)
    return { submission: getSubmissions([hash], user.id)[hash], duplicate: true }
  }

  if (!direct) {
    const pending = (db.prepare(`SELECT COUNT(*) AS n FROM uploader_submissions WHERE lucy_status IN ('pending', 'sending')`)
      .get() as { n: number }).n
    if (pending >= UPLOADER_MAX_PENDING) throw createError({ statusCode: 503, message: '服务器转发队列已满，请稍后再试' })
    if (!isAdmin) {
      const mine = (db.prepare(`SELECT COUNT(*) AS n FROM uploader_submissions WHERE user_id = ? AND lucy_status IN ('pending', 'sending')`)
        .get(user.id) as { n: number }).n
      if (mine >= UPLOADER_MAX_PENDING_PER_USER) {
        throw createError({ statusCode: 429, message: `你已有 ${mine} 个录像在等待转发，请稍后再传` })
      }
    }
  }

  prepareUploaderStorage()
  writeFileSync(uploadPath(hash), data)
  db.prepare(`
    INSERT INTO uploader_submissions (hash, user_id, file_name, size, played_at, lucy_status, lucy_error,
      lucy_attempts, next_attempt_at, source, precheck, created_at, sent_at)
    VALUES (?, ?, ?, ?, ?, ?, '', 0, 0, ?, NULL, datetime('now'), ?)
    ON CONFLICT(hash) DO UPDATE SET user_id = excluded.user_id, file_name = excluded.file_name, size = excluded.size,
      played_at = excluded.played_at, lucy_status = excluded.lucy_status, lucy_error = '', lucy_attempts = 0,
      next_attempt_at = 0, source = excluded.source, created_at = datetime('now'), sent_at = excluded.sent_at
  `).run(hash, user.id, fileName, data.length, playedAt,
    direct ? 'sent' : 'pending', direct ? 'direct' : 'wiki', direct ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null)

  retainForResearch(hash, user.id, data, researchConsent)
  if (!isAdmin) queued(user.id, QUEUE_MAX, true)
  if (!direct) kickForwarder()

  return { submission: getSubmissions([hash], user.id)[hash], duplicate: false }
})
