<template>
  <div class="fb-root">
    <div class="fb-grid" aria-hidden="true"></div>
    <div class="fb-glow" aria-hidden="true"></div>

    <div class="relative max-w-3xl mx-auto py-8 px-4">
      <NuxtLink to="/feedback" class="fd-back">‹ 返回信号中继</NuxtLink>

      <div v-if="loading" class="fb-status"><span class="fb-blink">▮</span> 正在接收信号...</div>
      <div v-else-if="notFound" class="fb-status">信号丢失：这条反馈不存在或已被删除</div>

      <template v-else-if="fb">
        <!-- 合并提示 -->
        <div v-if="dupOf" class="fd-dup">
          ▸ 这条已合并到
          <NuxtLink :to="`/feedback/${dupOf.id}`" class="fb-link">#{{ dupOf.id }} {{ dupOf.title }}</NuxtLink>
          ，后续进度请在那里查看。
        </div>

        <!-- 主体 -->
        <article class="fb-item fd-main">
          <button @click="toggleVote" :disabled="!isLoggedIn"
            class="fb-vote" :class="{ 'fb-voted': fb.voted, 'fb-vote-off': !isLoggedIn }"
            :title="isLoggedIn ? '点赞' : '登录后可点赞'" :aria-pressed="fb.voted">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 15l7-7 7 7"/>
            </svg>
            <span class="fb-vote-n">{{ fb.votes }}</span>
          </button>

          <div class="fb-body">
            <div class="fb-head">
              <span class="fb-cat" :class="'fb-cat-' + fb.category">{{ fbCatLabel(fb.category) }}</span>
              <span class="fb-badge" :class="'fb-badge-' + fb.status">{{ fbStatusLabel(fb.status) }}</span>
              <span class="fd-id">#{{ fb.id }}</span>
            </div>

            <!-- 编辑态 -->
            <template v-if="editing">
              <div class="fb-form mt-2">
                <div class="fb-form-row">
                  <select v-model="draft.category" class="fb-select">
                    <option v-for="c in FB_CATEGORIES" :key="c.key" :value="c.key">{{ c.label }}</option>
                  </select>
                  <input v-model="draft.title" maxlength="100" class="fb-input" />
                </div>
                <textarea v-model="draft.content" rows="6" maxlength="5000" class="fb-textarea" />
                <div class="flex justify-end gap-2">
                  <button class="fb-chip" @click="editing = false">取消</button>
                  <button class="fb-send" :disabled="busy" @click="saveEdit">保存</button>
                </div>
              </div>
            </template>
            <template v-else>
              <h1 class="fd-title">{{ fb.title }}</h1>
              <p v-if="fb.content" class="fb-content fd-content">{{ fb.content }}</p>
            </template>

            <footer class="fb-foot">
              <span class="fb-user">{{ fb.username || '已注销' }}</span>
              <span class="fb-time">{{ fmtTime(fb.created_at) }}</span>
              <template v-if="isOwner && fb.status === 'pending' && !editing">
                <button class="fd-act" @click="startEdit">编辑</button>
                <button class="fd-act fd-act-danger" @click="remove">撤回</button>
              </template>
              <button v-else-if="isAdmin && !editing" class="fd-act fd-act-danger" @click="remove">删除</button>
            </footer>

            <!-- 官方答复（置顶） -->
            <div v-if="fb.admin_note" class="fb-reply">
              <span class="fb-reply-tag">▸ 官方答复</span>
              <span class="fb-reply-txt">{{ fb.admin_note }}</span>
            </div>
          </div>
        </article>

        <!-- 管理员控制台 -->
        <section v-if="isAdmin" class="fd-console">
          <div class="fd-console-head">// ADMIN CONSOLE</div>
          <div class="fd-console-row">
            <label class="fd-console-lbl">状态</label>
            <div class="flex flex-wrap gap-1.5">
              <button v-for="s in FB_STATUSES.filter(x => x.key !== 'duplicate')" :key="s.key"
                class="fb-chip" :class="{ 'fb-chip-on': fb.status === s.key }" :disabled="busy"
                @click="setStatus(s.key)">{{ s.label }}</button>
            </div>
          </div>
          <div class="fd-console-row">
            <label class="fd-console-lbl" for="fd-note">官方答复</label>
            <div class="flex-1 flex flex-col gap-1.5">
              <textarea id="fd-note" v-model="noteDraft" rows="2" maxlength="2000" class="fb-textarea"
                placeholder="置顶显示的结论性答复（列表页可见）。日常沟通请用下面的讨论串。" />
              <div class="flex justify-end">
                <button class="fb-chip" :disabled="busy || noteDraft === (fb.admin_note || '')" @click="saveNote">保存答复</button>
              </div>
            </div>
          </div>
          <div class="fd-console-row">
            <label class="fd-console-lbl" for="fd-merge">合并到</label>
            <div class="flex gap-1.5 items-center">
              <input id="fd-merge" v-model="mergeTo" placeholder="#编号" class="fb-input !flex-none w-28" />
              <button class="fb-chip" :disabled="busy || !mergeTo" @click="merge">标为重复</button>
            </div>
          </div>
        </section>

        <!-- 讨论串 -->
        <section class="fd-thread">
          <div class="fd-thread-head">
            <span>// THREAD</span>
            <span>{{ commentCount }} 条讨论</span>
          </div>

          <ol class="fd-timeline">
            <!-- 起点 -->
            <li class="fd-ev">
              <span class="fd-dot"></span>
              <span class="fd-ev-txt"><b>{{ fb.username || '已注销' }}</b> 发送了信号</span>
              <span class="fd-ev-at">{{ fmtAgo(fb.created_at) }}</span>
            </li>

            <template v-for="r in replies" :key="r.id">
              <!-- 状态变更 -->
              <li v-if="r.kind === 'status'" class="fd-ev">
                <span class="fd-dot fd-dot-status"></span>
                <span class="fd-ev-txt">
                  <b>{{ r.username || '管理员' }}</b> 将状态
                  <span class="fb-badge" :class="'fb-badge-' + r.meta?.from">{{ fbStatusLabel(r.meta?.from) }}</span>
                  →
                  <span class="fb-badge" :class="'fb-badge-' + r.meta?.to">{{ fbStatusLabel(r.meta?.to) }}</span>
                  <template v-if="r.meta?.target">
                    ，合并到 <NuxtLink :to="`/feedback/${r.meta.target}`" class="fb-link">#{{ r.meta.target }}</NuxtLink>
                  </template>
                </span>
                <span class="fd-ev-at">{{ fmtAgo(r.created_at) }}</span>
              </li>
              <!-- 合并进来 -->
              <li v-else-if="r.kind === 'merge'" class="fd-ev">
                <span class="fd-dot"></span>
                <span class="fd-ev-txt">
                  <b>{{ r.username || '管理员' }}</b> 合并了重复反馈
                  <NuxtLink :to="`/feedback/${r.meta?.source}`" class="fb-link">#{{ r.meta?.source }} {{ r.meta?.title }}</NuxtLink>
                </span>
                <span class="fd-ev-at">{{ fmtAgo(r.created_at) }}</span>
              </li>
              <!-- 回复 -->
              <li v-else class="fd-msg" :class="{ 'fd-msg-admin': r.user_role === 'admin', 'fd-msg-op': r.user_id === fb.user_id }">
                <span class="fd-dot fd-dot-msg"></span>
                <div class="fd-msg-box">
                  <div class="fd-msg-head">
                    <b>{{ r.username || '已注销' }}</b>
                    <span v-if="r.user_role === 'admin'" class="fd-role">管理员</span>
                    <span v-else-if="r.user_id === fb.user_id" class="fd-role fd-role-op">提交人</span>
                    <span class="fd-ev-at">{{ fmtAgo(r.created_at) }}</span>
                    <button v-if="canDeleteReply(r)" class="fd-act fd-act-danger ml-auto" @click="delReply(r)">删除</button>
                  </div>
                  <p class="fd-msg-txt">{{ r.content }}</p>
                </div>
              </li>
            </template>
          </ol>

          <!-- 被合并进来的列表 -->
          <div v-if="duplicates.length" class="fd-dups">
            <span class="fb-filter-lbl">MERGED</span>
            <NuxtLink v-for="d in duplicates" :key="d.id" :to="`/feedback/${d.id}`" class="fb-similar-item">#{{ d.id }} {{ d.title }}</NuxtLink>
          </div>

          <!-- 回复框 -->
          <div class="fd-compose">
            <div v-if="!isLoggedIn" class="fb-login-hint">
              <span class="fb-blink">▮</span> 需先 <NuxtLink to="/login" class="fb-link">登录</NuxtLink> 后参与讨论
            </div>
            <div v-else-if="closedForMe" class="fb-login-hint">该反馈已关闭，仅提交人和管理员可以继续补充</div>
            <div v-else-if="user?.banned_until" class="fb-login-hint">账号封禁中，暂时不能回复</div>
            <form v-else class="fb-form" @submit.prevent="sendReply">
              <textarea v-model="replyText" rows="3" maxlength="2000" class="fb-textarea"
                :placeholder="isAdmin ? '回复提交人（会显示「管理员」标记）' : '补充信息、复现步骤，或者说说你的看法'"
                @keydown.ctrl.enter="sendReply" @keydown.meta.enter="sendReply" />
              <div class="fb-form-foot">
                <span class="fb-hint">CTRL+ENTER 发送</span>
                <button type="submit" class="fb-send" :disabled="busy || !replyText.trim()">▸ 回复</button>
              </div>
            </form>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const { user, isLoggedIn, isAdmin, authHeaders, ready } = useAuth()
