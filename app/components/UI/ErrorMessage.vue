<script setup lang="ts">
/** 錯誤頁與「找不到資料」的內容 */
defineProps<{ status: number; title: string; description: string }>();
</script>

<template>
  <div
    class="container mx-auto px-4 py-16 min-h-[60dvh] flex flex-col items-center justify-center gap-6 text-center"
  >
    <p class="text-7xl md:text-8xl font-semibold text-gold-700 dark:text-gold-300">{{ status }}</p>
    <div class="flex flex-col gap-2">
      <h1 class="text-2xl font-semibold text-highlighted">{{ title }}</h1>
      <p>{{ description }}</p>
    </div>
    <UButton to="/" icon="i-lucide-house" label="回到首頁" size="lg" />
  </div>
</template>
