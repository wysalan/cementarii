<script setup lang="ts">
definePageMeta({ layout: "admin" });

type Item = {
  slug: string;
  name: string | null;
  weaponType: string;
  rarity: number;
  status: string;
  icon: string;
  updatedAt: string;
  releasedIn: string;
};

const { t } = useI18n();
const { data, status, loading, refresh, filters, options, page, pageSize, reset, versionError } =
  useAdminList<Item>("weapons");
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
        label="新增武器"
        color="primary"
        variant="solid"
      />
    </template>

    <div class="flex flex-col gap-4">
      <AdminFilters
        :filters="filters"
        :options="options"
        :version-error="versionError"
        placeholder="搜尋武器名稱、slug 或遊戲 ID"
        @reset="reset"
      />
      <UAlert
        v-if="status === 'error' && !loading"
        title="無法載入武器列表"
        color="error"
        :actions="[{ label: '重新載入', onClick: () => refresh() }]"
      />
      <AdminList
        v-else
        v-model:page="page"
        :columns="[...columns]"
        :items="data?.items ?? []"
        :total="data?.total"
        :page-size="pageSize"
        :loading="loading"
        :to="(c) => `/dashboard/weapons/${c.slug}`"
      >
        <template #cell-icon="{ item }">
          <AdminListIcon folder="weapon-icon" :icon="item.icon" :updated-at="item.updatedAt" />
        </template>
        <template #cell-name="{ item }">
          <span class="block font-semibold text-highlighted">{{ item.name || "未命名" }}</span
          ><span class="block font-normal text-muted text-xs mt-1">{{ item.slug }}</span>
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
