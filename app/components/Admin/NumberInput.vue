<script setup lang="ts">
/**
 * 小數輸入框。UInput 會把輸入轉成數字再寫回欄位，「0.00」會變成「0」，接著輸入的數字就接在後面；
 * 編輯時改為顯示輸入的原文，離開欄位後才顯示數字
 */
const model = defineModel<number>({ required: true });
const text = ref<string>();
</script>

<template>
  <UInput
    :model-value="text ?? (Number.isNaN(model) ? '' : String(model))"
    type="number"
    step="any"
    @input="(e: Event) => (text = (e.target as HTMLInputElement).value)"
    @update:model-value="(v) => (model = String(v) === '' ? Number.NaN : Number(v))"
    @blur="text = undefined"
  />
</template>
