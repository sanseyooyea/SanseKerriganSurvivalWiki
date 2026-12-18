<template>
  <div>
    <header class="adm-page-head">
      <div>
        <div class="adm-kicker">// 06 · AUDIT LOG</div>
        <h1 class="adm-h1">操作日志</h1>
        <p class="adm-sub">管理员的每一次角色变更、封禁、删除、审核都记录在此。</p>
      </div>
    </header>

    <div class="adm-toolbar">
      <div class="adm-chips">
        <button v-for="d in DOMAINS" :key="d.key" class="adm-chip" :class="{ 'adm-chip-on': domain === d.key }" @click="domain = d.key">{{ d.label }}</button>
      </div>
      <input v-model="kw" type="search" placeholder="搜索用户名 / 标题 / 目标 ID" class="adm-input flex-1 min-w-[12rem]" @keydown.enter="search" />
      <button class="adm-btn" @click="search">搜索</button>
    </div>

    <div class="adm-panel adm-scroll">
      <table class="adm-table">
        <thead><tr><th>时间</th><th>管理员</th><th>操作</th><th>对象</th><th>详情</th></tr></thead>
        <tbody>
          <tr v-if="loading"><td colspan="5" class="adm-empty"><span class="adm-blink">▮</span></td></tr>
          <tr v-else-if="!logs.length"><td colspan="5" class="adm-empty">暂无记录</td></tr>
          <tr v-for="l in logs" v-else :key="l.id">
            <td class="adm-mono adm-muted whitespace-nowrap" :title="fmtTime(l.created_at)">{{ fmtAgo(l.created_at) }}</td>
            <td class="text-sm whitespace-nowrap">{{ l.admin_name || '—' }}</td>
            <td><span class="adm-tag" :class="ACTIONS[l.action]?.tag || 'adm-tag-gray'">{{ ACTIONS[l.action]?.label || l.action }}</span></td>
            <td class="adm-mono">
              <NuxtLink v-if="targetLink(l)" :to="targetLink(l)!" class="adm-link">{{ l.target_type }}#{{ String(l.target_id).slice(0, 12) }}</NuxtLink>
              <span v-else>{{ l.target_type }}#{{ String(l.target_id).slice(0, 12) }}</span>
            </td>
            <td class="text-xs text-gray-600 dark:text-gray-300 max-w-[30rem] break-words">{{ describe(l) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <AdminPager v-model:page="page" :size="50" :total="total" />
  </div>
</template>

<script setup lang="ts">
const api = useApi()
const route = useRoute()

const DOMAINS = [
  { key: '', label: '全部' }, { key: 'user', label: '用户' }, { key: 'feedback', label: '反馈' },
  { key: 'review', label: '审核' }, { key: 'comment', label: '评论' }, { key: 'replay', label: '录像' }, { key: 'uploader', label: '上传器' },
]
const ACTIONS: Record<string, { label: string; tag: string }> = {
  'user.role': { label: '改角色', tag: 'adm-tag-blue' },
  'user.password': { label: '重置密码', tag: 'adm-tag-amber' },
  'user.handle': { label: '改句柄', tag: 'adm-tag-gray' },
  'user.ban': { label: '封禁', tag: 'adm-tag-red' },
  'user.unban': { label: '解封', tag: 'adm-tag-green' },
  'user.logout': { label: '踢下线', tag: 'adm-tag-amber' },
  'feedback.status': { label: '反馈状态', tag: 'adm-tag-blue' },
  'feedback.note': { label: '官方答复', tag: 'adm-tag-blue' },
  'feedback.edit': { label: '编辑反馈', tag: 'adm-tag-gray' },
  'feedback.merge': { label: '合并反馈', tag: 'adm-tag-gray' },
  'feedback.delete': { label: '删除反馈', tag: 'adm-tag-red' },
  'feedback.reply_delete': { label: '删除回复', tag: 'adm-tag-red' },
  'review.approve': { label: '通过编辑', tag: 'adm-tag-green' },
  'review.reject': { label: '驳回编辑', tag: 'adm-tag-strike' },
  'comment.delete': { label: '删除评论', tag: 'adm-tag-red' },
  'replay.delete': { label: '删除录像', tag: 'adm-tag-red' },
  'uploader.retry': { label: '重试转发', tag: 'adm-tag-gray' },
}

const domain = ref('')
const kw = ref(String(route.query.q || ''))
const page = ref(1)
const logs = ref<any[]>([])
const total = ref(0)
const loading = ref(false)

async function load() {
  loading.value = true
  const res = await api<any>('/api/admin/audit', { query: { domain: domain.value || undefined, q: kw.value || undefined, page: page.value } })
  loading.value = false
  if (!res) return
  logs.value = res.logs.map((l: any) => { try { l.d = l.detail ? JSON.parse(l.detail) : {} } catch { l.d = {} } return l })
  total.value = res.total
}
function search() { page.value = 1; load() }
watch(domain, search)
watch(page, load)
onMounted(load)

const STATUS_ZH: Record<string, string> = { pending: '待处理', accepted: '已采纳', done: '已完成', rejected: '不采纳', duplicate: '重复' }
function describe(l: any): string {
  const d = l.d || {}
  switch (l.action) {
    case 'user.role': return `${d.username}：${d.from} → ${d.to}`
    case 'user.handle': return `${d.username}：${d.from || '空'} → ${d.to || '空'}`
    case 'user.ban': return `${d.username}，${d.days === 'permanent' ? '永久' : d.days + ' 天'}${d.reason ? '，原因：' + d.reason : ''}`
    case 'user.unban': case 'user.password': case 'user.logout': return d.username || ''
    case 'feedback.status': return `「${d.title}」${STATUS_ZH[d.from] || d.from} → ${STATUS_ZH[d.to] || d.to}${d.batch ? '（批量）' : ''}`
    case 'feedback.merge': return `「${d.title}」并入 #${d.target}「${d.targetTitle}」`
    case 'feedback.note': case 'feedback.edit': case 'feedback.delete': return `「${d.title}」`
    case 'feedback.reply_delete': return d.content || ''
    case 'review.approve': case 'review.reject': return `/${d.slug} 「${d.title}」${d.note ? '，备注：' + d.note : ''}`
    case 'comment.delete': return `${d.username || '?'} 在 /${d.slug}：${d.content}`
    default: return l.detail || ''
  }
}
function targetLink(l: any): string | null {
  if (l.target_type === 'feedback') return `/feedback/${l.target_id}`
  if (l.target_type === 'user') return `/admin/users?q=${l.target_id}`
  if (l.target_type === 'review') return '/admin/reviews'
  return null
}
</script>
