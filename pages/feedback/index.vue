<template>
  <div class="fb-root">
    <div class="fb-grid" aria-hidden="true"></div>
    <div class="fb-glow" aria-hidden="true"></div>

    <div class="relative max-w-4xl mx-auto py-10 px-4">
      <!-- 头部 -->
      <header class="mb-8">
        <div class="fb-kicker">// SIGNAL&nbsp;RELAY &nbsp;·&nbsp; 建议与反馈</div>
        <h1 class="fb-title">信号<span class="fb-title-accent">中继</span></h1>
        <p class="fb-sub">
          提交功能建议、Bug 报告或数据纠错，管理员会在此跟进处理进度。
        </p>
      </header>

      <!-- 提交表单 -->
      <section class="fb-compose">
        <div v-if="!isLoggedIn" class="fb-login-hint">
          <span class="fb-blink">▮</span>
          需先
          <NuxtLink to="/login" class="fb-link">登录</NuxtLink>
          后发送信号
        </div>
        <form v-else @submit.prevent="submit" class="fb-form">
          <div class="fb-form-row">
            <select v-model="form.category" class="fb-select">
              <option v-for="c in CATEGORIES" :key="c.key" :value="c.key">{{ c.label }}</option>
            </select>
            <input v-model="form.title" type="text" required maxlength="100"
              placeholder="一句话概括你的建议" class="fb-input" />
          </div>
          <!-- 可能重复 -->
          <div v-if="similar.length" class="fb-similar">
            <span class="fb-similar-lbl">可能已有人提过：</span>
            <NuxtLink v-for="x in similar" :key="x.id" :to="`/feedback/${x.id}`" target="_blank" class="fb-similar-item">
              #{{ x.id }} {{ x.title }} <span class="fb-similar-st">{{ statusLabel(x.status) }}</span>
            </NuxtLink>
            <span class="fb-similar-tip">如果是同一件事，去那条点赞 / 补充会更快被处理。</span>
          </div>
          <textarea v-model="form.content" :rows="form.category === 'bug' ? 6 : 3" maxlength="5000"
            :placeholder="PLACEHOLDER[form.category] || '详细描述（可选）'" class="fb-textarea"></textarea>
          <div class="fb-form-foot">
            <span v-if="formError" class="fb-err">! {{ formError }}</span>
            <span v-else class="fb-hint">SIGNAL READY</span>
            <button type="submit" :disabled="submitting" class="fb-send">
              {{ submitting ? '发送中...' : '▸ 发送信号' }}
            </button>
          </div>
        </form>
      </section>

      <!-- 筛选 -->
      <div class="fb-filters">
        <div class="fb-filter-group">
          <span class="fb-filter-lbl">CAT</span>
          <button @click="filterCat = ''" class="fb-chip" :class="{ 'fb-chip-on': filterCat === '' }">全部</button>
          <button v-for="c in CATEGORIES" :key="c.key" @click="filterCat = c.key"
            class="fb-chip" :class="{ 'fb-chip-on': filterCat === c.key }">{{ c.label }}</button>
        </div>
        <div class="fb-filter-group">
          <span class="fb-filter-lbl">FIND</span>
          <input v-model="kw" type="search" placeholder="搜索标题 / 内容 / #编号" class="fb-search" @keydown.enter="reload" />
          <select v-model="sort" class="fb-sort" aria-label="排序">
            <option value="hot">票数优先</option>
            <option value="new">最新提交</option>
            <option value="active">最近活跃</option>
          </select>
          <button v-if="isLoggedIn" @click="mine = !mine" class="fb-chip" :class="{ 'fb-chip-on': mine }">只看我的</button>
        </div>
        <div class="fb-filter-group">
          <span class="fb-filter-lbl">STATUS</span>
          <button @click="filterStatus = ''" class="fb-chip" :class="{ 'fb-chip-on': filterStatus === '' }">全部</button>
          <button v-for="s in STATUSES" :key="s.key" @click="filterStatus = s.key"
            class="fb-chip" :class="{ 'fb-chip-on': filterStatus === s.key }">{{ s.label }}</button>
        </div>
      </div>

      <!-- 列表 -->
      <div v-if="adminHint" class="fb-admin-hint">
        管理员：批量处理请到 <NuxtLink to="/admin/feedback" class="fb-link">后台 · 反馈处理</NuxtLink>，单条可在详情页处理。
      </div>
      <div v-if="loading" class="fb-status"><span class="fb-blink">▮</span> 正在接收信号...</div>
      <div v-else-if="!list.length" class="fb-status">暂无信号，发送第一条吧</div>
      <div v-else class="fb-list">
        <article
          v-for="(item, i) in list" :key="item.id"
          class="fb-item stagger-item" :style="{ animationDelay: Math.min(i, 12) * 40 + 'ms' }"
          :data-cat="item.category"
        >
          <!-- 点赞 -->
          <button @click="toggleVote(item)" :disabled="!isLoggedIn"
            class="fb-vote" :class="{ 'fb-voted': item.voted, 'fb-vote-off': !isLoggedIn }"
            :title="isLoggedIn ? '点赞' : '登录后可点赞'">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 15l7-7 7 7"/>
            </svg>
            <span class="fb-vote-n">{{ item.votes }}</span>
          </button>

          <div class="fb-body">
            <div class="fb-head">
              <span class="fb-cat" :class="'fb-cat-' + item.category">{{ catLabel(item.category) }}</span>
              <span class="fb-badge" :class="'fb-badge-' + item.status">{{ statusLabel(item.status) }}</span>
              <NuxtLink :to="`/feedback/${item.id}`" class="fb-pt fb-pt-link">{{ item.title }}</NuxtLink>
            </div>
            <p v-if="item.content" class="fb-content fb-clamp">{{ item.content }}</p>

            <footer class="fb-foot">
              <span class="fb-id">#{{ item.id }}</span>
              <span class="fb-user">{{ item.username || '已注销' }}</span>
              <span class="fb-time">{{ formatDate(item.created_at) }}</span>
              <NuxtLink :to="`/feedback/${item.id}`" class="fb-thread">
                ▸ {{ item.replies ? `${item.replies} 条讨论` : '参与讨论' }}
              </NuxtLink>
            </footer>

            <!-- 管理员回复（进度说明，全员可见） -->
            <div v-if="item.admin_note" class="fb-reply">
              <span class="fb-reply-tag">▸ 官方答复</span>
              <span class="fb-reply-txt">{{ item.admin_note }}</span>
            </div>

          </div>
        </article>
      </div>

      <div v-if="pages > 1" class="fb-pager">
        <button class="fb-chip" :disabled="page <= 1" @click="page--">‹ 上一页</button>
        <span>{{ page }} / {{ pages }} · 共 {{ total }} 条</span>
        <button class="fb-chip" :disabled="page >= pages" @click="page++">下一页 ›</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
