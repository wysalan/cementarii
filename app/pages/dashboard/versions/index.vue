<script setup lang="ts">
definePageMeta({ layout: "admin" });

type Item = { version: string; releasedOn: string | null };
const adminFetch = useAdminApi();
const { data, status } = useAsyncData("admin-versions", () =>
  adminFetch<{ items: Item[]; total: number }>("versions"),
);
const columns = [
  { key: "version", label: "版本" },
  { key: "releasedOn", label: "更新日期" },
] as const;
</script>

<template>
  <AdminPanel title="遊戲版本">
    <template #actions>
      <UButton
        to="/dashboard/versions/new"
        icon="i-lucide-plus"
        label="新增"
        color="primary"
        variant="solid"
      />
    </template>
    <AdminList
      :columns="[...columns]"
      :items="data?.items ?? []"
      :loading="status === 'pending'"
      :to="(v) => `/dashboard/versions/${encodeURIComponent(v.version)}`"
    />
  </AdminPanel>
</template>
