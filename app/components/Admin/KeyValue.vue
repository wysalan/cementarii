<script setup lang="ts">
/** 鍵值對照表（Record<string, string>）；鍵重複或空白時標出來，傳出時略過 */
const model = defineModel<Record<string, string>>({ required: true });
const props = defineProps<{
  keyLabel?: string;
  valueLabel?: string;
  multiline?: boolean;
  unused?: Set<string>;
}>();

type Row = { key: string; value: string };
const rows = ref<Row[]>(Object.entries(model.value).map(([key, value]) => ({ key, value })));
const toRecord = (list: Row[]) =>
  Object.fromEntries(list.filter((r) => r.key.trim()).map((r) => [r.key.trim(), r.value]));

// 外部改變（還原）時才重設
watch(
  model,
  (v) => {
    if (JSON.stringify(v) !== JSON.stringify(toRecord(rows.value)))
      rows.value = Object.entries(v).map(([key, value]) => ({ key, value }));
  },
  { deep: true },
);
const emit = () => (model.value = toRecord(rows.value));
const duplicated = (i: number) => {
  const key = rows.value[i]!.key.trim();
  return !!key && rows.value.findIndex((r) => r.key.trim() === key) !== i;
};
</script>

<template>
  <div class="flex flex-col gap-2">
    <div
      v-for="(row, i) in rows"
      :key="i"
      class="flex flex-col sm:flex-row gap-2 sm:items-start border-b border-default pb-2 sm:border-0 sm:pb-0"
    >
      <div class="flex flex-col gap-1 sm:w-56 shrink-0">
        <div class="flex items-center gap-2">
          <UInput
            v-model="row.key"
            :placeholder="props.keyLabel ?? '名稱'"
            :color="duplicated(i) ? 'error' : undefined"
            :highlight="duplicated(i)"
            class="w-full"
            @update:model-value="emit"
          />
          <UButton
            icon="i-lucide-x"
            variant="ghost"
            color="neutral"
            aria-label="移除"
            class="size-10 justify-center sm:hidden"
            @click="(rows.splice(i, 1), emit())"
          />
        </div>
        <UBadge
          v-if="unused?.has(row.key.trim())"
          class="self-start"
          label="未被描述引用"
          color="warning"
          variant="subtle"
        />
      </div>
      <AdminTextarea
        v-if="multiline"
        v-model="row.value"
        :placeholder="props.valueLabel ?? '內容'"
        :rows="1"
        class="w-full"
        @update:model-value="emit"
      />
      <UInput
        v-else
        v-model="row.value"
        :placeholder="props.valueLabel ?? '內容'"
        class="w-full"
        @update:model-value="emit"
      />
      <UButton
        icon="i-lucide-x"
        variant="ghost"
        color="neutral"
        aria-label="移除"
        class="hidden size-10 justify-center sm:inline-flex"
        @click="(rows.splice(i, 1), emit())"
      />
    </div>
    <UButton
      icon="i-lucide-plus"
      :label="'新增' + (keyLabel ?? '項目')"
      variant="ghost"
      class="self-start"
      @click="rows.push({ key: '', value: '' })"
    />
  </div>
</template>
