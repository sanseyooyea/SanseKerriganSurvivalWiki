<template>
  <div v-if="pages > 1" class="flex items-center justify-between gap-3 mt-3 font-mono text-xs text-gray-500 dark:text-gray-400">
    <span>共 {{ total.toLocaleString() }} 条 · 第 {{ page }}/{{ pages }} 页</span>
    <div class="flex gap-1.5">
      <button class="adm-btn adm-btn-sm" :disabled="page <= 1" @click="$emit('update:page', page - 1)">‹ 上一页</button>
      <button class="adm-btn adm-btn-sm" :disabled="page >= pages" @click="$emit('update:page', page + 1)">下一页 ›</button>
    </div>
  </div>
  <div v-else-if="total" class="mt-3 font-mono text-xs text-gray-400">共 {{ total.toLocaleString() }} 条</div>
</template>

<script setup lang="ts">
const props = defineProps<{ page: number; size: number; total: number }>()
defineEmits<{ 'update:page': [number] }>()
const pages = computed(() => Math.max(1, Math.ceil(props.total / props.size)))
</script>