const api = useApi()
const toast = useToast()
const { confirmAction } = useConfirm()

const id = computed(() => Number(route.params.id))
const fb = ref<any>(null)
const replies = ref<any[]>([])
const dupOf = ref<any>(null)
const duplicates = ref<any[]>([])
const loading = ref(true)
const notFound = ref(false)
const busy = ref(false)

const editing = ref(false)
const draft = reactive({ title: '', content: '', category: 'feature' })
const noteDraft = ref('')
const mergeTo = ref('')
const replyText = ref('')

useHead(() => ({ title: fb.value ? `#${fb.value.id} ${fb.value.title} · 建议反馈` : '建议反馈 · 凯瑞甘生存2 Wiki' }))

const isOwner = computed(() => !!user.value && fb.value?.user_id === user.value.id)
const commentCount = computed(() => replies.value.filter(r => r.kind === 'comment').length)
const closedForMe = computed(() =>
  ['done', 'rejected', 'duplicate'].includes(fb.value?.status) && !isAdmin.value && !isOwner.value)

async function load() {
  if (!Number.isInteger(id.value) || id.value <= 0) { notFound.value = true; loading.value = false; return }
  try {
    const res = await $fetch<any>(`/api/feedback/${id.value}`, { headers: authHeaders.value })
    fb.value = res.feedback
    replies.value = res.replies
    dupOf.value = res.duplicateOf
    duplicates.value = res.duplicates
    noteDraft.value = res.feedback.admin_note || ''
  } catch (e: any) {
    if (e?.statusCode === 404 || e?.response?.status === 404) notFound.value = true
    else toast.err(errMsg(e, '加载失败'))
  } finally {
    loading.value = false
  }
}
watch(ready, (r) => { if (r) load() }, { immediate: true })
watch(id, () => { loading.value = true; load() })

