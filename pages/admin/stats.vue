<template>
  <div>
    <header class="adm-page-head">
      <div>
        <div class="adm-kicker">// 05 · TRAFFIC</div>
        <h1 class="adm-h1">流量统计</h1>
        <p class="adm-sub">UV 按日去重（访客指纹每天换盐），区间 UV 为各日之和，即「人·日」。</p>
      </div>
      <div class="adm-chips">
        <button v-for="d in [7, 30, 90, 180]" :key="d" class="adm-chip" :class="{ 'adm-chip-on': days === d }" @click="days = d">
          {{ d }} 天
        </button>
      </div>
    </header>

    <div v-if="!s" class="adm-empty"><span class="adm-blink">▮</span> 加载中...</div>
    <template v-else>
      <!-- 指标卡 -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div v-for="c in cards" :key="c.label" class="adm-panel px-4 py-3.5">
          <div class="adm-kicker !text-gray-400 !tracking-wider">{{ c.label }}</div>
          <div class="st-big">{{ c.value.toLocaleString() }}</div>
          <div v-if="c.delta !== null" class="st-delta" :class="c.delta > 0 ? 'st-up' : c.delta < 0 ? 'st-down' : ''">
            {{ c.delta > 0 ? '▲' : c.delta < 0 ? '▼' : '■' }} {{ Math.abs(c.delta).toFixed(1) }}%
            <span class="adm-muted">{{ c.vs }}</span>
          </div>
        </div>
      </div>

      <!-- 趋势 -->
      <div class="adm-panel mb-5">
        <div class="adm-panel-head">
          <span>每日趋势</span>
          <span class="flex items-center gap-3 normal-case tracking-normal">
            <span class="flex items-center gap-1.5"><i class="st-dot" style="background:#2563eb"></i>PV</span>
            <span class="flex items-center gap-1.5"><i class="st-dot" style="background:#ef4444"></i>UV</span>
          </span>
        </div>
        <div class="px-2 py-3">
          <LineChart v-if="hasData" :series="series" :height="260" :y-min="0" :x-format="fmtDay" :y-format="fmtInt" />
          <p v-else class="adm-empty">该区间暂无数据</p>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        <!-- 栏目分布 -->
        <div class="adm-panel">
          <div class="adm-panel-head"><span>栏目分布</span><span>PV</span></div>
          <ul class="px-4 py-2">
            <li v-for="r in s.sections" :key="r.section" class="st-bar-row">
              <span class="st-bar-label adm-mono">{{ r.section }}</span>
              <span class="st-bar-track"><span class="st-bar-fill" :style="{ width: pct(r.pv, s.sections[0]?.pv) }"></span></span>
              <span class="st-bar-val">{{ r.pv.toLocaleString() }}</span>
            </li>
            <li v-if="!s.sections.length" class="adm-empty">暂无</li>
          </ul>
        </div>
        <!-- 来源 -->
        <div class="adm-panel">
          <div class="adm-panel-head"><span>访问来源</span><span>PV</span></div>
          <ul class="px-4 py-2">
            <li v-for="r in s.referrers" :key="r.ref" class="st-bar-row">
              <span class="st-bar-label adm-mono">{{ r.ref || '直接访问 / 站内' }}</span>
              <span class="st-bar-track"><span class="st-bar-fill st-bar-alt" :style="{ width: pct(r.pv, s.referrers[0]?.pv) }"></span></span>
              <span class="st-bar-val">{{ r.pv.toLocaleString() }}</span>
            </li>
            <li v-if="!s.referrers.length" class="adm-empty">暂无</li>
          </ul>
        </div>
      </div>

      <!-- 小时分布 -->
      <div class="adm-panel mb-5">
        <div class="adm-panel-head"><span>时段分布（服务器本地时间）</span><span>峰值 {{ peakHour }}:00</span></div>
        <div class="st-hours px-4 pt-4 pb-2">
          <div v-for="(v, h) in s.hours" :key="h" class="st-hour" :title="`${h}:00 · ${v} PV`">
            <div class="st-hour-bar" :style="{ height: pct(v, maxHour) }"></div>
            <div class="st-hour-lbl">{{ h % 3 === 0 ? h : '' }}</div>
          </div>
        </div>
      </div>

      <!-- 热门页面 -->
      <div class="adm-panel adm-scroll">
        <div class="adm-panel-head"><span>热门页面 · 近 {{ days }} 天</span></div>
        <table class="adm-table">
          <thead><tr><th>路径</th><th class="adm-num">PV</th><th class="adm-num">UV</th><th class="adm-num">较上期</th></tr></thead>
          <tbody>
            <tr v-for="p in s.topPages" :key="p.path">
              <td><NuxtLink :to="p.path" class="adm-link adm-mono">{{ p.path }}</NuxtLink></td>
              <td class="adm-num font-medium">{{ p.pv.toLocaleString() }}</td>
              <td class="adm-num adm-muted">{{ p.uv.toLocaleString() }}</td>
              <td class="adm-num adm-mono" :class="trendCls(p.pv, p.prev_pv)">{{ trendTxt(p.pv, p.prev_pv) }}</td>
            </tr>
            <tr v-if="!s.topPages.length"><td colspan="4" class="adm-empty">暂无数据</td></tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
