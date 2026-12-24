<script setup lang="ts">
import type { NavigationMenuItem } from "@nuxt/ui";

const links: NavigationMenuItem[] = [
  { label: "首頁", icon: "i-lucide-layout-dashboard", to: "/dashboard", exact: true },
  { label: "角色", icon: "i-lucide-users", to: "/dashboard/characters" },
  { label: "武器", icon: "i-lucide-sword", to: "/dashboard/weapons" },
  { label: "聖遺物", icon: "i-lucide-flower", to: "/dashboard/artifacts" },
  { label: "素材", icon: "i-lucide-gem", to: "/dashboard/materials" },
  { label: "遊戲版本", icon: "i-lucide-tag", to: "/dashboard/versions" },
  { label: "版本匯入", icon: "i-lucide-import", to: "/dashboard/changelog" },
  { label: "修改紀錄", icon: "i-lucide-history", to: "/dashboard/audit" },
];

useHead({ title: "Cementarii 後台", meta: [{ name: "robots", content: "noindex" }] });
</script>

<template>
  <UDashboardGroup unit="rem" storage="local">
    <UDashboardSidebar
      collapsible
      resizable
      mode="drawer"
      :ui="{ footer: 'border-t border-default' }"
    >
      <template #header="{ collapsed }">
        <NuxtLink to="/dashboard" class="font-semibold text-highlighted truncate">
          {{ collapsed ? "後台" : "Cementarii 後台" }}
        </NuxtLink>
      </template>

      <template #default="{ collapsed }">
        <UNavigationMenu
          :ui="{ list: 'space-y-1', link: 'py-3 px-3' }"
          :collapsed="collapsed"
          :items="links"
          orientation="vertical"
        />
      </template>

      <template #footer="{ collapsed }">
        <UButton
          to="/"
          aria-label="回到前台"
          icon="i-lucide-external-link"
          :label="collapsed ? undefined : '回到前台'"
          variant="ghost"
          block
          :square="collapsed"
        />
      </template>
    </UDashboardSidebar>

    <slot />
  </UDashboardGroup>
</template>

<style>
:root:not(.dark) .admin-page {
  --ui-primary: var(--color-gold-700);
  --ui-text-dimmed: var(--color-navy-500);
}
.admin-page :where([data-slot="body"]) {
  scroll-padding-block: 1rem 6rem;
}
.admin-page input[type="number"] {
  appearance: textfield;
  -moz-appearance: textfield;
}
.admin-page input[type="number"]::-webkit-inner-spin-button,
.admin-page input[type="number"]::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.admin-form :where([data-slot="root"], [data-slot="container"], .grid > *, fieldset) {
  min-width: 0;
}
.admin-form :where(input, textarea, button[role="combobox"]) {
  min-height: 2.5rem;
}
.admin-form :where(summary) {
  line-height: 1.6;
}
.admin-form :where(th, td) {
  padding-block: 0.4rem;
}
.admin-form :where([data-slot="help"]) {
  line-height: 1.6;
}
/* 編輯頁的通知要避開底部儲存列。 */
@media (max-width: 767px) {
  body:has(.admin-save-bar) ol[data-slot="viewport"][data-expanded] {
    bottom: calc(5rem + env(safe-area-inset-bottom));
  }
}
@media (max-width: 639px) {
  .admin-page :where(input, textarea, button[role="combobox"]) {
    font-size: 1rem;
  }
  .admin-form :where(input[type="date"], input[type="datetime-local"]) {
    min-width: 0;
    max-width: 100%;
  }
}
</style>
