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
        <UNavigationMenu :collapsed="collapsed" :items="links" orientation="vertical" />
      </template>

      <template #footer="{ collapsed }">
        <UButton
          to="/"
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
