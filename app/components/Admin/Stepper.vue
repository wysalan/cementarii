<script setup lang="ts">
const value = defineModel<number>({ required: true });
const props = defineProps<{ label: string; min: number }>();
function change(delta: number) {
  value.value = Math.max(props.min, Number.isFinite(value.value) ? value.value + delta : props.min);
}
</script>
<template>
  <UFieldGroup class="w-full">
    <UButton
      icon="i-lucide-minus"
      :aria-label="'減少' + label"
      :disabled="value <= min"
      @click="change(-1)"
    />
    <UInput
      v-model.number="value"
      class="flex-1 min-w-0"
      :ui="{ base: 'text-center px-1 tabular-nums' }"
      type="number"
      inputmode="numeric"
      :min="min"
      :aria-label="label"
    />
    <UButton icon="i-lucide-plus" :aria-label="'增加' + label" @click="change(1)" />
  </UFieldGroup>
</template>
