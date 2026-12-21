<script setup lang="ts">
import { EDITABLE_LOCALES } from "#shared/admin/schemas";

const labels = { "zh-TW": "繁體中文" };
const items = EDITABLE_LOCALES.map((value) => ({
  value,
  label: labels[value],
  icon: "i-lucide-languages",
}));
</script>

<template>
  <UTabs
    :items="items"
    :default-value="EDITABLE_LOCALES[0]"
    variant="link"
    size="sm"
    :ui="{ list: 'justify-start', trigger: 'flex-none' }"
  >
    <template #content="{ item }">
      <div class="flex flex-col gap-4 pt-2">
        <slot :locale="item.value" />
      </div>
    </template>
  </UTabs>
</template>
