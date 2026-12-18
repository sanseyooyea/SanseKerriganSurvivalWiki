<template>
  <div>
    <header class="adm-page-head">
      <div>
        <div class="adm-kicker">// 03 · MODERATION</div>
        <h1 class="adm-h1">内容审核</h1>
        <p class="adm-sub">Wiki 评论、录像解析队列、上传器转发状态。</p>
      </div>
    </header>

    <div class="adm-chips mb-4">
      <button v-for="t in TABS" :key="t.key" class="adm-chip" :class="{ 'adm-chip-on': tab === t.key }" @click="setTab(t.key)">{{ t.label }}</button>
    </div>

    <!-- ===== 评论 ===== -->
    <template v-if="tab === 'comments'">
      <div class="adm-toolbar">
        <input v-model="cKw" type="search" placeholder="搜索评论内容" class="adm-input flex-1 min-w-[12rem]" @keydown.enter="cSearch" />
        <input v-model="cSlug" placeholder="页面 slug" class="adm-input adm-mono w-40" @keydown.enter="cSearch" />
        <span v-if="cUser" class="adm-tag adm-tag-blue flex items-center gap-1">用户 #{{ cUser }}
          <button aria-label="清除用户过滤" @click="cUser = ''; cSearch()">✕</button>
        </span>
        <button class="adm-btn" @click="cSearch">搜索</button>
        <button v-if="cSel.size" class="adm-btn adm-btn-danger" @click="delComments([...cSel])">删除所选 ({{ cSel.size }})</button>
      </div>
      <div class="adm-panel adm-scroll">
        <table class="adm-table">
          <thead><tr><th class="w-8"></th><th>评论</th><th>页面</th><th>用户</th><th>时间</th><th></th></tr></thead>
          <tbody>
            <tr v-if="cLoading"><td colspan="6" class="adm-empty"><span class="adm-blink">▮</span></td></tr>
            <tr v-else-if="!comments.length"><td colspan="6" class="adm-empty">没有评论</td></tr>
            <tr v-for="c in comments" v-else :key="c.id">
              <td><input type="checkbox" :checked="cSel.has(c.id)" :aria-label="`选择评论 ${c.id}`" @change="cSel.has(c.id) ? cSel.delete(c.id) : cSel.add(c.id)" /></td>
              <td class="max-w-[26rem]"><div class="text-sm whitespace-pre-wrap break-words line-clamp-3">{{ c.content }}</div></td>
              <td class="adm-mono"><NuxtLink :to="`/wiki/${c.page_slug}`" class="adm-link">{{ c.page_slug }}</NuxtLink></td>
              <td class="whitespace-nowrap">
                <button class="adm-link text-sm" @click="cUser = String(c.user_id); cSearch()">{{ c.username || '已注销' }}</button>
                <span v-if="c.user_banned" class="adm-tag adm-tag-red ml-1">封禁</span>
              </td>
              <td class="adm-mono adm-muted whitespace-nowrap">{{ fmtAgo(c.created_at) }}</td>
              <td class="text-right"><button class="adm-btn adm-btn-sm adm-btn-danger" @click="delComments([c.id])">删除</button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <AdminPager v-model:page="cPage" :size="30" :total="cTotal" />
    </template>

    <!-- ===== 录像解析 ===== -->
    <template v-else-if="tab === 'replays'">
      <div class="adm-toolbar">
        <div class="adm-chips">
          <button v-for="s in R_STATUS" :key="s.key" class="adm-chip" :class="{ 'adm-chip-on': rStatus === s.key }" @click="rStatus = s.key">
            {{ s.label }}<span v-if="rCounts[s.key]" class="adm-chip-n">{{ rCounts[s.key] }}</span>
          </button>
        </div>
        <span class="ml-auto adm-mono adm-muted">已用存储 {{ fmtBytes(rDisk) }}</span>
      </div>
      <div class="adm-panel adm-scroll">
        <table class="adm-table">
          <thead><tr><th>录像</th><th>状态</th><th>上传者</th><th class="adm-num">大小</th><th>时间</th><th></th></tr></thead>
          <tbody>
            <tr v-if="rLoading"><td colspan="6" class="adm-empty"><span class="adm-blink">▮</span></td></tr>
            <tr v-else-if="!replays.length"><td colspan="6" class="adm-empty">没有记录</td></tr>
            <tr v-for="r in replays" v-else :key="r.hash">
              <td class="max-w-[18rem]">
                <NuxtLink v-if="r.status === 'done'" :to="`/replays/${r.hash}`" class="adm-link text-sm truncate block">{{ r.file_name || r.hash }}</NuxtLink>
                <span v-else class="text-sm truncate block">{{ r.file_name || '(无文件名)' }}</span>
                <span class="adm-mono adm-muted">{{ r.hash.slice(0, 12) }}</span>
              </td>
              <td>
                <span class="adm-tag" :class="R_TAG[r.status]">{{ R_LABEL[r.status] }}</span>
                <div v-if="r.error" class="text-xs text-kerrigan-600 dark:text-kerrigan-500 mt-0.5 max-w-[16rem]">{{ r.error }}</div>
                <div v-if="r.attempts > 1" class="adm-mono adm-muted">尝试 {{ r.attempts }} 次</div>
              </td>
              <td class="text-sm">{{ r.uploader || '—' }}</td>
              <td class="adm-num adm-mono adm-muted">{{ fmtBytes(r.size + r.json_size) }}</td>
              <td class="adm-mono adm-muted whitespace-nowrap">{{ fmtAgo(r.created_at) }}</td>
              <td class="text-right">
                <button v-if="r.status !== 'processing'" class="adm-btn adm-btn-sm adm-btn-danger" @click="delReplay(r)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="text-[11px] adm-muted mt-2">解析失败的录像服务器不保留原文件，无法重试，需要上传者重新上传。</p>
      <AdminPager v-model:page="rPage" :size="30" :total="rTotal" />
    </template>

    <!-- ===== 上传器 ===== -->
    <template v-else>
      <div class="adm-toolbar">
        <div class="adm-chips">
          <button v-for="s in U_STATUS" :key="s.key" class="adm-chip" :class="{ 'adm-chip-on': uStatus === s.key }" @click="uStatus = s.key">
            {{ s.label }}<span v-if="uCounts[s.key]" class="adm-chip-n">{{ uCounts[s.key] }}</span>
          </button>
        </div>
        <span class="ml-auto adm-mono adm-muted">近 24 小时 {{ uLast24h }} 局</span>
      </div>
      <div class="adm-panel adm-scroll">
        <table class="adm-table">
          <thead><tr><th>录像</th><th>转发状态</th><th>用户</th><th>来源</th><th>提交</th><th></th></tr></thead>
          <tbody>
            <tr v-if="uLoading"><td colspan="6" class="adm-empty"><span class="adm-blink">▮</span></td></tr>
            <tr v-else-if="!subs.length"><td colspan="6" class="adm-empty">没有记录</td></tr>
            <tr v-for="s in subs" v-else :key="s.hash">
              <td class="max-w-[18rem]">
                <span class="text-sm truncate block">{{ s.file_name || '(无文件名)' }}</span>
                <span class="adm-mono adm-muted">{{ s.hash.slice(0, 12) }}<template v-if="s.played_at"> · 对局 {{ fmtTime(s.played_at) }}</template></span>
              </td>
              <td>
                <span class="adm-tag" :class="U_TAG[s.lucy_status]">{{ U_LABEL[s.lucy_status] }}</span>
                <div v-if="s.lucy_error" class="text-xs text-kerrigan-600 dark:text-kerrigan-500 mt-0.5 max-w-[16rem]">{{ s.lucy_error }}</div>
                <div v-if="s.lucy_attempts > 1" class="adm-mono adm-muted">尝试 {{ s.lucy_attempts }} 次</div>
              </td>
              <td class="text-sm">{{ s.username || '—' }}</td>
              <td class="adm-mono adm-muted">{{ s.source === 'direct' ? '直连' : 'wiki' }}</td>
              <td class="adm-mono adm-muted whitespace-nowrap">{{ fmtAgo(s.created_at) }}</td>
              <td class="text-right">
                <button v-if="s.lucy_status === 'failed'" class="adm-btn adm-btn-sm" @click="retryUpload(s)">重试</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <AdminPager v-model:page="uPage" :size="30" :total="uTotal" />
    </template>
  </div>
