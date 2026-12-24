<script setup lang="ts">
/** 後台頁面的外框：標題列（手機上有開啟側邊欄的按鈕）與可捲動的內容 */
defineProps<{ title: string }>();
</script>

<template>
  <UDashboardPanel class="admin-page" :ui="{ body: 'bg-muted/40 sm:p-6 lg:p-8' }">
    <template #header>
      <UDashboardNavbar :title="title">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
        <template #trailing>
          <slot name="trailing" />
        </template>
        <template #right>
          <slot name="actions" /><UColorModeButton
            class="shrink-0"
            variant="ghost"
            aria-label="切換深淺色模式"
            title="切換深淺色模式"
          />
        </template>
      </UDashboardNavbar>
      <slot name="toolbar" />
    </template>

    <template #body>
      <div class="w-full max-w-7xl mx-auto min-w-0 flex flex-col gap-6"><slot /></div>
    </template>
  </UDashboardPanel>
</template>
