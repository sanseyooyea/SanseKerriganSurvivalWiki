<template>
  <div>
    <header class="adm-page-head">
      <div>
        <div class="adm-kicker">// 04 · USERS</div>
        <h1 class="adm-h1">用户管理</h1>
        <p class="adm-sub">角色、句柄、密码与封禁。所有操作都会写入操作日志。</p>
      </div>
    </header>

    <div class="adm-toolbar">
      <input v-model="kw" type="search" placeholder="搜索用户名 / 句柄 / 邮箱 / ID" class="adm-input flex-1 min-w-[14rem]"
        @keydown.enter="search" />
      <select v-model="role" class="adm-select">
        <option value="">全部角色</option>
        <option value="admin">admin</option>
        <option value="editor">editor</option>
        <option value="user">user</option>
      </select>
      <select v-model="status" class="adm-select">
        <option value="">全部状态</option>
        <option value="banned">封禁中</option>
      </select>
      <select v-model="sort" class="adm-select">
        <option value="">最新注册</option>
        <option value="seen">最近活跃</option>
        <option value="id">最早注册</option>
      </select>
      <button class="adm-btn adm-btn-primary" @click="search">搜索</button>
    </div>

    <div class="adm-panel adm-scroll">
      <table class="adm-table">
        <thead>
          <tr>
            <th>用户</th>
            <th>角色</th>
            <th>句柄</th>
            <th class="adm-num" title="反馈 / 评论 / 投稿 / 录像">贡献</th>
            <th>注册</th>
            <th>最近活跃</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading"><td colspan="7" class="adm-empty"><span class="adm-blink">▮</span> 加载中...</td></tr>
          <tr v-else-if="!users.length"><td colspan="7" class="adm-empty">没有匹配的用户</td></tr>
          <template v-for="u in users" v-else :key="u.id">
            <tr :class="{ 'opacity-60': u.banned_until }">
              <td>
                <div class="flex items-center gap-2">
                  <span class="font-medium text-gray-900 dark:text-gray-100">{{ u.username }}</span>
                  <span v-if="u.banned_until" class="adm-tag adm-tag-red" :title="u.ban_reason">封禁</span>
                </div>
                <div class="adm-mono adm-muted">#{{ u.id }}<template v-if="u.email"> · {{ u.email }}</template></div>
              </td>
              <td>
                <select :value="u.role" class="adm-select !py-1 !text-xs" :disabled="u.id === me?.id"
                  @change="changeRole(u, ($event.target as HTMLSelectElement).value, $event)">
                  <option value="user">user</option>
                  <option value="editor">editor</option>
                  <option value="admin">admin</option>
                </select>
              </td>
              <td class="adm-mono">
                <NuxtLink v-if="u.handle" :to="`/player/${u.handle}`" class="adm-link">{{ u.handle }}</NuxtLink>
                <span v-else class="adm-muted">—</span>
              </td>
              <td class="adm-num adm-mono" :title="`反馈 ${u.n_feedback} / 评论 ${u.n_comments} / 投稿 ${u.n_edits} / 录像 ${u.n_replays}`">
                {{ u.n_feedback }}·{{ u.n_comments }}·{{ u.n_edits }}·{{ u.n_replays }}
              </td>
              <td class="adm-mono adm-muted whitespace-nowrap">{{ fmtTime(u.created_at, false) }}</td>
              <td class="adm-mono adm-muted whitespace-nowrap">{{ fmtAgo(u.last_seen_at) }}</td>
              <td class="text-right">
                <button class="adm-btn adm-btn-sm" @click="toggle(u)">{{ open === u.id ? '收起' : '管理' }}</button>
              </td>
            </tr>
            <tr v-if="open === u.id">
              <td colspan="7" class="!bg-gray-50 dark:!bg-gray-900/40">
                <div class="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 py-2 max-w-4xl">
                  <!-- 句柄 -->
                  <div>
                    <div class="adm-kicker mb-1.5">句柄</div>
                    <div class="flex gap-2">
                      <input v-model="u._handle" placeholder="5-S2-1-1194668" class="adm-input adm-mono flex-1 min-w-0" />
                      <button class="adm-btn adm-btn-sm" :disabled="u._busy" @click="saveHandle(u)">保存</button>
                      <button class="adm-btn adm-btn-sm" :disabled="u._busy || !u.handle" @click="u._handle = ''; saveHandle(u)">清空</button>
                    </div>
                  </div>
                  <!-- 密码 / 会话 -->
                  <div>
                    <div class="adm-kicker mb-1.5">密码与会话</div>
                    <div class="flex gap-2">
                      <input v-model="u._pw" type="text" placeholder="新密码，至少 6 位" autocomplete="off" class="adm-input flex-1 min-w-0" />
                      <button class="adm-btn adm-btn-sm" :disabled="u._busy" @click="resetPassword(u)">重置</button>
                      <button class="adm-btn adm-btn-sm" :disabled="u._busy" title="让该用户所有设备重新登录" @click="logoutAll(u)">踢下线</button>
                    </div>
                  </div>
                  <!-- 封禁 -->
                  <div class="md:col-span-2">
                    <div class="adm-kicker mb-1.5">封禁</div>
                    <div v-if="u.banned_until" class="flex flex-wrap items-center gap-3 text-sm">
                      <span class="text-kerrigan-600 dark:text-kerrigan-500">
                        封禁{{ u.banned_until >= '9999' ? '（永久）' : `至 ${fmtTime(u.banned_until)}` }}
                      </span>
                      <span v-if="u.ban_reason" class="text-gray-500">原因：{{ u.ban_reason }}</span>
                      <button class="adm-btn adm-btn-sm" :disabled="u._busy" @click="unban(u)">解除封禁</button>
                    </div>
                    <div v-else-if="u.role === 'admin'" class="text-xs adm-muted">管理员不能被封禁，如需封禁请先调整角色。</div>
                    <div v-else class="flex flex-wrap gap-2">
                      <select v-model.number="u._banDays" class="adm-select !text-xs">
                        <option :value="1">1 天</option>
                        <option :value="3">3 天</option>
                        <option :value="7">7 天</option>
                        <option :value="30">30 天</option>
                        <option :value="0">永久</option>
                      </select>
                      <input v-model="u._banReason" maxlength="200" placeholder="原因（会显示给该用户）" class="adm-input flex-1 min-w-[12rem]" />
                      <button class="adm-btn adm-btn-sm adm-btn-danger" :disabled="u._busy" @click="ban(u)">封禁</button>
                    </div>
                    <p class="text-[11px] adm-muted mt-1.5">封禁期间可正常浏览，但不能发反馈、评论、编辑、上传录像。</p>
                  </div>
                  <!-- 相关内容 -->
                  <div class="md:col-span-2 flex flex-wrap gap-3 text-xs">
                    <NuxtLink :to="`/admin/content?user=${u.id}`" class="adm-link">查看 TA 的评论 →</NuxtLink>
                    <NuxtLink :to="`/admin/audit?q=${encodeURIComponent(u.username)}`" class="adm-link">相关操作日志 →</NuxtLink>
                  </div>
                </div>
              </td>
            </tr>
          </template>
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
const { user: me } = useAuth()
const route = useRoute()
const router = useRouter()