async function toggleVote() {
  if (!isLoggedIn.value) return
  const res = await api<any>(`/api/feedback/${id.value}/vote`, { method: 'POST' })
  if (res) { fb.value.votes = res.votes; fb.value.voted = res.voted }
}

function startEdit() {
  draft.title = fb.value.title
  draft.content = fb.value.content
  draft.category = fb.value.category
  editing.value = true
}
async function saveEdit() {
  if (!draft.title.trim()) return toast.err('标题不能为空')
  busy.value = true
  const res = await api(`/api/feedback/${id.value}`, { method: 'PATCH', body: { ...draft } })
  busy.value = false
  if (!res) return
  Object.assign(fb.value, { title: draft.title.trim(), content: draft.content.trim(), category: draft.category })
  editing.value = false
  toast.ok('已保存')
}

async function remove() {
  const ok = isAdmin.value && !isOwner.value
    ? await confirmAction({ title: '删除这条反馈？', body: '讨论串和点赞会一并删除，不可恢复。', confirmText: '删除', danger: true })
    : await confirmAction({ title: '撤回这条反馈？', body: '撤回后不可恢复。', confirmText: '撤回', danger: true })
  if (!ok) return
  const res = await api(`/api/feedback/${id.value}`, { method: 'DELETE' })
  if (res) { toast.ok('已删除'); router.push('/feedback') }
}

