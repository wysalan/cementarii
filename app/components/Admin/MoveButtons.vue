<script setup lang="ts">
/** 清單項目的上移、下移、刪除 */
const list = defineModel<unknown[]>({ required: true });
const props = defineProps<{ index: number }>();

function move(offset: number) {
  const to = props.index + offset;
  if (to < 0 || to >= list.value.length) return;
  const [item] = list.value.splice(props.index, 1);
  list.value.splice(to, 0, item);
}
</script>

<template>
  <div class="flex items-center">
    <UButton
      icon="i-lucide-arrow-up"
      size="xs"
      variant="ghost"
      color="neutral"
      aria-label="上移"
      :disabled="index === 0"
      @click.prevent="move(-1)"
    />
    <UButton
      icon="i-lucide-arrow-down"
      size="xs"
      variant="ghost"
      color="neutral"
      aria-label="下移"
      :disabled="index === list.length - 1"
      @click.prevent="move(1)"
    />
    <UButton
      icon="i-lucide-trash-2"
      size="xs"
      variant="ghost"
      color="error"
      aria-label="刪除"
      @click.prevent="list.splice(index, 1)"
    />
  </div>
</template>
