<script setup lang="ts">
import { storageConfig } from "@/site.config";
import { MATERIAL_CATEGORIES } from "#shared/admin/schemas";

definePageMeta({ layout: "admin" });

type Item = { id: number; name: string | null; category: string; rarity: number; icon: string };

const route = useRoute();
const router = useRouter();
const q = ref(String(route.query.q ?? ""));
const category = ref(String(route.query.category ?? "all"));
const page = ref(Number(route.query.page ?? 1));
const PAGE_SIZE = 50;

// 篩選條件寫進網址，返回列表時保留
const query = computed(() => ({
  q: q.value || undefined,
  category: category.value === "all" ? undefined : category.value,
  page: page.value > 1 ? page.value : undefined,
}));
watch(query, (v) => router.replace({ query: v }));
watch([q, category], () => (page.value = 1));

// 打字停下 300ms 後才查詢
const debouncedQ = ref(q.value);
let timer: ReturnType<typeof setTimeout> | undefined;
watch(q, (v) => {
  clearTimeout(timer);
  timer = setTimeout(() => (debouncedQ.value = v), 300);
});
const adminFetch = useAdminApi();
const { data, status } = useAsyncData(
  "admin-materials",
  () =>
    adminFetch<{ items: Item[]; total: number }>("materials", {
      query: { ...query.value, q: debouncedQ.value || undefined, pageSize: PAGE_SIZE },
    }),
  { watch: [debouncedQ, category, page] },
);

const categoryItems = [
  { label: "全部分類", value: "all" },
  ...Object.entries(MATERIAL_CATEGORIES).map(([value, label]) => ({ label, value })),
];
const columns = [
  { key: "icon", label: "圖示" },
  { key: "id", label: "ID" },
  { key: "name", label: "名稱" },
  { key: "category", label: "分類" },
  { key: "rarity", label: "稀有度" },
] as const;
</script>

<template>
  <AdminPanel title="素材">
    <template #actions>
      <UButton
        to="/dashboard/materials/new"
        icon="i-lucide-plus"
        label="新增"
        color="primary"
        variant="solid"
      />
    </template>

    <div class="flex flex-col gap-4">
      <div class="flex flex-col sm:flex-row gap-2">
        <UInput v-model="q" icon="i-lucide-search" placeholder="名稱或 ID" class="sm:w-64" />
        <USelect v-model="category" :items="categoryItems" class="sm:w-56" />
      </div>

      <AdminList
        v-model:page="page"
        :columns="[...columns]"
        :items="data?.items ?? []"
        :total="data?.total"
        :page-size="PAGE_SIZE"
        :loading="status === 'pending'"
        :to="(m) => `/dashboard/materials/${m.id}`"
      >
        <template #cell-icon="{ item }">
          <img
            :src="`${storageConfig.baseUrl}/item-icon/${item.icon}.webp`"
            alt=""
            class="size-10"
            loading="lazy"
          />
        </template>
        <template #cell-category="{ item }">
          {{
            MATERIAL_CATEGORIES[item.category as keyof typeof MATERIAL_CATEGORIES] ?? item.category
          }}
        </template>
        <template #cell-rarity="{ item }">{{ "★".repeat(item.rarity) }}</template>
      </AdminList>
    </div>
  </AdminPanel>
</template>
