<script setup lang="ts">
import { storageConfig } from "@/site.config";

definePageMeta({ layout: "admin" });

type Item = {
  slug: string;
  name: string | null;
  element: string | null;
  weaponType: string;
  rarity: number;
  status: string;
  icon: string;
  releasedIn: string;
};

const { t } = useI18n();
const { data, status, loading, refresh, filters, options, page, pageSize, reset, versionError } =
  useAdminList<Item>("characters");
const columns = [
  { key: "icon", label: "頭像" },
  { key: "name", label: "名稱" },
  { key: "element", label: "元素" },
  { key: "weaponType", label: "武器" },
  { key: "rarity", label: "稀有度" },
  { key: "releasedIn", label: "版本" },
  { key: "status", label: "狀態" },
] as const;
</script>

<template>
  <AdminPanel title="角色">
    <template #actions>
      <UButton
        to="/dashboard/characters/new"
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
        placeholder="搜尋角色名稱、slug 或遊戲 ID"
        @reset="reset"
      />
      <UAlert
        v-if="status === 'error' && !loading"
        title="無法載入角色列表"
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
        :to="(c) => `/dashboard/characters/${c.slug}`"
      >
        <template #cell-icon="{ item }">
          <img
            :src="`${storageConfig.baseUrl}/avatar-icon/${item.icon}.webp`"
            alt=""
            class="size-10 rounded-full bg-elevated"
            loading="lazy"
          />
        </template>
        <template #cell-name="{ item }">
          {{ item.name }} <span class="text-muted text-xs">{{ item.slug }}</span>
        </template>
        <template #cell-element="{ item }">
          {{ item.element ? t(`element.${item.element}`) : "—" }}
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