async function setStatus(s: string) {
  if (s === fb.value.status) return
  busy.value = true
  const res = await api(`/api/feedback/${id.value}`, { method: 'PATCH', body: { status: s } })
  busy.value = false
  if (res) { toast.ok(`状态 → ${fbStatusLabel(s)}`); load() }
}
async function saveNote() {
  busy.value = true
  const res = await api(`/api/feedback/${id.value}`, { method: 'PATCH', body: { admin_note: noteDraft.value } })
  busy.value = false
  if (res) { fb.value.admin_note = noteDraft.value; toast.ok('答复已保存') }
}
async function merge() {
  const target = Number(String(mergeTo.value).replace('#', '').trim())
  if (!Number.isInteger(target) || target <= 0) return toast.err('请输入有效编号')
  busy.value = true
  const res = await api('/api/admin/feedback/batch', { method: 'POST', body: { action: 'merge', ids: [id.value], target } })
  busy.value = false
  if (res) { toast.ok(`已合并到 #${target}`); mergeTo.value = ''; load() }
}

async function sendReply() {
  const content = replyText.value.trim()
  if (!content || busy.value) return
  busy.value = true
  const res = await api(`/api/feedback/${id.value}/replies`, { method: 'POST', body: { content } })
  busy.value = false
  if (!res) return
  replyText.value = ''
  load()
}

function canDeleteReply(r: any) {
  return isAdmin.value || (!!user.value && r.user_id === user.value.id)
}
async function delReply(r: any) {
  if (!await confirmAction({ title: '删除这条回复？', confirmText: '删除', danger: true })) return
  const res = await api(`/api/feedback/${id.value}/replies/${r.id}`, { method: 'DELETE' })
  if (res) replies.value = replies.value.filter(x => x.id !== r.id)
}
</script>

