<script setup lang="ts">
const props = defineProps<{ name: string; label?: string; item?: object }>();
const review = useSourceReview();
const fields = computed(() => review.find(props.name, props.item));
const fill = computed(() => fields.value.every((f) => f.status === "fill"));
</script>
<template>
  <UButton
    v-if="fields.length"
    type="button"
    size="xs"
    variant="subtle"
    :label="fill ? '來源填入' : '與資料庫不同'"
    :color="fill ? 'success' : 'warning'"
    class="shrink-0"
    @click.stop.prevent="review.selected.value = { fields, item, label: label || name }"
  />
</template>
