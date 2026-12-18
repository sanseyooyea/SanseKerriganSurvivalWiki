<template>
  <div>
    <header class="adm-page-head">
      <div>
        <div class="adm-kicker">// 01 · FEEDBACK QUEUE</div>
        <h1 class="adm-h1">反馈处理</h1>
        <p class="adm-sub">勾选后可批量改状态并附统一回复，或合并重复项（票数会并入目标）。</p>
      </div>
      <NuxtLink to="/feedback" class="adm-btn">前台信号中继 ↗</NuxtLink>
    </header>

    <!-- 筛选 -->
    <div class="adm-toolbar">
      <div class="adm-chips">
        <button v-for="s in STATUS_FILTERS" :key="s.key" class="adm-chip" :class="{ 'adm-chip-on': status === s.key }" @click="status = s.key">
          {{ s.label }}<span v-if="counts[s.key]" class="adm-chip-n">{{ counts[s.key] }}</span>
        </button>
      </div>
    </div>
    <div class="adm-toolbar">
      <select v-model="category" class="adm-select">
        <option value="">全部分类</option>
        <option v-for="c in FB_CATEGORIES" :key="c.key" :value="c.key">{{ c.label }}</option>
      </select>
      <select v-model="sort" class="adm-select">
        <option value="new">最新提交</option>
        <option value="hot">票数优先</option>
        <option value="active">最近活动</option>
      </select>
      <input v-model="kw" type="search" placeholder="搜索标题 / 内容 / #编号" class="adm-input flex-1 min-w-[12rem]" @keydown.enter="search" />
      <button class="adm-btn" @click="search">搜索</button>
    </div>

    <!-- 批量操作条 -->
    <div v-if="selected.size" class="fq-batch adm-panel">
      <div class="flex flex-wrap items-center gap-2">
        <span class="adm-mono text-survivor-600 dark:text-survivor-400">已选 {{ selected.size }} 条</span>
        <button class="adm-btn adm-btn-sm" @click="selected.clear()">清除</button>
        <span class="flex-1"></span>
        <select v-model="batchStatus" class="adm-select !py-1 !text-xs">
          <option v-for="s in FB_STATUSES.filter(x => x.key !== 'duplicate')" :key="s.key" :value="s.key">改为「{{ s.label }}」</option>
        </select>
        <button class="adm-btn adm-btn-sm adm-btn-primary" :disabled="busy" @click="batchSetStatus">应用</button>
        <button class="adm-btn adm-btn-sm" :disabled="busy || selected.size < 2" title="至少选 2 条" @click="startMerge">合并为重复…</button>
      </div>
      <div class="mt-2 flex flex-wrap gap-2 items-start">
        <textarea v-model="batchReply" rows="2" class="adm-textarea flex-1 min-w-[14rem]" placeholder="附加回复（可选，会发到每一条的讨论串）" />
        <div class="flex flex-col gap-1">
          <span class="adm-kicker !text-gray-400">快捷回复</span>
          <div class="flex flex-wrap gap-1 max-w-[20rem]">
            <button v-for="t in TEMPLATES" :key="t.label" class="adm-chip !text-[0.66rem] !py-0.5" @click="applyTemplate(t)">{{ t.label }}</button>
          </div>
        </div>
      </div>
      <!-- 合并选择目标 -->
      <div v-if="merging" class="mt-3 pt-3 border-t border-dashed border-surface-200 dark:border-gray-700">
        <div class="text-xs text-gray-600 dark:text-gray-300 mb-2">选择保留哪一条（其余标记为重复并指向它）：</div>
        <div class="flex flex-col gap-1">
          <label v-for="f in selectedItems" :key="f.id" class="flex items-center gap-2 text-sm cursor-pointer">
            <input v-model="mergeTarget" type="radio" :value="f.id" />
            <span class="adm-mono adm-muted">#{{ f.id }}</span>
            <span class="truncate">{{ f.title }}</span>
            <span class="adm-mono adm-muted">▲{{ f.votes }}</span>
          </label>
        </div>
        <div class="flex gap-2 mt-2">
          <button class="adm-btn adm-btn-sm adm-btn-primary" :disabled="!mergeTarget || busy" @click="doMerge">确认合并</button>
          <button class="adm-btn adm-btn-sm" @click="merging = false">取消</button>
        </div>
      </div>
    </div>

    <!-- 列表 -->
    <div class="adm-panel adm-scroll">
      <table class="adm-table">
        <thead>
          <tr>
            <th class="w-8"><input type="checkbox" :checked="allChecked" :indeterminate.prop="someChecked" aria-label="全选" @change="toggleAll" /></th>
            <th>反馈</th>
            <th class="adm-num">票</th>
            <th class="adm-num">回复</th>
            <th>状态</th>
            <th>提交</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading"><td colspan="6" class="adm-empty"><span class="adm-blink">▮</span> 加载中...</td></tr>
          <tr v-else-if="!list.length"><td colspan="6" class="adm-empty">{{ status === 'pending' ? '没有待处理的反馈 ✓' : '没有匹配的反馈' }}</td></tr>
          <tr v-for="f in list" v-else :key="f.id" :class="{ 'fq-sel': selected.has(f.id) }">
            <td><input type="checkbox" :checked="selected.has(f.id)" :aria-label="`选择 #${f.id}`" @change="toggleOne(f.id)" /></td>
            <td class="max-w-[28rem]">
              <div class="flex items-center gap-2 min-w-0">
                <span class="fq-cat" :class="'fq-cat-' + f.category">{{ fbCatLabel(f.category) }}</span>
                <NuxtLink :to="`/feedback/${f.id}`" class="font-medium text-gray-900 dark:text-gray-100 hover:text-survivor-600 dark:hover:text-survivor-400 truncate">
                  {{ f.title }}
                </NuxtLink>
              </div>
              <div class="adm-mono adm-muted mt-0.5 truncate">
                #{{ f.id }}
                <template v-if="f.content"> · {{ f.content.slice(0, 80) }}</template>
              </div>
            </td>
            <td class="adm-num adm-mono">{{ f.votes }}</td>
            <td class="adm-num adm-mono">{{ f.replies || '' }}</td>
            <td>
              <select :value="f.status" class="adm-select !py-1 !text-xs" :disabled="f.status === 'duplicate'"
                @change="quickStatus(f, ($event.target as HTMLSelectElement).value)">
                <option v-for="s in FB_STATUSES" :key="s.key" :value="s.key" :disabled="s.key === 'duplicate'">{{ s.label }}</option>
              </select>
            </td>
            <td class="adm-mono adm-muted whitespace-nowrap">
              {{ f.username || '已注销' }}<br />{{ fmtAgo(f.created_at) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <AdminPager v-model:page="page" :size="size" :total="total" />
  </div>
</template>

<script setup lang="ts">
const api = useApi()
const toast = useToast()
const { confirmAction } = useConfirm()
const { refresh: refreshOverview } = useAdminOverview()
const route = useRoute()
const router = useRouter()

const STATUS_FILTERS = [
  { key: 'pending', label: '待处理' },
  { key: 'accepted', label: '已采纳' },
  { key: 'done', label: '已完成' },
  { key: 'rejected', label: '不采纳' },
  { key: 'duplicate', label: '重复' },
  { key: 'all', label: '全部' },
]
const TEMPLATES = [
  { label: '已记录', status: 'accepted', text: '感谢反馈，已记录，会在后续更新中处理。' },
  { label: '已修复', status: 'done', text: '已修复，刷新页面即可看到。感谢反馈！' },
  { label: '数据已更正', status: 'done', text: '数据已更正，感谢指出。' },
  { label: '需要更多信息', status: 'pending', text: '能否补充一下复现步骤 / 截图 / 录像？信息不够暂时无法定位。' },
  { label: '游戏本身机制', status: 'rejected', text: '这是游戏本身的机制，不属于 Wiki 的问题，建议到游戏内或作者处反馈。' },
  { label: '暂不考虑', status: 'rejected', text: '感谢建议，评估后暂不考虑实现。' },
]

const status = ref(String(route.query.status || 'pending'))
const category = ref(String(route.query.category || ''))
const sort = ref(String(route.query.sort || 'new'))
const kw = ref(String(route.query.q || ''))
const page = ref(Number(route.query.page) || 1)
const size = 30

const list = ref<any[]>([])
const total = ref(0)
const counts = ref<Record<string, number>>({})
const loading = ref(false)
const busy = ref(false)

const selected = reactive(new Set<number>())
const batchStatus = ref('accepted')
const batchReply = ref('')
const merging = ref(false)
const mergeTarget = ref<number | null>(null)

async function load() {
  loading.value = true
  const res = await api<any>('/api/feedback', {
    query: { status: status.value, category: category.value || undefined, sort: sort.value, q: kw.value || undefined, page: page.value, size },
  })
  loading.value = false
  if (!res) return
  list.value = res.feedback
  total.value = res.total
  counts.value = { ...res.counts, all: Object.values(res.counts as Record<string, number>).reduce((a, b) => a + b, 0) }
}
function syncQuery() {
  router.replace({ query: {
    status: status.value !== 'pending' ? status.value : undefined, category: category.value || undefined,
    sort: sort.value !== 'new' ? sort.value : undefined, q: kw.value || undefined, page: page.value > 1 ? page.value : undefined,
  } })
}
function search() { page.value = 1; selected.clear(); syncQuery(); load() }
watch([status, category, sort], search)
watch(page, () => { syncQuery(); load() })
onMounted(load)

const allChecked = computed(() => list.value.length > 0 && list.value.every(f => selected.has(f.id)))
const someChecked = computed(() => selected.size > 0 && !allChecked.value)
const selectedItems = computed(() => list.value.filter(f => selected.has(f.id)))
function toggleAll() {
  if (allChecked.value) list.value.forEach(f => selected.delete(f.id))
  else list.value.forEach(f => selected.add(f.id))
}
function toggleOne(id: number) { selected.has(id) ? selected.delete(id) : selected.add(id) }

function applyTemplate(t: { status: string; text: string }) {
  batchStatus.value = t.status
  batchReply.value = t.text
}

async function quickStatus(f: any, s: string) {
  const prev = f.status
  f.status = s
  const res = await api('/api/feedback/' + f.id, { method: 'PATCH', body: { status: s } })
  if (!res) { f.status = prev; return }
  toast.ok(`#${f.id} → ${fbStatusLabel(s)}`)
  refreshOverview()
}

async function batchSetStatus() {
  const ids = [...selected]
  busy.value = true
  const res = await api<any>('/api/admin/feedback/batch', { method: 'POST', body: { action: 'status', ids, status: batchStatus.value, reply: batchReply.value } })
  busy.value = false
  if (!res) return
  toast.ok(`已更新 ${res.changed} 条${batchReply.value ? '，并发送回复' : ''}`)
  selected.clear(); batchReply.value = ''
  load(); refreshOverview()
}

function startMerge() {
  merging.value = true
  // 默认保留票数最多的
  mergeTarget.value = [...selectedItems.value].sort((a, b) => b.votes - a.votes)[0]?.id ?? null
}
async function doMerge() {
  const target = mergeTarget.value!
  const others = [...selected].filter(id => id !== target)
  const ok = await confirmAction({
    title: `把 ${others.length} 条合并到 #${target}？`,
    body: '被合并的反馈会标记为「重复」并链接到目标，点赞并入目标。可以在详情页把状态改回来解除合并。',
    confirmText: '合并',
  })
  if (!ok) return
  busy.value = true
  const res = await api<any>('/api/admin/feedback/batch', { method: 'POST', body: { action: 'merge', ids: [...selected], target } })
  busy.value = false
  if (!res) return
  toast.ok(`已合并 ${res.merged} 条到 #${target}`)
  selected.clear(); merging.value = false
  load(); refreshOverview()
}
</script>

<style scoped>
.fq-batch { padding: 0.75rem 1rem; margin-bottom: 0.75rem; border-left: 3px solid #2563eb; position: sticky; top: 4rem; z-index: 5; }
.dark .fq-batch { border-left-color: #60a5fa; }
.fq-sel td { background: rgba(37,99,235,0.05) !important; }
.dark .fq-sel td { background: rgba(96,165,250,0.07) !important; }
.fq-cat { font-family: 'JetBrains Mono', monospace; font-size: 0.6rem; padding: 1px 5px; flex-shrink: 0; }
.fq-cat-feature { background: rgba(37,99,235,0.12); color: #2563eb; }
.fq-cat-bug { background: rgba(220,38,38,0.12); color: #dc2626; }
.fq-cat-data { background: rgba(217,119,6,0.14); color: #b45309; }
.fq-cat-other { background: rgba(100,116,139,0.15); color: #64748b; }
.dark .fq-cat-feature { color: #60a5fa; }
.dark .fq-cat-bug { color: #f87171; }
.dark .fq-cat-data { color: #fbbf24; }
.dark .fq-cat-other { color: #94a3b8; }
</style>
