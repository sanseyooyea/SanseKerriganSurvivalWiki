<template>
  <div class="fixed bottom-20 right-4 z-[60] flex flex-col gap-2 w-[min(22rem,calc(100vw-2rem))] pointer-events-none" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="t in toasts" :key="t.id" role="status"
        class="pointer-events-auto flex items-start gap-2.5 px-3.5 py-2.5 text-sm bg-white dark:bg-gray-800 border shadow-elevated toast-cut"
        :class="t.kind === 'err' ? 'border-kerrigan-200 dark:border-kerrigan-800' : 'border-surface-200 dark:border-gray-700'">
        <span class="font-mono text-xs mt-0.5 shrink-0"
          :class="t.kind === 'err' ? 'text-kerrigan-600 dark:text-kerrigan-500' : t.kind === 'ok' ? 'text-green-600 dark:text-green-400' : 'text-survivor-600 dark:text-survivor-400'">
          {{ t.kind === 'err' ? '!' : t.kind === 'ok' ? '✓' : '▸' }}
        </span>
        <span class="flex-1 text-gray-700 dark:text-gray-200 break-words">{{ t.text }}</span>
        <button @click="dismiss(t.id)" class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xs" aria-label="关闭">✕</button>
      </div>
    </TransitionGroup>
  </div>
</template>

<script setup lang="ts">
const { toasts, dismiss } = useToast()
</script>

<style scoped>
.toast-cut { clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 0 100%); }
.toast-enter-active, .toast-leave-active { transition: all 0.2s ease; }
.toast-enter-from { opacity: 0; transform: translateY(8px); }
.toast-leave-to { opacity: 0; transform: translateX(16px); }
@media (prefers-reduced-motion: reduce) {
  .toast-enter-active, .toast-leave-active { transition: none; }
}
</style>
