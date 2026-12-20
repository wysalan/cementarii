<script setup lang="ts">
import { storageConfig } from "@/site.config";
import { WEAPON_TYPES } from "#shared/admin/schemas";

definePageMeta({ layout: "admin" });

type Item = {
  slug: string;
  name: string | null;
  weaponType: string;
  rarity: number;
  status: string;
  icon: string;
  releasedIn: string;
};

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const q = ref(String(route.query.q ?? ""));
const weaponType = ref(String(route.query.category ?? "all"));
const status = ref(String(route.query.status ?? "all"));
const page = ref(Number(route.query.page ?? 1));
const PAGE_SIZE = 50;

// 篩選條件寫進網址，返回列表時保留
const query = computed(() => ({
  q: q.value || undefined,
  category: weaponType.value === "all" ? undefined : weaponType.value,
  status: status.value === "all" ? undefined : status.value,
  page: page.value > 1 ? page.value : undefined,
}));
watch(query, (v) => router.replace({ query: v }));
watch([q, weaponType, status], () => (page.value = 1));

// 打字停下 300ms 後才查詢
const debouncedQ = ref(q.value);
let timer: ReturnType<typeof setTimeout> | undefined;
watch(q, (v) => {
  clearTimeout(timer);
  timer = setTimeout(() => (debouncedQ.value = v), 300);
});
const adminFetch = useAdminApi();
const { data, status: loading } = useAsyncData(
  "admin-weapons",
  () =>
    adminFetch<{ items: Item[]; total: number }>("weapons", {
      query: { ...query.value, q: debouncedQ.value || undefined, pageSize: PAGE_SIZE },
    }),
  { watch: [debouncedQ, weaponType, status, page] },
);

const typeItems = [
  { label: "全部類型", value: "all" },
  ...WEAPON_TYPES.map((w) => ({ label: t(`weaponType.${w}`), value: w })),
];
const statusItems = [
  { label: "全部狀態", value: "all" },
  { label: "已發布", value: "published" },
  { label: "草稿", value: "draft" },
];
const columns = [
  { key: "icon", label: "圖示" },
  { key: "name", label: "名稱" },
  { key: "weaponType", label: "類型" },
  { key: "rarity", label: "稀有度" },
  { key: "releasedIn", label: "版本" },
  { key: "status", label: "狀態" },
] as const;
</script>

<template>
  <AdminPanel title="武器">
    <template #actions>
      <UButton
        to="/dashboard/weapons/new"
        icon="i-lucide-plus"
        label="新增"
        color="primary"
        variant="solid"
      />
    </template>

    <div class="flex flex-col gap-4">
      <div class="flex flex-col sm:flex-row gap-2">
        <UInput
          v-model="q"
          icon="i-lucide-search"
          placeholder="名稱、slug 或遊戲 ID"
          class="sm:w-64"
        />
        <USelect v-model="weaponType" :items="typeItems" class="sm:w-36" />
        <USelect v-model="status" :items="statusItems" class="sm:w-36" />
      </div>

      <AdminList
        v-model:page="page"
        :columns="[...columns]"
        :items="data?.items ?? []"
        :total="data?.total"
        :page-size="PAGE_SIZE"
        :loading="loading === 'pending'"
        :to="(c) => `/dashboard/weapons/${c.slug}`"
      >
        <template #cell-icon="{ item }">
          <img
            :src="`${storageConfig.baseUrl}/weapon-icon/${item.icon}.webp`"
            alt=""
            class="size-10 rounded bg-elevated"
            loading="lazy"
          />
        </template>
        <template #cell-name="{ item }">
          {{ item.name }} <span class="text-muted text-xs">{{ item.slug }}</span>
        </template>
        <template #cell-weaponType="{ item }">{{ t(`weaponType.${item.weaponType}`) }}</template>
        <template #cell-rarity="{ item }">{{ "★".repeat(item.rarity) }}</template>
        <template #cell-status="{ item }">
          <UBadge
            :label="item.status === 'published' ? '已發布' : '草稿'"
            :color="item.status === 'published' ? 'success' : 'neutral'"
            variant="subtle"
          />
        </template>
      </AdminList>
    </div>
  </AdminPanel>
</template>
