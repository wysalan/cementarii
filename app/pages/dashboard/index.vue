<script setup lang="ts">
definePageMeta({ layout: "admin" });

type Draft = { slug: string; name: string | null; updatedAt: string };
const adminFetch = useAdminApi();
const { data, status } = useAsyncData("admin-dashboard", () =>
  adminFetch<{ drafts: Record<"characters" | "weapons" | "artifacts", Draft[]> }>("dashboard"),
);

const groups = computed(() => [
  { label: "角色", items: data.value?.drafts.characters ?? [] },
  { label: "武器", items: data.value?.drafts.weapons ?? [] },
  { label: "聖遺物", items: data.value?.drafts.artifacts ?? [] },
]);
</script>

<template>
  <AdminPanel title="待處理事項">
    <p v-if="status === 'pending'" class="text-muted">載入中…</p>
    <div v-else class="grid gap-4 md:grid-cols-3">
      <UCard v-for="g in groups" :key="g.label">
        <template #header>
          <div class="flex items-center justify-between">
            <span class="font-semibold">{{ g.label }}草稿</span>
            <UBadge :label="String(g.items.length)" variant="subtle" />
          </div>
        </template>
        <p v-if="!g.items.length" class="text-muted text-sm">沒有草稿</p>
        <ul v-else class="flex flex-col gap-1 text-sm">
          <li v-for="d in g.items" :key="d.slug">{{ d.name ?? d.slug }}</li>
        </ul>
      </UCard>
    </div>
  </AdminPanel>
</template>