const users = ref<any[]>([])
const total = ref(0)
const size = 30
const loading = ref(false)
const open = ref<number | null>(null)

const kw = ref(String(route.query.q || ''))
const role = ref(String(route.query.role || ''))
const status = ref(String(route.query.status || ''))
const sort = ref(String(route.query.sort || ''))
const page = ref(Number(route.query.page) || 1)

async function load() {
  loading.value = true
  const res = await api<any>('/api/admin/users', {
    query: { q: kw.value || undefined, role: role.value || undefined, status: status.value || undefined, sort: sort.value || undefined, page: page.value, size },
  })
  loading.value = false
  if (!res) return
  total.value = res.total
  users.value = res.users.map((u: any) => ({ ...u, _handle: u.handle || '', _pw: '', _banDays: 7, _banReason: '', _busy: false }))
}

function syncQuery() {
  router.replace({ query: { q: kw.value || undefined, role: role.value || undefined, status: status.value || undefined, sort: sort.value || undefined, page: page.value > 1 ? page.value : undefined } })
}
function search() { page.value = 1; syncQuery(); load() }
watch([role, status, sort], search)
watch(page, () => { syncQuery(); load() })
onMounted(load)

function toggle(u: any) { open.value = open.value === u.id ? null : u.id }

async function act(u: any, body: Record<string, any>) {
  u._busy = true
  const res = await api<any>('/api/admin/users', { method: 'PATCH', body: { userId: u.id, ...body } })
  u._busy = false
  return res
}

async function changeRole(u: any, newRole: string, ev: Event) {
  const sel = ev.target as HTMLSelectElement
  const ok = await confirmAction({
    title: `把 ${u.username} 的角色改为 ${newRole}？`,
    body: newRole === 'admin' ? '管理员拥有全部后台权限，包括封禁和删除。' : newRole === 'editor' ? '编辑者的 wiki 修改仍需审核。' : '',
    confirmText: '修改角色',
    danger: newRole === 'admin',
    typeToConfirm: newRole === 'admin' ? u.username : undefined,
  })
  if (!ok) { sel.value = u.role; return }
  const res = await act(u, { action: 'setRole', role: newRole })
  if (res) { u.role = newRole; toast.ok(`${u.username} 已改为 ${newRole}`) } else sel.value = u.role
}

async function saveHandle(u: any) {
  const res = await act(u, { action: 'setHandle', handle: u._handle })
  if (res) { u.handle = res.handle; u._handle = res.handle; toast.ok(res.handle ? '句柄已保存' : '句柄已清空') }
}

async function resetPassword(u: any) {
  if (!u._pw || u._pw.length < 6) return toast.err('密码至少 6 位')
  const ok = await confirmAction({ title: `重置 ${u.username} 的密码？`, body: '该用户所有已登录设备会立刻下线。', confirmText: '重置密码' })
  if (!ok) return
  const res = await act(u, { action: 'resetPassword', password: u._pw })
  if (res) { u._pw = ''; toast.ok(res.note || '密码已重置') }
}

async function logoutAll(u: any) {
  const ok = await confirmAction({ title: `让 ${u.username} 所有设备重新登录？`, confirmText: '踢下线' })
  if (!ok) return
  const res = await act(u, { action: 'logoutAll' })
  if (res) toast.ok(res.note)
}

async function ban(u: any) {
  const ok = await confirmAction({
    title: `封禁 ${u.username}${u._banDays ? ` ${u._banDays} 天` : '（永久）'}？`,
    body: u._banReason ? `原因：${u._banReason}` : '未填写原因。建议填写，该用户能看到。',
    confirmText: '封禁', danger: true,
  })
  if (!ok) return
  const res = await act(u, { action: 'ban', days: u._banDays, reason: u._banReason })
  if (res) { u.banned_until = res.banned_until; u.ban_reason = res.ban_reason; toast.ok(`已封禁 ${u.username}`) }
}

async function unban(u: any) {
  const res = await act(u, { action: 'unban' })
  if (res) { u.banned_until = ''; u.ban_reason = ''; toast.ok(`已解除 ${u.username} 的封禁`) }
}
</script>
