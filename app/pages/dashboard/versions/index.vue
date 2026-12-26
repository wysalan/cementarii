<script setup lang="ts">
definePageMeta({ layout: "admin" });

const labels = {
  characters: "新角色",
  weapons: "新武器",
  artifacts: "新聖遺物",
  materials: "新素材",
  outfits: "新衣裝",
  enhanced: "角色強化",
  banners: "祈願卡池",
};
type Counts = Record<keyof typeof labels, number>;
type Item = { version: string; releasedOn: string | null; counts: Counts };
function summary(counts: Counts) {
  return (Object.keys(labels) as (keyof Counts)[])
    .filter((key) => counts[key] > 0)
    .map((key) => ({ label: labels[key], count: counts[key] }));
}
const { data, status, loading, refresh, filters, options, page, pageSize, reset, versionError } =
  useAdminList<Item>("versions");
const columns = [
  { key: "version", label: "版本" },
  { key: "releasedOn", label: "更新日期" },
  { key: "counts", label: "版本新內容" },
] as const;
</script>

<template>
  <AdminPanel title="遊戲版本">
    <template #actions>
      <UButton
        to="/dashboard/changelog"
        icon="i-lucide-import"
        label="版本匯入"
        variant="outline"
      />
      <UButton
        to="/dashboard/versions/new"
        icon="i-lucide-plus"
        label="新增版本"
        color="primary"
        variant="solid"
      />
    </template>
    <AdminFilters
      :filters="filters"
      :options="options"
      :version-error="versionError"
      placeholder="搜尋版本號，例如 6.4"
      @reset="reset"
    />
    <UAlert
      v-if="status === 'error' && !loading"
      title="無法載入版本列表"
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
      :to="(v) => `/dashboard/versions/${encodeURIComponent(v.version)}`"
    >
      <template #cell-counts="{ item }">
        <span class="flex flex-wrap items-center gap-2">
          <UBadge
            v-for="entry in summary(item.counts)"
            :key="entry.label"
            color="neutral"
            variant="subtle"
          >
            {{ entry.label }} <strong class="text-primary tabular-nums">{{ entry.count }}</strong>
          </UBadge>
          <span v-if="!Object.values(item.counts).some(Boolean)" class="text-muted"
            >尚無新內容</span
          >
        </span>
      </template>
    </AdminList>
  </AdminPanel>
</template>
