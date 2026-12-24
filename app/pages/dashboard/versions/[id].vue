<script setup lang="ts">
import { versionDraft, type VersionDraft } from "#shared/admin/schemas";

definePageMeta({ layout: "admin" });

const route = useRoute();
const id = computed(() => (route.params.id === "new" ? undefined : String(route.params.id)));
const empty = (): VersionDraft => ({ version: "", releasedOn: null });
</script>

<template>
  <AdminEditor
    :key="id ?? 'new'"
    entity="versions"
    :id="id"
    :title="id ? `版本 ${id}` : '新增版本'"
    :schema="versionDraft"
    :empty="empty"
    :id-of="(v) => v.version"
  >
    <template #default="{ state, isNew }">
      <AdminVersionFields :state="state" :is-new="isNew" />
      <AdminVersionContent v-if="id" :version="id" />
    </template>
  </AdminEditor>
</template>