</template>

<script setup lang="ts">
const api = useApi()
const toast = useToast()
const { confirmAction } = useConfirm()
const { refresh: refreshOverview } = useAdminOverview()
const route = useRoute()
const router = useRouter()

const TABS = [
  { key: 'comments', label: '评论' },
  { key: 'replays', label: '录像解析' },
  { key: 'uploader', label: '上传器转发' },
]
const tab = ref(TABS.some(t => t.key === route.query.tab) ? String(route.query.tab) : 'comments')
function setTab(k: string) { tab.value = k; router.replace({ query: { tab: k } }) }

// ---- 评论 ----
const comments = ref<any[]>([])
const cTotal = ref(0)
const cPage = ref(1)
const cKw = ref('')
const cSlug = ref('')
const cUser = ref(String(route.query.user || ''))
const cLoading = ref(false)
const cSel = reactive(new Set<number>())
async function loadComments() {
  cLoading.value = true
  const res = await api<any>('/api/admin/comments', { query: { q: cKw.value || undefined, slug: cSlug.value || undefined, user: cUser.value || undefined, page: cPage.value } })
  cLoading.value = false
  if (!res) return
  comments.value = res.comments
  cTotal.value = res.total
  cSel.clear()
}
function cSearch() { cPage.value = 1; loadComments() }
watch(cPage, loadComments)
async function delComments(ids: number[]) {
  const ok = await confirmAction({
    title: `删除 ${ids.length} 条评论？`,
    body: '删除后不可恢复（原文会保存在操作日志里）。', confirmText: '删除', danger: true,
  })
  if (!ok) return
  const res = await api<any>('/api/admin/comments/delete', { method: 'POST', body: { ids } })
  if (res) { toast.ok(`已删除 ${res.deleted} 条`); loadComments() }
}

