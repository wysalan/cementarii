<script setup lang="ts">
import type { VersionDraft } from "#shared/admin/schemas";
defineProps<{ state: VersionDraft; isNew: boolean }>();
</script>

<template>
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
