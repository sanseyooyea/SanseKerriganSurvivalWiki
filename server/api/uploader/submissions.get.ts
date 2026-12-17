import { getDb } from '~/server/utils/db'
import { requireUser } from '~/server/utils/auth'
import { getSubmissions, publicSubmission, kickForwarder, type SubmissionRow } from '~/server/utils/uploader'
import { isValidHash } from '~/server/utils/replays'

/**
 * ?hashes=a,b,c   指定录像的转发状态（客户端轮询，最多 200 个）
 * 不带 hashes      我最近上传的录像，?page=1 起，每页 50
 */
export default defineEventHandler((event) => {
  const user = requireUser(event)
  kickForwarder()
  const q = getQuery(event)
  if (q.hashes) {
    const hashes = [...new Set(String(q.hashes).toLowerCase().split(',').filter(isValidHash))].slice(0, 200)
    return { items: getSubmissions(hashes, user.id) }
  }

  const page = Math.max(1, Math.min(1000, Number(q.page) || 1))
  const db = getDb()
  const rows = db.prepare(`
    SELECT s.*, r.status AS analysis FROM uploader_submissions s
    LEFT JOIN replays r ON r.hash = s.hash
    WHERE s.user_id = ? ORDER BY s.created_at DESC, s.rowid DESC LIMIT 50 OFFSET ?`)
    .all(user.id, (page - 1) * 50) as (SubmissionRow & { analysis: string | null })[]
  const total = (db.prepare(`SELECT COUNT(*) AS n FROM uploader_submissions WHERE user_id = ?`).get(user.id) as { n: number }).n
  return { list: rows.map(r => publicSubmission(r, r.analysis, user.id)), total, page }
})
