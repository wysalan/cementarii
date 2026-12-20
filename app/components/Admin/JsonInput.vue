<script setup lang="ts">
/** 以 JSON 編輯的欄位：格式正確才傳出，錯誤時顯示在下方 */
const model = defineModel<unknown>({ required: true });
defineProps<{ rows?: number }>();

const format = (v: unknown) => (v === null || v === undefined ? "" : JSON.stringify(v, null, 2));
const text = ref(format(model.value));
const error = ref<string>();

watch(model, (v) => {
  if (!error.value && JSON.stringify(v) !== JSON.stringify(parse(text.value)))
    text.value = format(v);
});

function parse(s: string) {
  return s.trim() ? JSON.parse(s) : null;
}
function onInput(s: string) {
  text.value = s;
  try {
    model.value = parse(s);
    error.value = undefined;
  } catch (e) {
    error.value = `JSON 格式錯誤：${(e as Error).message}`;
  }
}
</script>

<template>
  <div class="flex flex-col gap-1">
    <UTextarea
      :model-value="text"
      autoresize
      :rows="rows ?? 3"
      class="w-full font-mono text-xs"
      :color="error ? 'error' : undefined"
      :highlight="!!error"
      @update:model-value="(v) => onInput(String(v))"
    />
    <p v-if="error" class="text-error text-xs">{{ error }}</p>
  </div>
</template>
