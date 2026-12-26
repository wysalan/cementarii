<script setup lang="ts">
/** 預覽頁上方的標籤：提醒顯示的是已儲存的內容，並連回編輯頁 */
defineProps<{ to: string }>();
</script>

<template>
  <div
    class="fixed top-20 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 whitespace-nowrap rounded-full bg-warning/90 text-inverted px-4 py-1.5 text-sm shadow-lg"
    title="顯示資料庫中目前儲存的內容，包含草稿；未儲存的修改不會出現"
  >
    <span>預覽<span class="hidden sm:inline">（已儲存的內容，包含草稿）</span></span>
    <NuxtLink :to="to" class="underline font-semibold">回到編輯</NuxtLink>
  </div>
</template>
