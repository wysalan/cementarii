<script setup lang="ts">
import type { InternalApi } from "nitropack/types";

definePageMeta({ layout: "admin" });

const adminFetch = useAdminApi();
const { data, status, refresh } = useAsyncData("admin-dashboard", () =>
  adminFetch<InternalApi["/api/dashboard/dashboard"]["get"]>("dashboard"),
);
type Item = { slug: string; name: string | null; details?: string[] };
function group(label: string, entity: string, items: Item[] = []) {
  return {
    label,
    items: items.map((item) => ({
      ...item,
      to: `/dashboard/${entity}/${encodeURIComponent(item.slug)}`,
    })),
  };
}
const sections = computed(() => [
  {
    label: "草稿",
    groups: [
      group("角色", "characters", data.value?.drafts.characters),
      group("武器", "weapons", data.value?.drafts.weapons),
      group("聖遺物", "artifacts", data.value?.drafts.artifacts),
    ],
  },
  {
    label: "缺少資料",
    groups: [
      group("戰技或爆發引言", "characters", data.value?.missing.quotes),
      group(
        "素材取得方式",
        "materials",
        data.value?.missing.materials.map((m) => ({ slug: String(m.id), name: m.name })),
      ),
      group("無法對應的名詞", "characters", data.value?.missing.links),
    ],
  },
]);
</script>

<template>
  <AdminPanel title="待處理事項">
    <template #actions>
      <UButton
        label="重新整理"
        icon="i-lucide-refresh-cw"
        :loading="status === 'pending'"
        @click="refresh()"
      />
    </template>
    <p v-if="status === 'pending'" class="text-muted" role="status">載入中…</p>
    <UAlert v-else-if="status === 'error'" color="error" title="無法載入待處理事項，請重試" />
    <template v-else>
      <section v-for="section in sections" :key="section.label">
        <h2 class="mb-3 font-semibold text-highlighted">{{ section.label }}</h2>
        <div class="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <UCard v-for="g in section.groups" :key="g.label" class="min-w-0">
            <template #header>
              <div class="flex items-center justify-between gap-2">
                <span class="font-medium">{{ g.label }}</span>
                <UBadge :label="String(g.items.length)" variant="subtle" />
              </div>
            </template>
            <p v-if="!g.items.length" class="text-muted text-sm">沒有待處理項目</p>
            <ul v-else class="divide-y divide-default text-sm max-h-80 overflow-y-auto">
              <li v-for="d in g.items" :key="d.slug">
                <NuxtLink :to="d.to" class="block py-3 break-words hover:text-primary">
                  {{ d.name || d.slug }}
                  <span v-if="d.details" class="block text-muted text-xs mt-1">{{
                    d.details.join("、")
                  }}</span>
                </NuxtLink>
              </li>
            </ul>
          </UCard>
        </div>
      </section>
    </template>
  </AdminPanel>
</template>
