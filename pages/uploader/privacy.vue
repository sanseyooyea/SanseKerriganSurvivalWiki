<template>
  <article class="max-w-3xl mx-auto">
    <header class="mb-6">
      <NuxtLink to="/uploader" class="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">← KS2 录像上传器</NuxtLink>
      <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-2 mb-2">录像研究数据留存声明</h1>
      <p class="text-xs text-gray-400">第 {{ VERSION }} 版 · {{ EFFECTIVE }} 起生效</p>
    </header>

    <div class="flex items-start gap-2.5 mb-8 p-3.5 rounded-lg bg-survivor-50 dark:bg-gray-800 border border-survivor-100 dark:border-gray-700">
      <svg class="w-5 h-5 shrink-0 mt-0.5 text-survivor-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
      </svg>
      <p class="text-sm text-survivor-800 dark:text-gray-200 leading-relaxed">
        <b>简单说：</b>研究留存完全自愿，<b>默认不留存</b>。你在上传器里勾选同意后，之后上传的录像会被本站长期保存一份，
        用于经济点位等对局研究和模型训练；原始录像不会公开。随时可以撤回，撤回后由你同意留存的录像会被删除。
        同不同意都不影响上传给 Lucy、生成回放等任何功能。
      </p>
    </div>

    <div class="prose-block">
      <section>
        <h2>一、适用范围</h2>
        <p>
          本声明只适用于通过「KS2 录像上传器」上传到凯瑞甘生存2 Wiki（wiki.ks2.top，以下称「本站」）的录像。
          在网页「录像回放」里直接上传的录像，按该页面的说明公开展示，不在本声明范围内。
        </p>
      </section>

      <section>
        <h2>二、不同意时，本站会保存什么</h2>
        <p>上传器把录像传到本站，是为了转发给 Lucy 计分，以及在你需要时生成回放。为此：</p>
        <ul>
          <li>服务器会<b>临时</b>保存录像文件：送达 Lucy 后 7 天自动删除，未通过校验的 1 天后删除。</li>
          <li>为了查重（同一局不重复上传），本站会保留每次上传的记录：录像的校验值、文件名、大小、对局时间、上传账号、转发状态，以及地图名、时长等校验结果。这些记录不包含录像内容本身。</li>
          <li>你点「wiki 分析」或打开「上传后自动生成 wiki 回放」的录像，会按录像回放页的规则公开展示。</li>
        </ul>
        <p>不同意研究留存时，你上传的录像<b>不会</b>被用于任何研究，也不会被复制到维护者的电脑上。</p>
      </section>

      <section>
        <h2>三、同意后，本站会多做什么</h2>
        <ul>
          <li>你同意<b>之后</b>通过上传器上传的每一局，本站会另外长期保存一份录像文件，并记录「这一局由你同意留存」。同意之前上传的录像不会被追溯留存。</li>
          <li>留存的录像会被下载到本站维护者的个人电脑上，用于下面第五条所说的研究。</li>
        </ul>
      </section>

      <section>
        <h2>四、录像里包含哪些信息</h2>
        <p>
          星际争霸 II 录像是对局的完整记录，包含：同局<b>所有</b>玩家的游戏名和 Battle.net 账号编号、所在服务器区域、
          选择的英雄、全部操作和单位位置、对局时间，以及游戏内的聊天内容。
        </p>
        <p>
          也就是说，录像里同时有同局其他玩家的信息。同局中只要有一位玩家同意，这一局就会被留存。
          我们只按第五条的方式使用这些录像，不会以识别、追踪或评价任何具体玩家为目的。
        </p>
      </section>

      <section>
        <h2>五、用途</h2>
        <ul>
          <li>
            <b>经济点位研究</b>：从录像中提取地图、英雄、经济建筑的位置和建造时间、玩家 MMR 和服务器区域，
            统计常见与非常规的经济点位，并训练深度学习模型预测合适的经济点位。提取出的数据<b>不包含</b>玩家名和账号编号。
          </li>
          <li>
            模型训练可能在 Google Colab、Kaggle 等云端平台上进行。上传到这些平台的只是上面所说的提取后数据，<b>不包含原始录像</b>。
          </li>
          <li><b>其他对局统计</b>：如英雄表现、平衡性等分析。</li>
          <li>研究结果可能以汇总统计、模型、可视化等形式在本站发布，其中不包含能识别到具体玩家的信息。</li>
        </ul>
      </section>

      <section>
        <h2>六、我们不会做的事</h2>
        <ul>
          <li>不公开原始录像，不出售，不提供给第三方（第五条所说的云端训练平台只会收到提取后的数据）。</li>
          <li>不用于识别、追踪或评价具体玩家。</li>
          <li>不会因为你不同意或撤回同意，而限制上传、转发 Lucy、生成回放等任何功能。</li>
        </ul>
      </section>

      <section>
        <h2>七、保存期限与撤回</h2>
        <ul>
          <li>同意后，留存的录像会长期保存，直到你撤回同意。</li>
          <li>你可以随时在上传器「设置 → 研究数据」里取消勾选。撤回后：
            <ul>
              <li>本站服务器上「由你同意留存」的记录<b>立即</b>删除；同一局如果没有其他玩家也同意留存，录像文件随即删除。</li>
              <li>维护者电脑上的录像副本，以及从中提取的数据，会在下一次同步时删除。</li>
              <li>撤回之前已经完成的汇总统计和训练好的模型，不会因此重新计算。</li>
            </ul>
          </li>
          <li>撤回只影响今后的留存和已留存的录像，不影响上传器的其他功能。之后想重新同意，也可以再次勾选（只对重新同意之后上传的录像生效）。</li>
        </ul>
      </section>

      <section>
        <h2>八、声明的变更</h2>
        <p>
          本声明有实质变化时，版本号会增加，上传器会请你重新阅读并选择。在你同意新版声明之前，新上传的录像不会被留存；
          此前按旧版声明留存的录像，继续按旧版声明的方式使用，你也可以随时撤回。
        </p>
      </section>

      <section>
        <h2>九、联系我们</h2>
        <p>
          对本声明有疑问、想确认自己有哪些录像被留存，或希望删除全部数据（包括注销账号），
          请通过<NuxtLink to="/feedback">建议反馈</NuxtLink>联系我们。
        </p>
      </section>
    </div>
  </article>