interface Stats {
  days: number
  today: { pv: number; uv: number }
  yesterday: { pv: number; uv: number }
  totalPv: number
  rangePv: number
  rangeUv: number
  prevPv: number
  prevUv: number
  trend: { day: string; pv: number; uv: number }[]
  topPages: { path: string; pv: number; uv: number; prev_pv: number }[]
  sections: { section: string; pv: number }[]
  referrers: { ref: string; pv: number }[]
  hours: number[]
}

const api = useApi()
const route = useRoute()
const router = useRouter()
const days = ref(Number(route.query.days) || 30)
const s = ref<Stats | null>(null)

async function load() {
  const res = await api<Stats>('/api/admin/stats', { query: { days: days.value } })
  if (res) s.value = res
}
watch(days, (d) => { router.replace({ query: { days: d } }); load() })
onMounted(load)

const delta = (a: number, b: number) => (b ? ((a - b) / b) * 100 : null)
const cards = computed(() => {
  const v = s.value!
  return [
    { label: '今日 PV', value: v.today.pv, delta: delta(v.today.pv, v.yesterday.pv), vs: '较昨日' },
    { label: '今日 UV', value: v.today.uv, delta: delta(v.today.uv, v.yesterday.uv), vs: '较昨日' },
    { label: `${days.value} 天 PV`, value: v.rangePv, delta: delta(v.rangePv, v.prevPv), vs: '较上期' },
    { label: `${days.value} 天 UV`, value: v.rangeUv, delta: delta(v.rangeUv, v.prevUv), vs: '较上期' },
  ]
})

// LineChart 的 x 轴是数字：用天序号，格式化回日期
const series = computed(() => {
  const t = s.value?.trend || []
  return [
    { label: 'PV', color: '#2563eb', points: t.map((r, i) => [i, r.pv] as [number, number]) },
    { label: 'UV', color: '#ef4444', points: t.map((r, i) => [i, r.uv] as [number, number]) },
  ]
})
const hasData = computed(() => (s.value?.trend || []).some(r => r.pv > 0))
const fmtDay = (i: number) => s.value?.trend[Math.round(i)]?.day.slice(5) ?? ''
const fmtInt = (y: number) => Math.round(y).toLocaleString()

const maxHour = computed(() => Math.max(1, ...(s.value?.hours || [1])))
const peakHour = computed(() => (s.value?.hours || []).indexOf(maxHour.value))
const pct = (v: number, max?: number) => `${Math.max(v ? 2 : 0, (v / Math.max(1, max || 1)) * 100)}%`

function trendTxt(cur: number, prev: number) {
  if (!prev) return cur ? '新' : '—'
  const d = ((cur - prev) / prev) * 100
  return `${d > 0 ? '+' : ''}${d.toFixed(0)}%`
}
function trendCls(cur: number, prev: number) {
  if (!prev) return 'st-up'
  return cur > prev ? 'st-up' : cur < prev ? 'st-down' : 'adm-muted'
}
</script>

<style scoped>
.st-big { font-family: 'JetBrains Mono', monospace; font-size: 1.65rem; font-weight: 500; margin-top: 0.35rem; color: #111827; line-height: 1.1; }
.dark .st-big { color: #f3f4f6; }
.st-delta { font-family: 'JetBrains Mono', monospace; font-size: 0.68rem; margin-top: 0.3rem; color: #9ca3af; }
.st-up { color: #16a34a; }
.dark .st-up { color: #4ade80; }
.st-down { color: #dc2626; }
.dark .st-down { color: #f87171; }
.st-dot { display: inline-block; width: 8px; height: 8px; }

.st-bar-row { display: grid; grid-template-columns: minmax(0, 9rem) 1fr 4rem; align-items: center; gap: 0.75rem; padding: 0.32rem 0; font-size: 0.78rem; }
.st-bar-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #4b5563; }
.dark .st-bar-label { color: #d1d5db; }
.st-bar-track { height: 6px; background: #f3f4f6; }
.dark .st-bar-track { background: #111827; }
.st-bar-fill { display: block; height: 100%; background: #2563eb; }
.dark .st-bar-fill { background: #60a5fa; }
.st-bar-alt { background: #ef4444; }
.dark .st-bar-alt { background: #f87171; }
.st-bar-val { text-align: right; font-family: 'JetBrains Mono', monospace; color: #6b7280; }

.st-hours { display: flex; align-items: flex-end; gap: 3px; height: 9rem; }
.st-hour { flex: 1; height: 100%; display: flex; flex-direction: column; justify-content: flex-end; align-items: stretch; }
.st-hour-bar { background: rgba(37,99,235,0.7); min-height: 1px; transition: height 0.3s; }
.dark .st-hour-bar { background: rgba(96,165,250,0.75); }
.st-hour:hover .st-hour-bar { background: #2563eb; }
.st-hour-lbl { height: 1rem; margin-top: 3px; text-align: center; font-family: 'JetBrains Mono', monospace; font-size: 0.6rem; color: #9ca3af; }
</style>
