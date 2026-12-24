<script setup lang="ts">
const levels = defineModel<string[][] | null>({ required: true });
const props = defineProps<{ base: string[] | null; path: string }>();
const level = ref(1);
const options = Array.from({ length: 15 }, (_, i) => ({ value: i + 1, label: `第 ${i + 1} 級` }));
const rows = computed({
  get: () => levels.value?.[level.value - 1] ?? props.base ?? [],
  set: (v: string[] | null) => {
    const next = [...(levels.value ?? [])];
    while (next.length < level.value) next.push([...(props.base ?? [])]);
    next[level.value - 1] = v ?? [];
    levels.value = next;
  },
});
function enable() {
  levels.value = Array.from({ length: 15 }, () => [...(props.base ?? [])]);
}
const confirmReset = ref(false);
</script>
<template>
  <div class="space-y-4">
    <p class="text-sm text-muted">預設沿用共用屬性。不同等級的顯示格式有差異時，可分級設定。</p>
    <UButton v-if="!levels" label="從共用屬性建立 15 級設定" icon="i-lucide-copy" @click="enable" />
    <template v-else>
      <div class="flex flex-wrap items-center gap-3">
        <USelect v-model="level" :items="options" aria-label="編輯等級" class="w-32" />
        <UButton label="重設此級" variant="ghost" @click="rows = [...(base ?? [])]" />
        <UButton
          label="全部改用共用屬性"
          variant="ghost"
          color="error"
          @click="confirmReset = true"
        />
      </div>
      <AdminCharacterAttributeRows v-model="rows" :path="path + '.' + (level - 1)" />
      <UModal
        v-model:open="confirmReset"
        title="清除各等級的設定？"
        description="所有等級將改用共用屬性。"
      >
        <template #footer
          ><div class="w-full flex justify-end gap-2">
            <UButton label="取消" @click="confirmReset = false" /><UButton
              color="error"
              variant="solid"
              label="清除分級設定"
              @click="
                levels = null;
                confirmReset = false;
              "
            /></div
        ></template>
      </UModal>
    </template>
  </div>
</template>
