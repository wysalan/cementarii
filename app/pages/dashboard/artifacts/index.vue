<script setup lang="ts">
import { storageConfig } from "@/site.config";

definePageMeta({ layout: "admin" });

type Item = {
  slug: string;
  name: string | null;
  minRarity: number;
  maxRarity: number;
  status: string;
  icon: string | null;
  releasedIn: string;
};

const { data, status, loading, refresh, filters, options, page, pageSize, reset, versionError } =
  useAdminList<Item>("artifacts");
const columns = [
  { key: "icon", label: "圖示" },
  { key: "name", label: "名稱" },
  { key: "maxRarity", label: "稀有度" },
  { key: "releasedIn", label: "版本" },
  { key: "status", label: "狀態" },
] as const;
</script>

<template>
  <AdminPanel title="聖遺物">
    <template #actions>
      <UButton
        to="/dashboard/artifacts/new"
        icon="i-lucide-plus"
        label="新增"
        color="primary"
        variant="solid"
      />
    </template>

    <div class="flex flex-col gap-4">
      <AdminFilters
        :filters="filters"
        :options="options"
        :version-error="versionError"
        placeholder="搜尋聖遺物名稱、slug 或遊戲 ID"
        @reset="reset"
      />
      <UAlert
        v-if="status === 'error' && !loading"
        title="無法載入聖遺物列表"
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
        :to="(c) => `/dashboard/artifacts/${c.slug}`"
      >
        <template #cell-icon="{ item }">
          <img
            v-if="item.icon"
            :src="`${storageConfig.baseUrl}/relic-icon/${item.icon}.webp`"
            alt=""
            class="size-10 rounded bg-elevated"
            loading="lazy"
          />
        </template>
        <template #cell-name="{ item }">
          {{ item.name }} <span class="text-muted text-xs">{{ item.slug }}</span>
        </template>
        <template #cell-maxRarity="{ item }">
          {{
            item.minRarity === item.maxRarity
              ? item.maxRarity
              : `${item.minRarity}–${item.maxRarity}`
          }}★
        </template>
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
