<template>
  <Teleport to="body">
    <Transition name="ac">
      <div v-if="req" class="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
        @click.self="close(false)" @keydown.esc="close(false)">
        <div ref="box" role="alertdialog" aria-modal="true" :aria-label="req.title" tabindex="-1"
          class="ac-box w-full max-w-md bg-white dark:bg-gray-800 border border-surface-200 dark:border-gray-700 shadow-elevated p-5 outline-none">
          <div class="adm-kicker" :class="req.danger ? '!text-kerrigan-600 dark:!text-kerrigan-500' : ''">
            // {{ req.danger ? 'CONFIRM · DESTRUCTIVE' : 'CONFIRM' }}
          </div>
          <h3 class="mt-1.5 text-base font-semibold text-gray-900 dark:text-gray-100">{{ req.title }}</h3>
          <p v-if="req.body" class="mt-2 text-sm text-gray-600 dark:text-gray-300 whitespace-pre-line">{{ req.body }}</p>
          <div v-if="req.typeToConfirm" class="mt-3">
            <label class="text-xs text-gray-500 dark:text-gray-400">
              输入 <span class="font-mono text-gray-800 dark:text-gray-200">{{ req.typeToConfirm }}</span> 以确认
            </label>
            <input v-model="typed" class="adm-input w-full mt-1" @keydown.enter="canOk && close(true)" />
          </div>
          <div class="mt-5 flex justify-end gap-2">
            <button class="adm-btn" @click="close(false)">取消</button>
            <button class="adm-btn" :class="req.danger ? 'adm-btn-danger' : 'adm-btn-primary'" :disabled="!canOk"
              @click="close(true)">{{ req.confirmText || '确认' }}</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
const { req, close } = useConfirm()
const typed = ref('')
const box = ref<HTMLElement | null>(null)
const canOk = computed(() => !req.value?.typeToConfirm || typed.value.trim() === req.value.typeToConfirm)
watch(req, (r) => {
  typed.value = ''
  if (r) nextTick(() => (box.value?.querySelector('input') as HTMLElement | null ?? box.value)?.focus())
})
</script>

<style scoped>
.ac-box { clip-path: polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 0 100%); }
.ac-enter-active, .ac-leave-active { transition: opacity 0.15s ease; }
.ac-enter-from, .ac-leave-to { opacity: 0; }
</style>
