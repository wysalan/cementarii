<script setup lang="ts">
/** 一行一個項目的文字框；輸入中保留空行，傳出時才去掉 */
const model = defineModel<string[]>({ required: true });
defineProps<{ placeholder?: string }>();

const parse = (text: string) =>
  text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
const text = ref(model.value.join("\n"));

// 外部改變（全部還原、從歷史紀錄還原）時才重設文字
watch(model, (v) => {
  if (JSON.stringify(v) !== JSON.stringify(parse(text.value))) text.value = v.join("\n");
});

function onInput(v: string) {
  text.value = v;
  model.value = parse(v);
}
</script>

<template>
  <UTextarea
    :model-value="text"
    :placeholder="placeholder"
    autoresize
    :rows="3"
    class="w-full"
    @update:model-value="(v) => onInput(String(v))"
  />
</template>
