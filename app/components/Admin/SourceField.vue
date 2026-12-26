<script setup lang="ts">
defineOptions({ inheritAttrs: false });
defineProps<{ name: string; label: string }>();
</script>
<template>
  <UFormField v-bind="$attrs" :name="name" :label="label">
    <template #hint><AdminSourceTag :name="name" :label="label" /></template>
    <slot />
  </UFormField>
</template>
