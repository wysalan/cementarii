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
      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField label="版本" name="version" help="建立後不能修改" required>
          <UInput v-model="state.version" placeholder="6.4" :disabled="!isNew" class="w-full" />
        </UFormField>
        <UFormField label="更新日期" name="releasedOn">
          <UInput
            :model-value="state.releasedOn ?? ''"
            type="date"
            class="w-full"
            @update:model-value="(v) => (state.releasedOn = String(v) || null)"
          />
        </UFormField>
      </div>
    </template>
  </AdminEditor>
</template>