<style scoped src="~/assets/css/feedback.css"></style>
<style scoped>
.fd-back { display: inline-block; margin-bottom: 1.2rem; font-family: 'JetBrains Mono', monospace; font-size: 0.75rem; color: #6b7280; }
.fd-back:hover { color: #2563eb; }
.dark .fd-back:hover { color: #60a5fa; }
.fd-dup {
  margin-bottom: 0.9rem; padding: 0.55rem 0.8rem; font-size: 0.82rem; color: #374151;
  background: rgba(217,119,6,0.07); border-left: 2px solid #d97706;
}
.dark .fd-dup { color: #e5e7eb; background: rgba(251,191,36,0.08); border-left-color: #fbbf24; }
.fd-main { padding: 1.25rem 1.35rem; }
.fd-main:hover { transform: none; }
.fd-main .fb-vote { align-self: flex-start; padding: 0.6rem 0; }
.fd-id { font-family: 'JetBrains Mono', monospace; font-size: 0.7rem; color: #9ca3af; }
.fd-title { font-size: 1.3rem; font-weight: 600; line-height: 1.35; color: #111827; margin: 0.35rem 0 0.6rem; word-break: break-word; }
.dark .fd-title { color: #f3f4f6; }
.fd-content { font-size: 0.9rem; }
.fd-act { font-family: 'JetBrains Mono', monospace; font-size: 0.7rem; color: #2563eb; }
.fd-act:hover { text-decoration: underline; }
.dark .fd-act { color: #60a5fa; }
.fd-act-danger { color: #dc2626; }
.dark .fd-act-danger { color: #f87171; }

/* 管理员控制台 */
.fd-console {
  margin-top: 0.9rem; padding: 0.9rem 1.1rem; border: 1px dashed #93c5fd; background: rgba(37,99,235,0.03);
  display: flex; flex-direction: column; gap: 0.7rem;
}
.dark .fd-console { border-color: #1e40af; background: rgba(96,165,250,0.04); }
.fd-console-head { font-family: 'JetBrains Mono', monospace; font-size: 0.66rem; letter-spacing: 0.16em; color: #2563eb; }
.dark .fd-console-head { color: #60a5fa; }
.fd-console-row { display: flex; gap: 0.75rem; align-items: flex-start; flex-wrap: wrap; }
.fd-console-lbl { width: 4.5rem; flex-shrink: 0; padding-top: 0.35rem; font-size: 0.75rem; color: #6b7280; }

/* 讨论串 */
.fd-thread { margin-top: 1.8rem; }
.fd-thread-head {
  display: flex; justify-content: space-between; padding-bottom: 0.5rem; margin-bottom: 0.9rem; border-bottom: 1px solid #e5e7eb;
  font-family: 'JetBrains Mono', monospace; font-size: 0.68rem; letter-spacing: 0.12em; color: #9ca3af;
}
.dark .fd-thread-head { border-color: #374151; }
.fd-timeline { position: relative; display: flex; flex-direction: column; gap: 0.75rem; padding-left: 1.4rem; }
.fd-timeline::before { content: ''; position: absolute; left: 0.32rem; top: 0.4rem; bottom: 0.4rem; width: 1px; background: #e5e7eb; }
.dark .fd-timeline::before { background: #374151; }
.fd-dot { position: absolute; left: -1.4rem; width: 0.68rem; height: 0.68rem; background: #fff; border: 1.5px solid #9ca3af; margin-top: 0.22rem; }
.dark .fd-dot { background: #111827; border-color: #6b7280; }
.fd-dot-status { border-color: #2563eb; background: #2563eb; }
.dark .fd-dot-status { border-color: #60a5fa; background: #60a5fa; }
.fd-dot-msg { margin-top: 0.75rem; }
.fd-ev, .fd-msg { position: relative; }
.fd-ev { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.4rem; font-size: 0.8rem; color: #6b7280; }
.dark .fd-ev { color: #9ca3af; }
.fd-ev-txt b, .fd-msg-head b { color: #374151; font-weight: 600; }
.dark .fd-ev-txt b, .dark .fd-msg-head b { color: #e5e7eb; }
.fd-ev-at { font-family: 'JetBrains Mono', monospace; font-size: 0.66rem; color: #9ca3af; }
.fd-msg-box { padding: 0.65rem 0.85rem; background: #fff; border: 1px solid #e5e7eb; }
.dark .fd-msg-box { background: #1f2937; border-color: #374151; }
.fd-msg-admin .fd-msg-box { border-left: 2px solid #2563eb; background: rgba(37,99,235,0.04); }
.dark .fd-msg-admin .fd-msg-box { border-left-color: #60a5fa; background: rgba(96,165,250,0.07); }
.fd-msg-admin .fd-dot { border-color: #2563eb; }
.fd-msg-head { display: flex; align-items: baseline; gap: 0.45rem; font-size: 0.8rem; margin-bottom: 0.3rem; }
.fd-role { font-family: 'JetBrains Mono', monospace; font-size: 0.6rem; padding: 0 5px; background: #2563eb; color: #fff; }
.dark .fd-role { background: #3b82f6; }
.fd-role-op { background: transparent; color: #6b7280; border: 1px solid currentColor; }
.dark .fd-role-op { background: transparent; color: #9ca3af; }
.fd-msg-txt { font-size: 0.86rem; line-height: 1.6; color: #374151; white-space: pre-wrap; word-break: break-word; }
.dark .fd-msg-txt { color: #d1d5db; }
.fd-dups { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.4rem 0.8rem; margin-top: 1rem; font-size: 0.78rem; }
.fd-compose { margin-top: 1.25rem; padding: 1rem; background: #fff; border: 1px solid #e5e7eb; border-left: 3px solid #2563eb; }
.dark .fd-compose { background: #1f2937; border-color: #374151; border-left-color: #60a5fa; }
</style>
