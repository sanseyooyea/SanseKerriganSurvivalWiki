import { getDb } from '~/server/utils/db'
import { requireRole } from '~/server/utils/auth'

// 流量统计，仅管理员可见。
// PV = 浏览记录数；UV = 按日去重的访客数（visitor 含 day 盐，跨天不可累加去重，
// 故区间「UV」是各日 UV 之和，即「人次/日」，不是绝对独立人数）。
// 返回本期与上一等长周期的对比，便于看涨跌。
export default defineEventHandler((event) => {
  requireRole(event, ['admin'])
  const db = getDb()

  const days = Math.min(Math.max(Number(getQuery(event).days) || 30, 1), 365)
  const cur = `-${days - 1} days`
  const prevStart = `-${days * 2 - 1} days`

  // 每日趋势（补齐无数据的日期，前端画图不断档）
  const raw = db.prepare(`
    SELECT day, COUNT(*) AS pv, COUNT(DISTINCT visitor) AS uv
    FROM page_views WHERE day >= date('now', 'localtime', ?)
    GROUP BY day ORDER BY day
  `).all(cur) as { day: string; pv: number; uv: number }[]
  const byDay = new Map(raw.map(r => [r.day, r]))
  const trend: { day: string; pv: number; uv: number }[] = []
  const today = (db.prepare(`SELECT date('now', 'localtime') AS d`).get() as any).d as string
  for (let i = days - 1; i >= 0; i--) {
    const d = (db.prepare(`SELECT date(?, ?) AS d`).get(today, `-${i} days`) as any).d as string
    trend.push(byDay.get(d) || { day: d, pv: 0, uv: 0 })
  }

  const sumRange = (from: string, to: string | null) => db.prepare(`
    SELECT COUNT(*) AS pv, COUNT(DISTINCT day || visitor) AS uv
    FROM page_views WHERE day >= date('now', 'localtime', ?) ${to ? `AND day < date('now', 'localtime', ?)` : ''}
  `).get(...(to ? [from, to] : [from])) as { pv: number; uv: number }

  const current = sumRange(cur, null)
  const previous = sumRange(prevStart, cur)

  const todayRow = db.prepare(`
    SELECT COUNT(*) AS pv, COUNT(DISTINCT visitor) AS uv FROM page_views WHERE day = date('now', 'localtime')
  `).get() as { pv: number; uv: number }
  const yesterdayRow = db.prepare(`
    SELECT COUNT(*) AS pv, COUNT(DISTINCT visitor) AS uv FROM page_views WHERE day = date('now', 'localtime', '-1 day')
  `).get() as { pv: number; uv: number }
  const totalPv = (db.prepare('SELECT COUNT(*) AS pv FROM page_views').get() as { pv: number }).pv

  // 热门页面（区间 Top 30），附上一周期 PV 用于算涨跌
  const topPages = db.prepare(`
    SELECT path, COUNT(*) AS pv, COUNT(DISTINCT day || visitor) AS uv,
      (SELECT COUNT(*) FROM page_views p2 WHERE p2.path = p.path
         AND p2.day >= date('now', 'localtime', ?) AND p2.day < date('now', 'localtime', ?)) AS prev_pv
    FROM page_views p WHERE day >= date('now', 'localtime', ?)
    GROUP BY path ORDER BY pv DESC LIMIT 30
  `).all(prevStart, cur, cur) as { path: string; pv: number; uv: number; prev_pv: number }[]

  // 页面分组：按一级路径聚合（/units/123 → /units）
  const sections = db.prepare(`
    SELECT CASE WHEN instr(substr(path, 2), '/') > 0
                THEN substr(path, 1, instr(substr(path, 2), '/'))
                ELSE path END AS section,
           COUNT(*) AS pv
    FROM page_views WHERE day >= date('now', 'localtime', ?)
    GROUP BY section ORDER BY pv DESC LIMIT 12
  `).all(cur) as { section: string; pv: number }[]

  // 外部来源（同站跳转与直接访问记为空串）
  const referrers = db.prepare(`
    SELECT CASE WHEN ref = '' THEN '' ELSE ref END AS ref, COUNT(*) AS pv
    FROM page_views WHERE day >= date('now', 'localtime', ?)
    GROUP BY ref ORDER BY pv DESC LIMIT 15
  `).all(cur) as { ref: string; pv: number }[]

  // 小时分布（created_at 是 UTC，转本地时区）
  const hoursRaw = db.prepare(`
    SELECT CAST(strftime('%H', created_at, 'localtime') AS INTEGER) AS h, COUNT(*) AS pv
    FROM page_views WHERE day >= date('now', 'localtime', ?)
    GROUP BY h
  `).all(cur) as { h: number; pv: number }[]
  const hours = Array.from({ length: 24 }, (_, h) => hoursRaw.find(r => r.h === h)?.pv || 0)

  return {
    days,
    today: todayRow,
    yesterday: yesterdayRow,
    totalPv,
    rangePv: current.pv,
    rangeUv: current.uv,
    prevPv: previous.pv,
    prevUv: previous.uv,
    trend,
    topPages,
    sections,
    referrers,
    hours,
  }
})
