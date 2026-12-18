import { getDb } from '~/server/utils/db'
import { requireRole } from '~/server/utils/auth'

// 管理后台总览：各类待办数量 + 最近动态，一次请求点亮首页与侧边栏徽章。
export default defineEventHandler((event) => {
  requireRole(event, ['admin'])
  const db = getDb()
  const n = (sql: string, ...p: any[]) => (db.prepare(sql).get(...p) as { n: number }).n

  const todos = {
    reviews: n(`SELECT COUNT(*) AS n FROM wiki_edit_reviews WHERE status = 'pending'`),
    feedback: n(`SELECT COUNT(*) AS n FROM feedback WHERE status = 'pending'`),
    replaysFailed: n(`SELECT COUNT(*) AS n FROM replays WHERE status = 'failed' AND parsed_at >= datetime('now', '-7 days')`),
    replaysQueued: n(`SELECT COUNT(*) AS n FROM replays WHERE status IN ('queued', 'processing')`),
    uploaderStuck: n(`SELECT COUNT(*) AS n FROM uploader_submissions WHERE lucy_status = 'failed' AND created_at >= datetime('now', '-7 days')`),
    uploaderPending: n(`SELECT COUNT(*) AS n FROM uploader_submissions WHERE lucy_status IN ('pending', 'sending')`),
  }

  const totals = {
    users: n(`SELECT COUNT(*) AS n FROM users`),
    usersNew7d: n(`SELECT COUNT(*) AS n FROM users WHERE created_at >= datetime('now', '-7 days')`),
    usersActive7d: n(`SELECT COUNT(*) AS n FROM users WHERE last_seen_at >= datetime('now', '-7 days')`),
    banned: n(`SELECT COUNT(*) AS n FROM users WHERE banned_until != '' AND banned_until > datetime('now')`),
    pages: n(`SELECT COUNT(*) AS n FROM wiki_pages`),
    comments7d: n(`SELECT COUNT(*) AS n FROM comments WHERE created_at >= datetime('now', '-7 days')`),
    feedbackOpen: n(`SELECT COUNT(*) AS n FROM feedback WHERE status IN ('pending', 'accepted')`),
    replays: n(`SELECT COUNT(*) AS n FROM replays WHERE status = 'done'`),
    pvToday: n(`SELECT COUNT(*) AS n FROM page_views WHERE day = date('now', 'localtime')`),
    uvToday: n(`SELECT COUNT(DISTINCT visitor) AS n FROM page_views WHERE day = date('now', 'localtime')`),
  }

  // 最近动态：反馈 / 评论 / 编辑提交 / 注册，合并按时间取前 15
  const activity = db.prepare(`
    SELECT * FROM (
      SELECT 'feedback' AS type, f.id AS ref, f.title AS text, u.username, f.created_at AS at
        FROM feedback f LEFT JOIN users u ON u.id = f.user_id
      UNION ALL
      SELECT 'reply', r.feedback_id, substr(r.content, 1, 80), u.username, r.created_at
        FROM feedback_replies r LEFT JOIN users u ON u.id = r.user_id WHERE r.kind = 'comment'
      UNION ALL
      SELECT 'comment', c.page_slug, substr(c.content, 1, 80), u.username, c.created_at
        FROM comments c LEFT JOIN users u ON u.id = c.user_id
      UNION ALL
      SELECT 'review', r.id, r.title, u.username, r.created_at
        FROM wiki_edit_reviews r LEFT JOIN users u ON u.id = r.submitted_by
      UNION ALL
      SELECT 'register', id, '', username, created_at FROM users
    ) ORDER BY at DESC LIMIT 15
  `).all()

  return { todos, totals, activity }
})
