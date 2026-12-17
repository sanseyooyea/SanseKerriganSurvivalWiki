<template>
  <div class="max-w-3xl mx-auto">
    <!-- 头部 -->
    <header class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">KS2 录像上传器</h1>
      <p class="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
        在后台自动把你打的凯瑞甘生存2对局录像交给 Lucy 计分，同时可以一键在本站
        <NuxtLink to="/replays" class="text-survivor-600 dark:text-survivor-400 hover:underline">录像回放</NuxtLink>
        里查看。录像先传到本站（国内服务器，不需要梯子），再由本站排队转发给 Lucy。
      </p>
    </header>

    <!-- 下载 -->
    <section class="rounded-xl border border-surface-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5 shadow-card mb-8">
      <div v-if="rel?.download" class="flex flex-col sm:flex-row sm:items-center gap-4">
        <img src="/logo.png" alt="" class="w-14 h-14 rounded-xl shrink-0" />
        <div class="flex-1 min-w-0">
          <div class="flex items-baseline gap-2 flex-wrap">
            <h2 class="text-base font-semibold text-gray-900 dark:text-gray-100">Windows 版</h2>
            <span class="text-sm text-gray-500 dark:text-gray-400">v{{ rel.latest }}</span>
            <span v-if="rel.publishedAt" class="text-xs text-gray-400">· {{ rel.publishedAt }} 发布</span>
          </div>
          <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">
            {{ formatSize(rel.download.size) }} · 单文件免安装 · Windows 10 / 11
          </p>
        </div>
        <div class="flex flex-col items-stretch sm:items-end gap-1.5">
          <a :href="rel.download.url" :download="rel.download.name"
            class="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg text-sm font-medium bg-survivor-600 hover:bg-survivor-700 dark:bg-survivor-500 dark:hover:bg-survivor-600 text-white transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V4"/>
            </svg>
            下载
          </a>
          <a v-if="rel.github" :href="rel.github" target="_blank" rel="noopener"
            class="text-xs text-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">GitHub 备用下载</a>
        </div>
      </div>
      <div v-else-if="pending" class="text-sm text-gray-400">加载中…</div>
      <div v-else class="text-sm text-gray-500 dark:text-gray-400">上传器暂未发布，敬请期待。</div>

      <div v-if="rel?.notes" class="mt-4 pt-4 border-t border-surface-200 dark:border-gray-700">
        <div class="text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">本版更新</div>
        <p class="text-xs text-gray-500 dark:text-gray-400 whitespace-pre-line leading-relaxed">{{ rel.notes }}</p>
      </div>
      <details v-if="rel?.download" class="mt-3 text-xs text-gray-400">
        <summary class="cursor-pointer hover:text-gray-600 dark:hover:text-gray-300">校验文件（SHA-256）</summary>
        <code class="block mt-1.5 break-all select-all text-gray-500 dark:text-gray-400">{{ rel.download.sha256 }}</code>
        <p class="mt-1">在 PowerShell 里运行 <code>Get-FileHash 文件名</code>，结果一致说明文件完整、未被篡改。</p>
      </details>
    </section>

    <!-- 特点 -->
    <section class="mb-8">
      <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-3">和旧版上传器相比</h2>
      <div class="grid gap-3 sm:grid-cols-2">
        <div v-for="f in FEATURES" :key="f.title"
          class="rounded-xl border border-surface-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
          <div class="text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">{{ f.title }}</div>
          <p class="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{{ f.text }}</p>
        </div>
      </div>
    </section>

    <!-- 使用步骤 -->
    <section class="mb-8">
      <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-3">使用步骤</h2>
      <ol class="space-y-3">
        <li v-for="(s, i) in STEPS" :key="i" class="flex gap-3">
          <span class="shrink-0 w-6 h-6 rounded-full bg-survivor-50 dark:bg-gray-700 text-survivor-600 dark:text-gray-100 text-xs font-semibold flex items-center justify-center">{{ i + 1 }}</span>
          <div class="text-sm text-gray-700 dark:text-gray-300 leading-relaxed pt-0.5">
            <span class="font-medium">{{ s.title }}</span>
            <span class="text-gray-500 dark:text-gray-400">　{{ s.text }}</span>
          </div>
        </li>
      </ol>
      <p class="mt-3 text-xs text-gray-400">
        还没有本站账号？<NuxtLink to="/login" class="text-survivor-600 dark:text-survivor-400 hover:underline">去注册</NuxtLink>，
        上传器里用同一个用户名和密码登录。
      </p>
    </section>

    <!-- 规则 -->
    <section class="mb-8">
      <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-3">哪些录像会上传</h2>
      <p class="text-sm text-gray-500 dark:text-gray-400 mb-3 leading-relaxed">
        上传前会在本机读取录像，按 Lucy 的计分规则检查，不符合的直接跳过并写明原因，不会再把别的地图或无效对局传上去：
      </p>
      <ul class="text-sm text-gray-700 dark:text-gray-300 space-y-1.5 list-disc pl-5">
        <li>地图是凯瑞甘生存2（含中文版「凯瑞甘生存2 最新版」）</li>
        <li>匹配或预组队模式的对局</li>
        <li>对局至少 60 游戏秒，开局就退的不传</li>
        <li>录像统计版本足够新（过旧版本的地图 Lucy 不再计分）</li>
        <li>文件不超过 3MB</li>
      </ul>
      <p class="mt-3 text-xs text-gray-400 leading-relaxed">
        默认只自动上传最近 3 天的对局，更早的录像列在「历史录像」里，需要时手动勾选上传。
        同一局其他玩家已经传过的，不会重复上传。
      </p>
    </section>

    <!-- 常见问题 -->
    <section class="mb-8">
      <h2 class="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-3">常见问题</h2>
      <div class="space-y-2">
        <details v-for="q in FAQ" :key="q.q"
          class="group rounded-lg border border-surface-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-4 py-3">
          <summary class="cursor-pointer text-sm font-medium text-gray-800 dark:text-gray-200 list-none flex items-center justify-between gap-2">
            {{ q.q }}
            <svg class="w-3.5 h-3.5 shrink-0 text-gray-400 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7"/>
            </svg>
          </summary>
          <p class="mt-2 text-sm text-gray-500 dark:text-gray-400 leading-relaxed whitespace-pre-line">{{ q.a }}</p>
        </details>
      </div>
      <p class="mt-4 text-xs text-gray-400">
        上传的录像在本站如何保存、能否用于研究，见
        <NuxtLink to="/uploader/privacy" class="text-survivor-600 dark:text-survivor-400 hover:underline">《录像研究数据留存声明》</NuxtLink>。
      </p>
    </section>
  </div>