</template>

<script setup lang="ts">
// 与 server/utils/research.ts 的 RESEARCH_TERMS_VERSION 保持一致；改声明实质内容时两边一起加 1
const VERSION = 1
const EFFECTIVE = '2026-12-17'

useHead({
  title: '录像研究数据留存声明 · 凯瑞甘生存2 Wiki',
  meta: [
    { name: 'description', content: 'KS2 录像上传器研究数据留存声明：默认不留存，自愿同意后留存录像用于经济点位研究与模型训练，可随时撤回。' },
  ],
})
</script>

<style scoped>
.prose-block { color: rgb(55 65 81); font-size: 0.9rem; line-height: 1.8; }
.dark .prose-block { color: rgb(209 213 219); }
.prose-block section { margin-bottom: 1.75rem; }
.prose-block h2 { font-size: 1.05rem; font-weight: 600; margin-bottom: 0.5rem; color: rgb(17 24 39); }
.dark .prose-block h2 { color: rgb(243 244 246); }
.prose-block p { margin-bottom: 0.5rem; }
.prose-block ul { list-style: disc; padding-left: 1.25rem; margin-bottom: 0.5rem; }
.prose-block ul ul { list-style: circle; margin-top: 0.25rem; }
.prose-block li { margin-bottom: 0.3rem; }
.prose-block a { color: rgb(37 99 235); }
.dark .prose-block a { color: rgb(96 165 250); }
.prose-block a:hover { text-decoration: underline; }
</style>
