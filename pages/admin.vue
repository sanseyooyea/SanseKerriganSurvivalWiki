<template>
  <div v-if="!ready" class="adm-state"><span class="adm-blink">▮</span> 正在验证身份...</div>
  <div v-else-if="!isAdmin" class="adm-state">
    <div class="adm-kicker">// ACCESS DENIED</div>
    <p class="mt-2">需要管理员权限</p>
  </div>
  <div v-else class="adm-shell">
    <!-- 侧边导航：桌面竖排，移动端横向滚动 -->
    <aside class="adm-side">
      <div class="adm-side-head">
        <div class="adm-kicker">// COMMAND</div>
        <div class="adm-side-title">管理中枢</div>
      </div>
      <nav class="adm-nav" aria-label="管理后台">
        <NuxtLink v-for="n in NAV" :key="n.to" :to="n.to" class="adm-nav-item"
          :class="{ 'adm-nav-on': isActive(n) }">
          <span class="adm-nav-code">{{ n.code }}</span>
          <span class="adm-nav-label">{{ n.label }}</span>
          <span v-if="n.badge && badge(n.badge)" class="adm-nav-badge">{{ badge(n.badge) }}</span>
        </NuxtLink>
      </nav>
    </aside>

    <section class="adm-main">
      <NuxtPage />
    </section>

  </div>
</template>

<script setup lang="ts">
useHead({ title: '管理中枢 · 凯瑞甘生存2 Wiki', meta: [{ name: 'robots', content: 'noindex' }] })

const { isAdmin, ready } = useAuth()
const route = useRoute()
const { overview, refresh } = useAdminOverview()

const NAV = [
  { to: '/admin', code: '00', label: '总览', exact: true },
  { to: '/admin/feedback', code: '01', label: '反馈处理', badge: 'feedback' },
  { to: '/admin/reviews', code: '02', label: '待审编辑', badge: 'reviews' },
  { to: '/admin/content', code: '03', label: '内容审核', badge: 'content' },
  { to: '/admin/users', code: '04', label: '用户管理' },
  { to: '/admin/stats', code: '05', label: '流量统计' },
  { to: '/admin/audit', code: '06', label: '操作日志' },
] as const

function isActive(n: { to: string; exact?: boolean }) {
  return n.exact ? route.path === n.to || route.path === n.to + '/' : route.path.startsWith(n.to)
}

function badge(k: string) {
  const t = overview.value?.todos
  if (!t) return 0
  if (k === 'feedback') return t.feedback
  if (k === 'reviews') return t.reviews
  if (k === 'content') return t.replaysFailed + t.uploaderStuck
  return 0
}

// 身份确认后拉一次总览点亮徽章；切换子页时静默刷新
watch([ready, isAdmin], ([r, a]) => { if (r && a) refresh() }, { immediate: true })
watch(() => route.path, () => { if (isAdmin.value) refresh() })
</script>

<style>
/* ===== 管理后台共享样式（非 scoped，子页面共用 .adm-*）=====
   延续「信号中继」的终端控制台语汇：等宽小标、切角面板、蓝色强调。 */
