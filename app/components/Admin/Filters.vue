<script setup lang="ts">
import type { AdminFilter } from "@/composables/useAdminList";
const props = defineProps<{
  filters: Record<string, string>;
  options: AdminFilter[];
  placeholder: string;
  versionError: boolean;
}>();
defineEmits<{ reset: [] }>();
const expanded = ref(false);
const active = computed(
  () => Object.entries(props.filters).filter(([k, v]) => k !== "q" && v && v !== "all").length,
);
</script>
<template>
  <section
    class="rounded-xl border border-default bg-default p-4 sm:p-5 space-y-4"
    aria-label="搜尋與篩選"
  >
    <div class="flex flex-wrap gap-3 items-center">
      <UInput
        v-model="filters.q"
        :placeholder="placeholder"
        aria-label="搜尋"
        icon="i-lucide-search"
        size="lg"
        class="flex-1 min-w-0 basis-full sm:basis-60"
      >
        <template v-if="filters.q" #trailing
          ><UButton
            icon="i-lucide-x"
            aria-label="清除搜尋"
            size="xs"
            variant="ghost"
            @click="filters.q = ''"
        /></template>
      </UInput>
      <UButton
        class="lg:hidden"
        :label="active ? '篩選條件（' + active + '）' : '篩選條件'"
        :aria-expanded="expanded"
        icon="i-lucide-sliders-horizontal"
        :trailing-icon="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        @click="expanded = !expanded"
      />
      <UButton
        label="清除篩選"
        variant="ghost"
        icon="i-lucide-filter-x"
        :disabled="!filters.q && !active"
        @click="$emit('reset')"
      />
    </div>
    <div
      class="gap-4 lg:grid sm:grid-cols-2 lg:grid-cols-3"
      :class="[
        expanded ? 'grid' : 'hidden',
        options.length >= 7 ? '2xl:grid-cols-7' : '2xl:grid-cols-6',
      ]"
    >
      <UFormField v-for="field in options" :key="field.key" :label="field.label" class="min-w-0">
        <USelect
          v-model="filters[field.key]"
          :items="field.items"
          class="w-full"
          :placeholder="filters[field.key]"
          :disabled="field.key === 'releasedIn' && versionError"
        />
      </UFormField>
      <template v-if="'from' in filters">
        <UFormField label="更新日期起"
          ><UInput type="date" v-model="filters.from" :max="filters.to || undefined" class="w-full"
        /></UFormField>
        <UFormField label="更新日期迄"
          ><UInput type="date" v-model="filters.to" :min="filters.from || undefined" class="w-full"
        /></UFormField>
      </template>
    </div>
    <p v-if="versionError" class="text-sm text-warning">無法載入版本清單，請重新整理。</p>
    <p v-if="filters.from && filters.to && filters.from > filters.to" class="text-sm text-error">
      開始日期不可晚於結束日期。
    </p>
  </section>
</template>
