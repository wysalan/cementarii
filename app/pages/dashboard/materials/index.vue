<script setup lang="ts">
import { storageConfig } from "@/site.config";
import { MATERIAL_CATEGORIES } from "#shared/admin/schemas";

definePageMeta({ layout: "admin" });

type Item = {
  id: number;
  name: string | null;
  category: string;
  rarity: number;
  icon: string;
  releasedIn: string | null;
};

const { data, status, loading, refresh, filters, options, page, pageSize, reset, versionError } =
  useAdminList<Item>("materials");
const columns = [
  { key: "icon", label: "圖示" },
  { key: "id", label: "ID" },
  { key: "name", label: "名稱" },
  { key: "category", label: "分類" },
  { key: "rarity", label: "稀有度" },
  { key: "releasedIn", label: "版本" },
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
      <AdminFilters
        :filters="filters"
        :options="options"
        :version-error="versionError"
        placeholder="搜尋素材名稱或 ID"
        @reset="reset"
      />
      <UAlert
        v-if="status === 'error' && !loading"
        title="無法載入素材列表"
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
        <template #cell-releasedIn="{ item }">{{ item.releasedIn ?? "未設定" }}</template>
        <template #cell-rarity="{ item }">{{ "★".repeat(item.rarity) }}</template>
      </AdminList>
    </div>
  </AdminPanel>
</template>