useHead({ title: '建议反馈 · 凯瑞甘生存2 Wiki' })

const { isLoggedIn, isAdmin, authHeaders, ready } = useAuth()
const toast = useToast()
const router = useRouter()

const CATEGORIES = FB_CATEGORIES
// 前台筛选不含「重复」（默认隐藏已合并项）
const STATUSES = FB_STATUSES.filter(s => s.key !== 'duplicate')
const adminHint = isAdmin
const kw = ref('')
const sort = ref('hot')
const mine = ref(false)
const page = ref(1)
const total = ref(0)
const PAGE_SIZE = 20
const pages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

const list = ref<any[]>([])
const loading = ref(true)
const filterCat = ref('')
const filterStatus = ref('')

const form = reactive({ category: 'feature', title: '', content: '' })
const PLACEHOLDER: Record<string, string> = {
  feature: '想要什么功能？用在什么场景？（可选）',
  bug: '在哪个页面？怎么操作出现的？期望是什么、实际是什么？\n设备 / 浏览器，有截图链接更好。',
  data: '哪个职业 / 单位 / 数值不对？正确的应该是多少？依据（游戏版本、截图、录像）是什么？',
  other: '详细描述（可选）',
}

// 标题查重：停止输入 400ms 后查一次
const similar = ref<{ id: number; title: string; status: string }[]>([])
let simTimer: ReturnType<typeof setTimeout> | null = null
watch(() => form.title, (t) => {
  if (simTimer) clearTimeout(simTimer)
  if (t.trim().length < 4) { similar.value = []; return }
  simTimer = setTimeout(async () => {
    try {
      const res = await $fetch<any>('/api/feedback', { query: { similar: t.trim() } })
      similar.value = res.similar || []
    } catch { similar.value = [] }
  }, 400)
})
const formError = ref('')
const submitting = ref(false)

const catLabel = fbCatLabel
const statusLabel = fbStatusLabel
const formatDate = (d: string) => fmtTime(d)

async function load() {
  loading.value = true
  try {
    const res = await $fetch<any>('/api/feedback', {
      headers: authHeaders.value,
      query: {
        category: filterCat.value || undefined,
        status: filterStatus.value || undefined,
        q: kw.value.trim() || undefined,
        sort: sort.value,
        mine: mine.value ? 1 : undefined,
        page: page.value,
        size: PAGE_SIZE,
      },
    })
    list.value = (res.feedback || []).map((f: any) => ({ ...f, voted: !!f.voted }))
    total.value = res.total || 0
  } catch {
    list.value = []
  } finally {
    loading.value = false
  }
}

async function submit() {
  formError.value = ''
  if (!form.title.trim()) { formError.value = '请填写标题'; return }
  submitting.value = true
  try {
    const res = await $fetch<any>('/api/feedback', { method: 'POST', headers: authHeaders.value, body: { ...form } })
    form.title = ''
    form.content = ''
    form.category = 'feature'
    similar.value = []
    toast.ok('信号已发送')
    if (res?.id) router.push(`/feedback/${res.id}`)
    else await load()
  } catch (e: any) {
    formError.value = e?.data?.message || '提交失败'
  } finally {
    submitting.value = false
  }
}

async function toggleVote(item: any) {
  if (!isLoggedIn.value) return
  try {
    const res = await $fetch<any>(`/api/feedback/${item.id}/vote`, { method: 'POST', headers: authHeaders.value })
    item.votes = res.votes
    item.voted = res.voted
  } catch (e: any) {
    toast.err(errMsg(e))
  }
}


function reload() {
  if (page.value !== 1) page.value = 1
  else load()
}
watch([filterCat, filterStatus, sort, mine], reload)
watch(page, () => { load(); if (import.meta.client) window.scrollTo({ top: 0, behavior: 'smooth' }) })
// 等登录态就绪再拉，保证「我是否点过赞」准确
watch(ready, (r) => { if (r) load() }, { immediate: true })
</script>

<style scoped src="~/assets/css/feedback.css"></style>
