<script setup lang="ts">
import type { CharacterDraft } from "#shared/admin/schemas";

type Glossary = NonNullable<CharacterDraft["i18n"]["zh-TW"]["glossary"]>;
const glossary = defineModel<Glossary | null>({ required: true });

const SECTIONS = [
  {
    key: "relatedEffects",
    label: "相關效果",
    help: "描述中 {LINK} 關鍵字的說明：效果名稱 → 說明",
    keyLabel: "效果名稱",
    valueLabel: "說明",
    multiline: true,
  },
  { key: "linkToEffect", label: "效果別名", help: "關鍵字 → 相關效果的名稱" },
  { key: "linkToTalent", label: "技能別名", help: "關鍵字 → 技能名稱" },
  { key: "linkToPassive", label: "固有天賦別名", help: "關鍵字 → 固有天賦名稱" },
  { key: "linkToConstellation", label: "命之座別名", help: "關鍵字 → 命之座名稱" },
] as const;

const create = () =>
  (glossary.value = {
    relatedEffects: {},
    linkToEffect: {},
    linkToTalent: {},
    linkToPassive: {},
    linkToConstellation: {},
  });
</script>

<template>
  <div v-if="!glossary" class="flex flex-col items-start gap-2">
    <p class="text-sm text-muted">沒有名詞說明。</p>
    <UButton icon="i-lucide-plus" label="新增名詞說明" variant="ghost" @click="create" />
  </div>
  <div v-else class="flex flex-col gap-6">
    <AdminSourceField
      v-for="s in SECTIONS"
      :key="s.key"
      :label="s.label"
      :help="s.help"
      :name="`i18n.zh-TW.glossary.${s.key}`"
    >
      <AdminKeyValue
        :model-value="glossary[s.key] ?? {}"
        :key-label="'keyLabel' in s ? s.keyLabel : '關鍵字'"
        :value-label="'valueLabel' in s ? s.valueLabel : '對應的名稱'"
        :multiline="'multiline' in s"
        @update:model-value="(v) => (glossary![s.key] = v)"
      />
    </AdminSourceField>
  </div>
</template>
