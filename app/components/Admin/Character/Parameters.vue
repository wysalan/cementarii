<script setup lang="ts">
/** 天賦倍率表：每個參數 15 級；可以從試算表整份貼上 */
const model = defineModel<Record<string, number[]> | null>({ required: true });

const LEVELS = Array.from({ length: 15 }, (_, i) => i + 1);
const keys = computed(() =>
  Object.keys(model.value ?? {}).sort((a, b) => Number(a.slice(5)) - Number(b.slice(5))),
);

function setValue(key: string, level: number, v: unknown) {
  const row = model.value![key]!;
  row[level] = v === "" || v === null ? Number.NaN : Number(v);
}
function addParam() {
  const next = Math.max(0, ...keys.value.map((k) => Number(k.slice(5)))) + 1;
  model.value = { ...model.value, [`param${next}`]: Array(15).fill(0) };
}
function removeParam(key: string) {
  const { [key]: _, ...rest } = model.value!;
  model.value = rest;
}

// 貼上：每列 15 個數值，可以多一個開頭的參數名稱；帶 % 的換成小數
const pasteOpen = ref(false);
const pasteText = ref("");
const pasteError = ref<string>();
function applyPaste() {
  const result: Record<string, number[]> = {};
  const lines = pasteText.value.split(/\r?\n/).filter((l) => l.trim());
  for (const [i, line] of lines.entries()) {
    const cells = line.split(/\t|,|\s+/).filter(Boolean);
    const key = /^param\d+$/.test(cells[0] ?? "")
      ? cells.shift()!
      : (keys.value[i] ?? `param${i + 1}`);
    const values = cells.map((c) => (c.endsWith("%") ? Number(c.slice(0, -1)) / 100 : Number(c)));
    if (values.length !== 15 || values.some(Number.isNaN)) {
      pasteError.value = `第 ${i + 1} 列要有 15 個數值，目前是 ${values.length} 個或有非數字`;
      return;
    }
    result[key] = values;
  }
  model.value = result;
  pasteOpen.value = false;
  pasteError.value = undefined;
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="overflow-x-auto">
      <table
        class="text-xs min-w-max [&_tr>:first-child]:sticky [&_tr>:first-child]:left-0 [&_tr>:first-child]:z-10 [&_tr>:first-child]:bg-default"
      >
        <thead>
          <tr class="text-muted">
            <th class="pe-1 text-left font-normal">參數</th>
            <th v-for="l in LEVELS" :key="l" class="px-0.5 font-normal">{{ l }}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="key in keys" :key="key">
            <td class="pe-1 text-muted">{{ key }}</td>
            <td v-for="(_, i) in LEVELS" :key="i" class="px-0.5 py-0.5">
              <UInput
                :model-value="String(model![key]![i] ?? '')"
                type="number"
                step="any"
                size="xs"
                class="w-24"
                @update:model-value="(v) => setValue(key, i, v)"
              />
            </td>
            <td>
              <UButton
                icon="i-lucide-x"
                size="xs"
                variant="ghost"
                color="neutral"
                aria-label="移除參數"
                @click="removeParam(key)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="flex gap-2">
      <UButton icon="i-lucide-plus" label="新增參數" size="sm" variant="ghost" @click="addParam" />
      <UButton
        icon="i-lucide-clipboard-paste"
        label="從試算表貼上"
        size="sm"
        variant="ghost"
        @click="((pasteText = ''), (pasteError = undefined), (pasteOpen = true))"
      />
    </div>

    <UModal v-model:open="pasteOpen" title="從試算表貼上倍率">
      <template #body>
        <div class="flex flex-col gap-2">
          <p class="text-sm text-muted">
            每列一個參數、15 個等級，以 Tab 或空白分隔；開頭可以加 param1
            這類名稱，沒有時依目前順序對應。會取代整張表。
          </p>
          <UTextarea v-model="pasteText" :rows="8" class="w-full font-mono text-xs" />
          <p v-if="pasteError" class="text-error text-sm">{{ pasteError }}</p>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton label="取消" @click="pasteOpen = false" />
          <UButton label="套用" color="primary" variant="solid" @click="applyPaste" />
        </div>
      </template>
    </UModal>
  </div>
</template>
