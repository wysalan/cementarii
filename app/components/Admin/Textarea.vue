<script setup lang="ts">
const model = defineModel<string>({ required: true });
const field = useTemplateRef("field");

// 收合或分頁隱藏時無法量測內容。只在可見寬度改變時重算，避免高度變動觸發循環。
let observer: ResizeObserver | undefined;
let frame = 0;
onMounted(() => {
  const textarea = field.value?.textareaRef;
  if (!textarea) return;
  let width = 0;
  observer = new ResizeObserver(([entry]) => {
    if (!entry || entry.contentRect.width === width) return;
    width = entry.contentRect.width;
    cancelAnimationFrame(frame);
    if (width > 0) frame = requestAnimationFrame(() => field.value?.autoResize());
  });
  observer.observe(textarea);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  cancelAnimationFrame(frame);
});
</script>

<template>
  <UTextarea ref="field" v-model="model" autoresize />
</template>
