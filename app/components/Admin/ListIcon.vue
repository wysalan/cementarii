<script setup lang="ts">
import { storageConfig } from "@/site.config";

const props = defineProps<{
  folder: "avatar-icon" | "weapon-icon" | "relic-icon" | "item-icon";
  icon: string | null;
  frameClass?: string;
}>();

const src = computed(() =>
  props.icon?.trim() ? `${storageConfig.baseUrl}/${props.folder}/${props.icon.trim()}.webp` : null,
);
const broken = ref(false);
watch(src, () => (broken.value = false));
</script>

<template>
  <img
    v-if="src && !broken"
    :key="src"
    :src="src"
    alt=""
    loading="lazy"
    :class="
      frameClass ?? {
        'size-10': true,
        'rounded-full bg-elevated': folder === 'avatar-icon',
        'rounded bg-elevated': folder === 'weapon-icon' || folder === 'relic-icon',
      }
    "
    @error="broken = true"
  />
  <span
    v-else
    role="img"
    aria-label="找不到圖片"
    class="flex items-center justify-center text-muted"
    :class="
      frameClass ??
      (folder === 'weapon-icon' || folder === 'relic-icon'
        ? 'size-10 rounded bg-elevated'
        : 'size-10 rounded-full bg-elevated')
    "
  >
    <UIcon name="i-lucide-image-off" />
  </span>
</template>