// ---- 录像 ----
const R_STATUS = [{ key: '', label: '全部' }, { key: 'failed', label: '失败' }, { key: 'queued', label: '排队' }, { key: 'processing', label: '解析中' }, { key: 'done', label: '完成' }]
const R_TAG: Record<string, string> = { queued: 'adm-tag-gray', processing: 'adm-tag-blue', done: 'adm-tag-green', failed: 'adm-tag-red' }
const R_LABEL: Record<string, string> = { queued: '排队', processing: '解析中', done: '完成', failed: '失败' }
const replays = ref<any[]>([])
const rTotal = ref(0)
const rPage = ref(1)
const rStatus = ref(tab.value === 'replays' ? String(route.query.status || '') : '')
const rCounts = ref<Record<string, number>>({})
const rDisk = ref(0)
const rLoading = ref(false)
async function loadReplays() {
  rLoading.value = true
  const res = await api<any>('/api/admin/replays', { query: { status: rStatus.value || undefined, page: rPage.value } })
  rLoading.value = false
  if (!res) return
  replays.value = res.replays; rTotal.value = res.total; rDisk.value = res.disk
  rCounts.value = { ...res.counts, '': Object.values(res.counts as Record<string, number>).reduce((a, b) => a + b, 0) }
}
watch(rStatus, () => { rPage.value = 1; loadReplays() })
watch(rPage, loadReplays)
async function delReplay(r: any) {
  const ok = await confirmAction({ title: '删除这局录像？', body: r.file_name || r.hash, confirmText: '删除', danger: true })
  if (!ok) return
  const res = await api(`/api/replays/${r.hash}`, { method: 'DELETE' })
  if (res) { toast.ok('已删除'); loadReplays(); refreshOverview() }
}

// ---- 上传器 ----
const U_STATUS = [{ key: '', label: '全部' }, { key: 'failed', label: '失败' }, { key: 'rejected', label: '拒收' }, { key: 'pending', label: '待发' }, { key: 'sending', label: '发送中' }, { key: 'sent', label: '已送达' }]
const U_TAG: Record<string, string> = { pending: 'adm-tag-gray', sending: 'adm-tag-blue', sent: 'adm-tag-green', rejected: 'adm-tag-amber', failed: 'adm-tag-red' }
const U_LABEL: Record<string, string> = { pending: '待发', sending: '发送中', sent: '已送达', rejected: '拒收', failed: '失败' }
const subs = ref<any[]>([])
const uTotal = ref(0)
const uPage = ref(1)
const uStatus = ref(tab.value === 'uploader' ? String(route.query.status || '') : '')
const uCounts = ref<Record<string, number>>({})
const uLast24h = ref(0)
const uLoading = ref(false)
async function loadUploader() {
  uLoading.value = true
  const res = await api<any>('/api/admin/uploader', { query: { status: uStatus.value || undefined, page: uPage.value } })
  uLoading.value = false
  if (!res) return
  subs.value = res.submissions; uTotal.value = res.total; uLast24h.value = res.last24h
  uCounts.value = { ...res.counts, '': Object.values(res.counts as Record<string, number>).reduce((a, b) => a + b, 0) }
}
watch(uStatus, () => { uPage.value = 1; loadUploader() })
watch(uPage, loadUploader)
async function retryUpload(s: any) {
  const res = await api('/api/admin/uploader/retry', { method: 'POST', body: { hash: s.hash } })
  if (res) { toast.ok('已重新排队'); loadUploader(); refreshOverview() }
}

const loaded = new Set<string>()
function ensure(t: string) {
  if (loaded.has(t)) return
  loaded.add(t)
  if (t === 'comments') loadComments()
  else if (t === 'replays') loadReplays()
  else loadUploader()
}
watch(tab, ensure)
onMounted(() => ensure(tab.value))
</script>
