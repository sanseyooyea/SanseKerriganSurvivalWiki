export interface AdminOverview {
  todos: { reviews: number; feedback: number; replaysFailed: number; replaysQueued: number; uploaderStuck: number; uploaderPending: number }
  totals: Record<string, number>
  activity: { type: string; ref: string | number; text: string; username: string | null; at: string }[]
}

/** 后台总览（侧边徽章与首页共用一份） */
export function useAdminOverview() {
  const overview = useState<AdminOverview | null>('admin-overview', () => null)
  const { authHeaders } = useAuth()
  async function refresh() {
    try {
      overview.value = await $fetch<AdminOverview>('/api/admin/overview', { headers: authHeaders.value })
    } catch {}
  }
  return { overview, refresh }
}

interface ConfirmReq {
  title: string
  body?: string
  confirmText?: string
  danger?: boolean
  /** 要求输入的文本（如用户名），输入一致才允许确认 */
  typeToConfirm?: string
  resolve: (ok: boolean) => void
}

/** 二次确认弹窗：await confirmAction({...}) → true/false */
export function useConfirm() {
  const req = useState<ConfirmReq | null>('admin-confirm', () => null)
  function confirmAction(o: Omit<ConfirmReq, 'resolve'>): Promise<boolean> {
    return new Promise((resolve) => {
      req.value?.resolve(false)
      req.value = { ...o, resolve }
    })
  }
  function close(ok: boolean) {
    req.value?.resolve(ok)
    req.value = null
  }
  return { req, confirmAction, close }
}

/** 服务器 datetime('now') 文本（UTC，无时区）→ 本地显示 */
export function fmtTime(s: string | null | undefined, withTime = true) {
  if (!s) return '—'
  const d = new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z')
  if (isNaN(d.getTime())) return s
  return withTime
    ? d.toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' })
    : d.toLocaleDateString('zh-CN')
}

/** 相对时间：刚刚 / 5 分钟前 / 3 小时前 / 2 天前，超过 30 天显示日期 */
export function fmtAgo(s: string | null | undefined) {
  if (!s) return '—'
  const d = new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z')
  const sec = (Date.now() - d.getTime()) / 1000
  if (isNaN(sec)) return s
  if (sec < 60) return '刚刚'
  if (sec < 3600) return `${Math.floor(sec / 60)} 分钟前`
  if (sec < 86400) return `${Math.floor(sec / 3600)} 小时前`
  if (sec < 86400 * 30) return `${Math.floor(sec / 86400)} 天前`
  return d.toLocaleDateString('zh-CN')
}

export function fmtBytes(n: number) {
  if (!n) return '0'
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${(n / 1024 ** 3).toFixed(2)} GB`
}

export const FB_CATEGORIES = [
  { key: 'feature', label: '功能建议' },
  { key: 'bug', label: 'Bug报错' },
  { key: 'data', label: '数据纠错' },
  { key: 'other', label: '其他' },
] as const

export const FB_STATUSES = [
  { key: 'pending', label: '待处理', tag: 'gray' },
  { key: 'accepted', label: '已采纳', tag: 'blue' },
  { key: 'done', label: '已完成', tag: 'green' },
  { key: 'rejected', label: '不采纳', tag: 'strike' },
  { key: 'duplicate', label: '重复', tag: 'strike' },
] as const

export const fbCatLabel = (k: string) => FB_CATEGORIES.find(c => c.key === k)?.label || k
export const fbStatusLabel = (k: string) => FB_STATUSES.find(s => s.key === k)?.label || k
export const fbStatusTag = (k: string) => FB_STATUSES.find(s => s.key === k)?.tag || 'gray'
