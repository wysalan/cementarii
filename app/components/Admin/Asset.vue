<script setup lang="ts">
import type { ImageAsset } from "#shared/sources/assets";

/** 圖片預覽：R2 還沒有的加上提示；點圖片可以從 lunaris 寫入或上傳替換 */
const props = defineProps<{ asset: ImageAsset; imgClass?: string }>();

const assets = useAssets();
const open = ref(false);
const broken = ref(false);
const file = useTemplateRef("file");

watch(
  () => props.asset.target,
  () => {
    broken.value = false;
    assets.check([props.asset]);
  },
  { immediate: true },
);
const url = computed(() => assets.urlOf(props.asset));
watch(url, () => (broken.value = false));
const missing = computed(() => assets.present.value[props.asset.target] === false);
const busy = computed(() => !!assets.busy.value[props.asset.target]);

async function onFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = "";
  if (f && (await assets.upload(props.asset.target, f))) open.value = false;
}
async function fromSource() {
  if (await assets.fromSource(props.asset)) open.value = false;
}
</script>

<template>
  <UPopover v-model:open="open">
    <button
      type="button"
      class="relative shrink-0 rounded-md"
      :class="missing ? 'ring-2 ring-warning' : ''"
      :aria-label="missing ? '圖片（R2 還沒有）' : '圖片'"
    >
      <img v-if="!broken" :src="url" alt="" :class="imgClass" @error="broken = true" />
      <span
        v-else
        :class="imgClass"
        class="flex items-center justify-center bg-elevated text-muted"
      >
        <UIcon name="i-lucide-image-off" />
      </span>
    </button>
    <template #content>
      <div class="flex flex-col gap-2 p-3 w-72 max-w-[90vw]">
        <img v-if="!broken" :src="url" alt="" class="max-h-56 object-contain bg-elevated rounded" />
        <p class="text-xs font-mono break-all text-muted">{{ asset.target }}.webp</p>
        <p v-if="missing" class="text-sm text-warning">
          R2 還沒有這張圖，{{ broken ? "lunaris 也沒有，請手動上傳" : "目前顯示的是 lunaris 的圖" }}
        </p>
        <div class="flex flex-wrap gap-2">
          <UButton
            v-if="missing && !broken"
            label="從 lunaris 寫入 R2"
            size="sm"
            color="primary"
            variant="solid"
            :loading="busy"
            @click="fromSource"
          />
          <UButton
            :label="missing ? '上傳' : '上傳替換'"
            icon="i-lucide-upload"
            size="sm"
            :loading="busy"
            @click="file?.click()"
          />
        </div>
        <input ref="file" type="file" accept="image/*" class="hidden" @change="onFile" />
      </div>
    </template>
  </UPopover>
</template>
