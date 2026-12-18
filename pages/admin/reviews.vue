<template>
  <div>
    <header class="adm-page-head">
      <div>
        <div class="adm-kicker">// 02 · REVIEWS</div>
        <h1 class="adm-h1">待审编辑</h1>
        <p class="adm-sub">非管理员对社区 Wiki 的修改与新建，通过后才会发布。</p>
      </div>
      <div class="adm-chips">
        <button v-for="f in FILTERS" :key="f.v" class="adm-chip" :class="{ 'adm-chip-on': filter === f.v }" @click="filter = f.v">
          {{ f.l }}<span v-if="f.v === 'pending' && pending" class="adm-chip-n">{{ pending }}</span>
        </button>
      </div>
    </header>

    <div v-if="loading" class="adm-empty"><span class="adm-blink">▮</span> 加载中...</div>
    <div v-else-if="!reviews.length" class="adm-panel adm-empty">{{ filter === 'pending' ? '没有待审编辑 ✓' : '暂无记录' }}</div>

    <div v-else class="flex flex-col gap-2">
      <div v-for="r in reviews" :key="r.id" class="adm-panel">
        <button class="w-full flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-gray-50 dark:hover:bg-gray-800/60"
          :aria-expanded="r._open" @click="toggle(r)">
          <span class="adm-tag" :class="TAG[r.status]">{{ LABEL[r.status] }}</span>
          <span v-if="r.is_new" class="adm-tag adm-tag-amber">新建</span>
          <span class="text-sm font-medium text-gray-900 dark:text-gray-100">{{ r.title }}</span>
          <span class="adm-mono text-survivor-600 dark:text-survivor-400">/{{ r.slug }}</span>
          <span class="ml-auto adm-mono adm-muted">{{ r.submitter }} · {{ fmtAgo(r.created_at) }}</span>
          <span class="adm-muted text-xs">{{ r._open ? '▴' : '▾' }}</span>
        </button>

        <div v-if="r._open" class="border-t border-surface-200 dark:border-gray-700 px-4 py-4 bg-gray-50/70 dark:bg-gray-900/30">
          <div v-if="!r._detail" class="adm-empty !py-6"><span class="adm-blink">▮</span></div>
          <template v-else>
            <div v-if="r._detail.stale" class="mb-3 text-xs px-3 py-2 bg-amber-50 dark:bg-amber-900/25 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
              ⚠ 该提案提交后，线上页面已被他人更新。通过将覆盖当前最新内容（覆盖前会自动存入修订历史）。
            </div>

            <div class="flex gap-1.5 mb-3">
              <button class="adm-chip" :class="{ 'adm-chip-on': r._view === 'diff' }" @click="r._view = 'diff'">逐行对比</button>
              <button class="adm-chip" :class="{ 'adm-chip-on': r._view === 'preview' }" @click="r._view = 'preview'">渲染预览</button>
            </div>

            <!-- 逐行 diff -->
            <div v-if="r._view === 'diff'" class="rv-diff adm-panel">
              <div class="adm-panel-head">
                <span>+{{ r._diff.added }} / −{{ r._diff.removed }}</span>
                <span v-if="r._detail.current?.title !== r._detail.review?.title && r._detail.current" class="normal-case tracking-normal">
                  标题：{{ r._detail.current.title }} → {{ r._detail.review.title }}
                </span>
              </div>
              <div class="rv-diff-body">
                <div v-for="(l, i) in r._diff.lines" :key="i" class="rv-line" :class="'rv-' + l.t">
                  <span class="rv-sign">{{ l.t === 'add' ? '+' : l.t === 'del' ? '−' : l.t === 'skip' ? '⋯' : ' ' }}</span>
                  <span class="rv-txt">{{ l.s }}</span>
                </div>
              </div>
            </div>

            <!-- 渲染预览 -->
            <div v-else class="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <div class="adm-kicker !text-gray-400 mb-1.5">当前线上</div>
                <div v-if="r._detail.current" class="rv-pane adm-panel"><div class="wk-preview" v-html="renderMarkdown(r._detail.current.content || '')" /></div>
                <div v-else class="adm-panel adm-empty !py-8">页面尚不存在（新建）</div>
              </div>
              <div>
                <div class="adm-kicker mb-1.5">提议内容</div>
                <div class="rv-pane adm-panel"><div class="wk-preview" v-html="renderMarkdown(r._detail.review?.content || '')" /></div>
              </div>
            </div>

            <div v-if="r.status === 'pending'" class="mt-4 flex flex-col gap-2 max-w-2xl">
              <textarea v-model="r._note" rows="2" class="adm-textarea" placeholder="审核备注（可选，驳回时建议写原因，投稿人可见）" />
              <div class="flex gap-2">
                <button class="adm-btn adm-btn-primary" :disabled="r._busy" @click="decide(r, 'approved')">通过并发布</button>
                <button class="adm-btn adm-btn-danger" :disabled="r._busy" @click="decide(r, 'rejected')">驳回</button>
                <NuxtLink :to="`/wiki/${r.slug}`" target="_blank" class="adm-btn ml-auto">查看线上 ↗</NuxtLink>
              </div>
            </div>
            <div v-else class="mt-4 text-xs text-gray-500 dark:text-gray-400">
              由 {{ r._detail.review?.reviewer || r.reviewer || '管理员' }} 处理
              <span v-if="r.admin_note"> · 备注：{{ r.admin_note }}</span>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const api = useApi()
const toast = useToast()
const { refresh: refreshOverview } = useAdminOverview()

