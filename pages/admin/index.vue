<template>
  <div>
    <header class="adm-page-head">
      <div>
        <div class="adm-kicker">// 00 · OVERVIEW</div>
        <h1 class="adm-h1">总览</h1>
        <p class="adm-sub">需要处理的事项与站点近况</p>
      </div>
      <button class="adm-btn" @click="refresh">↻ 刷新</button>
    </header>

    <div v-if="!overview" class="adm-empty"><span class="adm-blink">▮</span> 正在加载...</div>
    <template v-else>
      <!-- 待办 -->
      <div class="adm-kicker mb-2">待办</div>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-7">
        <NuxtLink v-for="t in todoCards" :key="t.label" :to="t.to" class="ov-todo adm-panel" :class="{ 'ov-todo-hot': t.value > 0 }">
          <div class="ov-todo-n">{{ t.value }}</div>
          <div class="ov-todo-l">{{ t.label }}</div>
          <div v-if="t.hint" class="ov-todo-h">{{ t.hint }}</div>
        </NuxtLink>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <!-- 站点数据 -->
        <div class="lg:col-span-2">
          <div class="adm-kicker mb-2">站点</div>
          <div class="adm-panel">
            <dl class="ov-kv">
              <template v-for="k in kvRows" :key="k.label">
                <dt>{{ k.label }}</dt>
                <dd>
                  <NuxtLink v-if="k.to" :to="k.to" class="adm-link">{{ k.value.toLocaleString() }}</NuxtLink>
                  <span v-else>{{ k.value.toLocaleString() }}</span>
                </dd>
              </template>
            </dl>
          </div>
        </div>

        <!-- 最近动态 -->
        <div class="lg:col-span-3">
          <div class="adm-kicker mb-2">最近动态</div>
          <div class="adm-panel">
            <div v-if="!overview.activity.length" class="adm-empty">暂无动态</div>
            <ul v-else class="ov-feed">
              <li v-for="(a, i) in overview.activity" :key="i">
                <span class="adm-tag" :class="'adm-tag-' + TYPE[a.type]?.tag">{{ TYPE[a.type]?.label || a.type }}</span>
                <span class="ov-feed-txt">
                  <span class="font-medium text-gray-800 dark:text-gray-200">{{ a.username || '已注销' }}</span>
                  <template v-if="a.type === 'register'"> 注册了账号</template>
                  <template v-else>
                    ·
                    <NuxtLink :to="activityLink(a)" class="adm-link">{{ a.text || '(无内容)' }}</NuxtLink>
                  </template>
                </span>
                <span class="ov-feed-at">{{ fmtAgo(a.at) }}</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
const { overview, refresh } = useAdminOverview()

const todoCards = computed(() => {
  const t = overview.value!.todos
  return [
    { label: '待处理反馈', value: t.feedback, to: '/admin/feedback' },
    { label: '待审编辑', value: t.reviews, to: '/admin/reviews' },
    { label: '录像解析失败', value: t.replaysFailed, to: '/admin/content?tab=replays&status=failed', hint: `近 7 天 · 排队 ${t.replaysQueued}` },
    { label: '上传转发失败', value: t.uploaderStuck, to: '/admin/content?tab=uploader&status=failed', hint: `近 7 天 · 待发 ${t.uploaderPending}` },
  ]
})

const kvRows = computed(() => {
  const s = overview.value!.totals
  return [
    { label: '今日 PV', value: s.pvToday, to: '/admin/stats' },
    { label: '今日 UV', value: s.uvToday },
    { label: '注册用户', value: s.users, to: '/admin/users' },
    { label: '近 7 天新注册', value: s.usersNew7d },
    { label: '近 7 天活跃', value: s.usersActive7d },
    { label: '封禁中', value: s.banned, to: '/admin/users?status=banned' },
    { label: '社区 Wiki 页面', value: s.pages },
    { label: '近 7 天评论', value: s.comments7d, to: '/admin/content' },
    { label: '未关闭反馈', value: s.feedbackOpen },
    { label: '已解析录像', value: s.replays },
  ] as { label: string; value: number; to?: string }[]
})

const TYPE: Record<string, { label: string; tag: string }> = {
  feedback: { label: '反馈', tag: 'blue' },
  reply: { label: '回复', tag: 'gray' },
  comment: { label: '评论', tag: 'gray' },
  review: { label: '投稿', tag: 'amber' },
  register: { label: '注册', tag: 'green' },
}

function activityLink(a: { type: string; ref: string | number }) {
  if (a.type === 'feedback' || a.type === 'reply') return `/feedback/${a.ref}`
  if (a.type === 'comment') return `/wiki/${a.ref}`
  if (a.type === 'review') return '/admin/reviews'
  return '/admin/users'
}
</script>

<style scoped>
.ov-todo { display: block; padding: 1rem 1.1rem; transition: border-color 0.15s, transform 0.15s; }
.ov-todo:hover { border-color: #93c5fd; transform: translateY(-1px); }
.dark .ov-todo:hover { border-color: #3b82f6; }
.ov-todo-n { font-family: 'JetBrains Mono', monospace; font-size: 2rem; font-weight: 500; line-height: 1; color: #9ca3af; }
.ov-todo-hot { border-left: 3px solid #2563eb; }
.dark .ov-todo-hot { border-left-color: #60a5fa; }
.ov-todo-hot .ov-todo-n { color: #2563eb; }
.dark .ov-todo-hot .ov-todo-n { color: #60a5fa; }
.ov-todo-l { margin-top: 0.45rem; font-size: 0.85rem; color: #374151; font-weight: 500; }
.dark .ov-todo-l { color: #e5e7eb; }
.ov-todo-h { margin-top: 0.15rem; font-family: 'JetBrains Mono', monospace; font-size: 0.66rem; color: #9ca3af; }

.ov-kv { display: grid; grid-template-columns: 1fr auto; }
.ov-kv dt, .ov-kv dd { padding: 0.55rem 1rem; border-bottom: 1px solid #f3f4f6; font-size: 0.84rem; }
.dark .ov-kv dt, .dark .ov-kv dd { border-color: #374151; }
.ov-kv dt { color: #6b7280; }
.dark .ov-kv dt { color: #9ca3af; }
.ov-kv dd { text-align: right; font-family: 'JetBrains Mono', monospace; color: #111827; }
.dark .ov-kv dd { color: #f3f4f6; }
.ov-kv dt:nth-last-of-type(1), .ov-kv dd:last-of-type { border-bottom: none; }

.ov-feed li {
  display: flex; align-items: baseline; gap: 0.6rem; padding: 0.55rem 1rem;
  border-bottom: 1px solid #f3f4f6; font-size: 0.83rem;
}
.dark .ov-feed li { border-color: #374151; }
.ov-feed li:last-child { border-bottom: none; }
.ov-feed-txt { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #6b7280; }
.dark .ov-feed-txt { color: #9ca3af; }
.ov-feed-at { font-family: 'JetBrains Mono', monospace; font-size: 0.68rem; color: #9ca3af; white-space: nowrap; }
</style>
