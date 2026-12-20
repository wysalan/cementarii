<script setup lang="ts">
import type { ImageAsset } from "#shared/sources/assets";

/** 標題列：R2 還沒有的圖片數量，可以一次從 lunaris 寫入 */
const props = defineProps<{ assets: ImageAsset[] }>();

const assets = useAssets();
const toast = useToast();
const running = ref(false);

watch(
  () => props.assets,
  (list) => assets.check(list),
  { immediate: true },
);
const missing = computed(() =>
  props.assets.filter((a) => assets.present.value[a.target] === false),
);

async function writeAll() {
  running.value = true;
  let ok = 0;
  for (const a of missing.value) if (await assets.fromSource(a)) ok++;
  running.value = false;
  toast.add({ color: ok ? "success" : "error", title: `已寫入 ${ok} 張圖片` });
}
</script>

<template>
  <UPopover v-if="missing.length">
    <UButton
      icon="i-lucide-image-plus"
      color="warning"
      variant="soft"
      :label="`${missing.length} 張圖片待補`"
      :ui="{ label: 'hidden sm:inline' }"
      :aria-label="`${missing.length} 張圖片待補`"
    />
    <template #content>
      <div class="flex flex-col gap-2 p-3 w-80 max-w-[90vw]">
        <p class="text-sm">R2 還沒有這些圖片；從 lunaris 寫入，或點表單上的圖片個別上傳。</p>
        <ul class="text-xs font-mono text-muted max-h-48 overflow-y-auto">
          <li v-for="a in missing" :key="a.target" class="break-all">{{ a.target }}</li>
        </ul>
        <UButton
          label="全部從 lunaris 寫入"
          color="primary"
          variant="solid"
          :loading="running"
          @click="writeAll"
        />
      </div>
    </template>
  </UPopover>
</template>