const FILTERS = [{ v: 'pending', l: '待审' }, { v: 'approved', l: '已通过' }, { v: 'rejected', l: '已驳回' }, { v: '', l: '全部' }]
const TAG: Record<string, string> = { pending: 'adm-tag-gray', approved: 'adm-tag-green', rejected: 'adm-tag-strike' }
const LABEL: Record<string, string> = { pending: '待审', approved: '已通过', rejected: '已驳回' }

const filter = ref('pending')
const reviews = ref<any[]>([])
const pending = ref(0)
const loading = ref(false)

async function load() {
  loading.value = true
  const res = await api<any>('/api/wiki/reviews', { query: filter.value ? { status: filter.value } : {} })
  loading.value = false
  if (!res) return
  pending.value = res.pending ?? 0
  reviews.value = (res.reviews || []).map((r: any) => ({ ...r, _open: false, _detail: null, _diff: null, _view: 'diff', _note: r.admin_note || '', _busy: false }))
}
watch(filter, load)
onMounted(load)

async function toggle(r: any) {
  r._open = !r._open
  if (r._open && !r._detail) {
    const d = await api<any>(`/api/wiki/reviews/${r.id}`)
    if (!d) { r._open = false; return }
    r._detail = d
    r._diff = lineDiff(d.current?.content || '', d.review?.content || '')
    if (!d.current) r._view = 'preview'
  }
}

async function decide(r: any, status: 'approved' | 'rejected') {
  r._busy = true
  const res = await api<any>(`/api/wiki/reviews/${r.id}`, { method: 'PATCH', body: { status, admin_note: r._note } })
  r._busy = false
  if (!res) return
  toast.ok(status === 'approved' ? `已发布 /wiki/${res.slug || r.slug}` : '已驳回')
  r.status = status
  r.admin_note = r._note
  pending.value = Math.max(0, pending.value - 1)
  refreshOverview()
}

/**
 * 轻量逐行 diff（LCS）。社区页面一般几百行以内；超过 1500×1500 时退化为「整体替换」避免卡顿。
 * 未变化的长段落折叠成 ⋯，只保留改动上下各 2 行。
 */
function lineDiff(a: string, b: string) {
  const A = a.split('\n'), B = b.split('\n')
  type L = { t: 'same' | 'add' | 'del' | 'skip'; s: string }
  let out: L[] = []
  if (A.length * B.length > 1500 * 1500) {
    out = [...A.map(s => ({ t: 'del' as const, s })), ...B.map(s => ({ t: 'add' as const, s }))]
  } else {
    const n = A.length, m = B.length
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    let i = 0, j = 0
    while (i < n && j < m) {
      if (A[i] === B[j]) { out.push({ t: 'same', s: A[i] }); i++; j++ }
      else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: 'del', s: A[i++] })
      else out.push({ t: 'add', s: B[j++] })
    }
    while (i < n) out.push({ t: 'del', s: A[i++] })
    while (j < m) out.push({ t: 'add', s: B[j++] })
  }
  const added = out.filter(l => l.t === 'add').length
  const removed = out.filter(l => l.t === 'del').length
  // 折叠
  const keep = out.map(() => false)
  out.forEach((l, k) => { if (l.t !== 'same') for (let d = -2; d <= 2; d++) if (out[k + d]) keep[k + d] = true })
  const lines: L[] = []
  let skipped = 0
  out.forEach((l, k) => {
    if (keep[k] || out.length <= 40) {
      if (skipped) { lines.push({ t: 'skip', s: `${skipped} 行未改动` }); skipped = 0 }
      lines.push(l)
    } else skipped++
  })
  if (skipped) lines.push({ t: 'skip', s: `${skipped} 行未改动` })
  if (!added && !removed) lines.splice(0, lines.length, { t: 'skip', s: '正文没有变化' })
  return { lines, added, removed }
}
</script>

<style scoped>
.rv-pane { padding: 0.75rem 1rem; max-height: 30rem; overflow: auto; min-height: 8rem; }
.rv-diff-body { max-height: 32rem; overflow: auto; font-family: 'JetBrains Mono', monospace; font-size: 0.74rem; line-height: 1.55; }
.rv-line { display: flex; gap: 0.5rem; padding: 0 0.75rem; white-space: pre-wrap; word-break: break-all; }
.rv-sign { width: 0.8rem; flex-shrink: 0; color: #9ca3af; user-select: none; }
.rv-txt { flex: 1; color: #374151; }
.dark .rv-txt { color: #d1d5db; }
.rv-add { background: rgba(22,163,74,0.09); }
.rv-add .rv-sign, .rv-add .rv-txt { color: #15803d; }
.dark .rv-add { background: rgba(74,222,128,0.1); }
.dark .rv-add .rv-sign, .dark .rv-add .rv-txt { color: #86efac; }
.rv-del { background: rgba(220,38,38,0.07); }
.rv-del .rv-sign, .rv-del .rv-txt { color: #b91c1c; text-decoration: line-through; text-decoration-color: rgba(185,28,28,0.35); }
.dark .rv-del { background: rgba(248,113,113,0.09); }
.dark .rv-del .rv-sign, .dark .rv-del .rv-txt { color: #fca5a5; }
.rv-skip { justify-content: center; padding: 0.2rem; color: #9ca3af; background: #f9fafb; font-size: 0.68rem; }
.dark .rv-skip { background: #111827; }
.rv-skip .rv-sign { display: none; }
.rv-skip .rv-txt { flex: none; color: #9ca3af; }
</style>
