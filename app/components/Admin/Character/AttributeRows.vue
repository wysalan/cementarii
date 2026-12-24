<script setup lang="ts">
const rows = defineModel<string[] | null>({ required: true });
const props = defineProps<{ path: string }>();
function update(i: number, part: 0 | 1, value: string) {
  const copy = [...(rows.value ?? [])];
  const [name = "", ...rest] = copy[i]!.split("|");
  const title = part === 0 ? value.replaceAll("|", "｜") : name;
  const format = part === 1 ? value : rest.join("|");
  copy[i] = format ? title + "|" + format : title;
  rows.value = copy;
}
function remove(i: number) {
  rows.value = rows.value!.filter((_, j) => i !== j);
}
</script>
<template>
  <div class="flex flex-col gap-3">
    <div
      v-for="(row, i) in rows"
      :key="i"
      class="grid grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-2 items-end rounded-lg bg-elevated/60 p-3"
    >
      <UFormField label="屬性名稱" :name="props.path + '.' + i" class="min-w-0">
        <UInput
          :model-value="row.split('|')[0]"
          placeholder="一段傷害"
          class="w-full"
          @update:model-value="(v) => update(i, 0, String(v))"
        />
      </UFormField>
      <UFormField label="顯示格式" class="col-span-2 lg:col-span-1 min-w-0">
        <UInput
          :model-value="row.split('|').slice(1).join('|')"
          placeholder="{param1:F1P}"
          class="w-full"
          @update:model-value="(v) => update(i, 1, String(v))"
        />
      </UFormField>
      <UButton
        class="col-start-2 row-start-1 size-10 justify-center lg:col-start-3"
        icon="i-lucide-trash-2"
        color="error"
        variant="ghost"
        :aria-label="'移除第 ' + (i + 1) + ' 個屬性'"
        @click="remove(i)"
      />
    </div>
    <UButton
      class="self-start"
      label="新增屬性"
      variant="outline"
      icon="i-lucide-plus"
      @click="rows = [...(rows ?? []), '']"
    />
  </div>
</template>