.adm-state { text-align: center; padding: 5rem 0; font-family: 'JetBrains Mono', monospace; color: #6b7280; }
.adm-kicker {
  font-family: 'JetBrains Mono', monospace; font-size: 0.68rem;
  letter-spacing: 0.18em; text-transform: uppercase; color: #2563eb;
}
.dark .adm-kicker { color: #60a5fa; }
.adm-blink { animation: admBlink 1s steps(1) infinite; color: #2563eb; }
@keyframes admBlink { 50% { opacity: 0 } }
@media (prefers-reduced-motion: reduce) { .adm-blink { animation: none; } }

.adm-shell { display: grid; grid-template-columns: 11.5rem minmax(0, 1fr); gap: 1.75rem; align-items: start; }
.adm-side { position: sticky; top: 5rem; }
.adm-side-head { margin-bottom: 1rem; }
.adm-side-title { font-family: 'JetBrains Mono', monospace; font-size: 1.35rem; font-weight: 500; color: #111827; margin-top: 0.2rem; }
.dark .adm-side-title { color: #f3f4f6; }
.adm-nav { display: flex; flex-direction: column; gap: 2px; }
.adm-nav-item {
  display: flex; align-items: center; gap: 0.6rem; padding: 0.5rem 0.65rem;
  font-size: 0.86rem; color: #4b5563; border-left: 2px solid transparent; transition: all 0.15s;
}
.adm-nav-item:hover { background: rgba(37,99,235,0.06); color: #111827; }
.dark .adm-nav-item { color: #9ca3af; }
.dark .adm-nav-item:hover { background: rgba(96,165,250,0.08); color: #f3f4f6; }
.adm-nav-on { border-left-color: #2563eb; background: rgba(37,99,235,0.08); color: #1d4ed8 !important; font-weight: 500; }
.dark .adm-nav-on { border-left-color: #60a5fa; background: rgba(96,165,250,0.12); color: #93c5fd !important; }
.adm-nav-code { font-family: 'JetBrains Mono', monospace; font-size: 0.65rem; color: #9ca3af; }
.adm-nav-label { flex: 1; white-space: nowrap; }
.adm-nav-badge {
  font-family: 'JetBrains Mono', monospace; font-size: 0.62rem; font-weight: 600;
  min-width: 1.2rem; padding: 1px 5px; text-align: center; background: #2563eb; color: #fff;
}
.dark .adm-nav-badge { background: #3b82f6; }

.adm-main { min-width: 0; }
.adm-page-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 0.75rem; margin-bottom: 1.25rem; }
.adm-h1 { font-family: 'JetBrains Mono', monospace; font-size: 1.6rem; font-weight: 500; line-height: 1.1; color: #111827; margin-top: 0.25rem; }
.dark .adm-h1 { color: #f3f4f6; }
.adm-sub { font-size: 0.8rem; color: #6b7280; margin-top: 0.35rem; }

/* 面板：切角卡片 */
.adm-panel {
  background: #fff; border: 1px solid #e5e7eb;
  clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%);
}
.dark .adm-panel { background: #1f2937; border-color: #374151; }
.adm-panel-head {
  display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
  padding: 0.7rem 1rem; border-bottom: 1px solid #e5e7eb;
  font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; letter-spacing: 0.08em; color: #6b7280; text-transform: uppercase;
}
.dark .adm-panel-head { border-color: #374151; color: #9ca3af; }

/* 表格 */
.adm-table { width: 100%; font-size: 0.84rem; border-collapse: collapse; }
.adm-table th {
  text-align: left; padding: 0.55rem 0.85rem; font-weight: 500;
  font-family: 'JetBrains Mono', monospace; font-size: 0.66rem; letter-spacing: 0.06em; text-transform: uppercase;
  color: #9ca3af; background: #f9fafb; border-bottom: 1px solid #e5e7eb; white-space: nowrap;
}
.dark .adm-table th { background: #111827; border-color: #374151; color: #6b7280; }
.adm-table td { padding: 0.6rem 0.85rem; border-bottom: 1px solid #f3f4f6; color: #374151; vertical-align: middle; }
.dark .adm-table td { border-color: #374151; color: #d1d5db; }
.adm-table tr:last-child td { border-bottom: none; }
.adm-table tbody tr:hover td { background: rgba(37,99,235,0.03); }
.dark .adm-table tbody tr:hover td { background: rgba(96,165,250,0.04); }
.adm-num { text-align: right; font-variant-numeric: tabular-nums; }
.adm-mono { font-family: 'JetBrains Mono', monospace; font-size: 0.76rem; }
.adm-muted { color: #9ca3af; }
.adm-scroll { overflow-x: auto; }

/* 表单控件 */
.adm-input, .adm-select, .adm-textarea {
  font-size: 0.82rem; padding: 0.42rem 0.65rem; background: #f9fafb; border: 1px solid #e5e7eb; color: #111827;
  transition: border-color 0.15s;
}
.adm-input:focus, .adm-select:focus, .adm-textarea:focus { outline: none; border-color: #2563eb; }
.dark .adm-input, .dark .adm-select, .dark .adm-textarea { background: #111827; border-color: #374151; color: #f3f4f6; }
.adm-textarea { width: 100%; resize: vertical; }

/* 按钮 */
.adm-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem;
  font-family: 'JetBrains Mono', monospace; font-size: 0.74rem; padding: 0.42rem 0.85rem;
  border: 1px solid #d1d5db; color: #374151; background: transparent; transition: all 0.15s; white-space: nowrap;
}
.adm-btn:hover:not(:disabled) { border-color: #2563eb; color: #2563eb; }
.adm-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.dark .adm-btn { border-color: #4b5563; color: #d1d5db; }
.dark .adm-btn:hover:not(:disabled) { border-color: #60a5fa; color: #60a5fa; }
.adm-btn-primary { background: #2563eb; border-color: #2563eb; color: #fff; }
.adm-btn-primary:hover:not(:disabled) { background: #1d4ed8; border-color: #1d4ed8; color: #fff; }
.dark .adm-btn-primary { background: #3b82f6; border-color: #3b82f6; color: #fff; }
.dark .adm-btn-primary:hover:not(:disabled) { background: #60a5fa; border-color: #60a5fa; color: #0b1220; }
.adm-btn-danger { border-color: #fca5a5; color: #dc2626; }
.adm-btn-danger:hover:not(:disabled) { background: #dc2626; border-color: #dc2626; color: #fff; }
.dark .adm-btn-danger { border-color: #7f1d1d; color: #f87171; }
.dark .adm-btn-danger:hover:not(:disabled) { background: #dc2626; border-color: #dc2626; color: #fff; }
.adm-btn-sm { padding: 0.25rem 0.6rem; font-size: 0.7rem; }
.adm-link { color: #2563eb; }
.adm-link:hover { text-decoration: underline; }
.dark .adm-link { color: #60a5fa; }

/* 筛选芯片 */
.adm-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.adm-chip {
  font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; padding: 0.3rem 0.7rem;
  border: 1px solid #d1d5db; color: #6b7280; transition: all 0.15s;
}
.adm-chip:hover { border-color: #93c5fd; color: #2563eb; }
.adm-chip-on { border-color: #2563eb; color: #2563eb; background: rgba(37,99,235,0.08); font-weight: 500; }
.dark .adm-chip { border-color: #374151; color: #9ca3af; }
.dark .adm-chip:hover { border-color: #3b82f6; color: #60a5fa; }
.dark .adm-chip-on { border-color: #60a5fa; color: #60a5fa; background: rgba(96,165,250,0.12); }
.adm-chip-n { margin-left: 0.3rem; opacity: 0.7; }

/* 状态标签 */
.adm-tag {
  display: inline-block; font-family: 'JetBrains Mono', monospace; font-size: 0.64rem; letter-spacing: 0.03em;
  padding: 1px 6px; border: 1px solid currentColor; white-space: nowrap;
}
.adm-tag-gray { color: #6b7280; } .dark .adm-tag-gray { color: #9ca3af; }
.adm-tag-blue { color: #2563eb; } .dark .adm-tag-blue { color: #60a5fa; }
.adm-tag-green { color: #16a34a; } .dark .adm-tag-green { color: #4ade80; }
.adm-tag-red { color: #dc2626; } .dark .adm-tag-red { color: #f87171; }
.adm-tag-amber { color: #b45309; } .dark .adm-tag-amber { color: #fbbf24; }
.adm-tag-strike { color: #9ca3af; text-decoration: line-through; }

.adm-empty { font-family: 'JetBrains Mono', monospace; font-size: 0.8rem; color: #9ca3af; text-align: center; padding: 3rem 1rem; }
.adm-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; margin-bottom: 1rem; }

@media (max-width: 900px) {
  .adm-shell { grid-template-columns: minmax(0, 1fr); gap: 1rem; }
  .adm-side { position: static; }
  .adm-side-head { display: none; }
  .adm-nav { flex-direction: row; overflow-x: auto; gap: 0; border-bottom: 1px solid #e5e7eb; scrollbar-width: none; }
  .dark .adm-nav { border-color: #374151; }
  .adm-nav-item { border-left: none; border-bottom: 2px solid transparent; padding: 0.55rem 0.75rem; }
  .adm-nav-on { border-bottom-color: #2563eb; background: transparent; }
  .dark .adm-nav-on { border-bottom-color: #60a5fa; background: transparent; }
  .adm-nav-code { display: none; }
}
</style>
