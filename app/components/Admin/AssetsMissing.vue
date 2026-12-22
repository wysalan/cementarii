<script setup lang="ts">
import type { ImageAsset } from "#shared/sources/assets";

const props = defineProps<{ assets: ImageAsset[] }>();
const assets = useAssets();
const missing = computed(() =>
  props.assets.filter(
    (a) => assets.present.value[a.target] === false && !assets.pending.has(a.target),
  ),
);
const label = computed(() =>
  [
    missing.value.length && `${missing.value.length} 張待補`,
    assets.pending.size && `${assets.pending.size} 張待存`,
  ]
    .filter(Boolean)
    .join(" · "),
);
</script>

<template>
  <UPopover v-if="label">
    <UButton
      icon="i-lucide-image-plus"
      :color="missing.length ? 'warning' : 'info'"
      variant="soft"
      :label="label"
      :ui="{ label: 'hidden sm:inline' }"
      :aria-label="label"
    />
    <template #content>
      <div class="flex flex-col gap-2 p-3 w-80 max-w-[90vw]">
        <p class="text-sm">按「儲存」才會寫入 R2。可點選圖片預覽或上傳替換。</p>
        <ul class="text-xs font-mono text-muted max-h-64 overflow-y-auto">
          <li
            v-for="a in props.assets.filter(
              (a) => assets.pending.has(a.target) || missing.includes(a),
            )"
            :key="a.target"
            class="flex items-center gap-2 py-1"
          >
            <AdminAsset :asset="a" img-class="size-10 object-contain" />
            <span class="break-all flex-1">{{ a.target }}</span>
            <UButton
              v-if="assets.pending.has(a.target)"
              size="xs"
              label="取消暫存"
              @click="assets.discard(a.target)"
            />
          </li>
        </ul>
        <UButton
          v-if="missing.length"
          label="全部從 lunaris 擷取"
          color="primary"
          variant="solid"
          @click="missing.forEach(assets.fromSource)"
        />
      </div>
    </template>
  </UPopover>
</template>
