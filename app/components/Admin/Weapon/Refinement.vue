<script setup lang="ts">
import type { WeaponDraft } from "#shared/admin/schemas";
import { parseEffectDescription } from "@/utils/parser";

const state = defineModel<WeaponDraft>({ required: true });
const text = computed(() => state.value.i18n["zh-TW"]);
const params = computed(() => state.value.refinementParams);

const nullable = (v: unknown) => (String(v ?? "").trim() ? String(v) : null);
const rank = ref(1);
const rankItems = [1, 2, 3, 4, 5].map((r) => ({ label: `精煉 ${r} 階`, value: r }));
const placeholder = (i: number) => `{${i}}`;
const addParam = () => params.value.push(["", "", "", "", ""]);
</script>

<template>
  <AdminSourceField label="特效名稱" name="i18n.zh-TW.effectName">
    <UInput
      :model-value="text.effectName ?? ''"
      class="w-full"
      @update:model-value="(v) => (text.effectName = nullable(v))"
    />
  </AdminSourceField>

  <div class="grid gap-4 lg:grid-cols-2">
    <AdminSourceField
      label="特效說明"
      name="i18n.zh-TW.effectDescription"
      help="精煉數值用 {0}、{1}… 表示"
    >
      <UTextarea
        :model-value="text.effectDescription ?? ''"
        autoresize
        :rows="4"
        class="w-full font-mono text-sm"
        @update:model-value="(v) => (text.effectDescription = nullable(v))"
      />
    </AdminSourceField>
    <div class="flex flex-col gap-2">
      <div class="flex items-center gap-2">
        <span class="text-sm">預覽</span>
        <USelect v-model="rank" :items="rankItems" size="sm" class="w-32" />
      </div>
      <p
        class="text-sm rounded-md bg-elevated p-3"
        v-html="parseEffectDescription(text.effectDescription, params, rank)"
      />
    </div>
  </div>

  <AdminSourceField
    label="精煉數值"
    name="refinementParams"
    help="一列一個參數，依序對應 {0}、{1}…"
  >
    <div class="overflow-x-auto">
      <table class="text-sm min-w-max">
        <thead>
          <tr class="text-muted text-left">
            <th class="pe-2 font-normal">參數</th>
            <th v-for="r in 5" :key="r" class="pe-2 font-normal">{{ r }} 階</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, i) in params" :key="i">
            <td class="pe-2 text-muted font-mono">{{ placeholder(i) }}</td>
            <td v-for="(_, r) in row" :key="r" class="pe-2 py-1">
              <UInput v-model="row[r]" size="sm" class="w-24" />
            </td>
            <td>
              <UButton
                icon="i-lucide-x"
                size="xs"
                variant="ghost"
                color="neutral"
                aria-label="移除"
                @click="params.splice(i, 1)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <UButton
      icon="i-lucide-plus"
      label="參數"
      size="xs"
      variant="ghost"
      class="mt-1"
      @click="addParam"
    />
  </AdminSourceField>
</template>