</template>

<script setup lang="ts">
interface Release {
  latest: string
  min: string
  notes: string
  publishedAt: string
  github: string
  download: { url: string; name: string; size: number; sha256: string } | null
}

const { data: rel, pending } = await useFetch<Release>('/api/uploader/version')

function formatSize(n: number) {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`
}

const FEATURES = [
  { title: '只传该传的录像', text: '本机先按 Lucy 的规则检查地图、模式、时长和版本，别的地图和无效对局不会再被传上去，跳过的都写明原因。' },
  { title: '更快', text: '录像传到国内服务器，几个同时上传；之后由服务器排队转发给 Lucy，失败自动重试，不用一直开着等。' },
  { title: '省心', text: '自动找到录像文件夹，开机自启、托盘常驻，打完一局自动上传。每个录像的状态一目了然。' },
  { title: '能看回放', text: '传过的录像一键在本站录像回放里打开，查看英雄走位、交战和时间轴；也可以设置成上传后自动生成。' },
]

const STEPS = [
  { title: '下载并运行', text: '下载后直接双击运行，不需要安装。可以放在桌面或任意文件夹。' },
  { title: '登录本站账号', text: '用 wiki 的用户名和密码登录。密码不会保存在电脑上。' },
  { title: '确认录像文件夹', text: '一般会自动找到「文档\\StarCraft II\\Accounts」；没找到的话在设置里填写或浏览选择。' },
  { title: '照常打游戏', text: '新录像会自动检查并上传，关掉窗口后在托盘继续运行。' },
]

const FAQ = [
  {
    q: '运行时提示「Windows 已保护你的电脑」',
    a: '这是 Windows SmartScreen 对没有购买代码签名证书的程序的统一提示。点「更多信息」→「仍要运行」即可。\n担心文件被篡改的话，可以用上面的 SHA-256 校验一下。',
  },
  {
    q: '需要开梯子吗？',
    a: '不需要。上传器只连本站（国内服务器），由本站转发给 Lucy。只有本站暂时连不上时，上传器才会直接发给 Lucy 的中转站，这和旧版上传器的方式一样，一般也不需要梯子。',
  },
  {
    q: '「已送达 Lucy」是不是就计分了？',
    a: '「已送达」表示 Lucy 的中转站已经收下录像。Lucy 是否最终计分，会在 Discord 里用表情回应，上传器看不到这一步。',
  },
  {
    q: '上传器传的录像，为什么在录像回放里看不到？',
    a: '上传器默认只把录像交给 Lucy，不会公开到本站。想看回放，在上传器里对那一局点「wiki 分析」；\n也可以在设置里打开「上传后自动生成 wiki 回放」，之后上传的录像会在服务器空闲时自动生成回放（公开可见，可能要等一会儿）。',
  },
  {
    q: '找不到录像文件夹',
    a: '打开上传器右上角的设置，在「录像文件夹」里填写星际争霸 II 的 Accounts 文件夹路径，或点「浏览…」选择。\n文档放在其他盘或 OneDrive 里的，常见于这一情况。',
  },
  {
    q: '还要开着旧版上传器吗？',
    a: '不需要，建议关掉旧版并取消它的开机启动，避免同一份录像被两边重复上传。',
  },
  {
    q: '账号和隐私安全吗？',
    a: '上传器只读取 Accounts 下各账号 Replays\\Multiplayer 文件夹里的录像，不读取其他文件。\n密码只在登录时使用一次，之后用登录令牌，令牌经 Windows 加密保存在本机。',
  },
  {
    q: '上传的录像会被拿去做研究吗？',
    a: '默认不会。第一次登录时上传器会询问你是否同意本站留存录像用于研究（经济点位统计、模型训练等），默认不同意。\n同意后，之后上传的录像会被长期保存一份，原始录像不公开；随时可以在设置里撤回，撤回后由你同意留存的录像会被删除。详见页面底部的声明。',
  },
]

useHead({
  title: '录像上传器 · 凯瑞甘生存2 Wiki',
  meta: [
    { name: 'description', content: 'KS2 录像上传器：自动检查并上传凯瑞甘生存2对局录像给 Lucy 计分，国内服务器中转，不需要梯子。' },
  ],
})
</script>
