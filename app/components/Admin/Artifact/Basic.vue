<script setup lang="ts">
import type { ArtifactDraft } from "#shared/admin/schemas";

const props = defineProps<{ isNew: boolean; versions: string[] }>();
const state = defineModel<ArtifactDraft>({ required: true });
const text = computed(() => state.value.i18n["zh-TW"]);

const rarityItems = [1, 2, 3, 4, 5].map((n) => ({ label: "★".repeat(n), value: n }));
const versionItems = computed(() => props.versions.map((v) => ({ label: v, value: v })));
const nullable = (v: unknown) => (String(v ?? "").trim() ? String(v) : null);

const BONUSES = [
  { key: "bonus1pc", label: "1 件套效果", help: "只有一件的套裝（例如祭典系列）才填" },
  { key: "bonus2pc", label: "2 件套效果" },
  { key: "bonus4pc", label: "4 件套效果" },
] as const;
</script>

<template>
  <div class="grid gap-4 sm:grid-cols-2">
    <AdminSourceField label="slug" name="slug" help="前台網址用，建立後不能修改" required>
      <UInput v-model="state.slug" :disabled="!isNew" class="w-full" />
    </AdminSourceField>
    <AdminSourceField label="遊戲 ID" name="id" help="建立後不能修改" required>
      <UInput v-model.number="state.id" type="number" :disabled="!isNew" class="w-full" />
    </AdminSourceField>
    <AdminSourceField label="名稱" name="i18n.zh-TW.name" required>
      <UInput v-model="text.name" class="w-full" />
    </AdminSourceField>
    <AdminSourceField label="實裝版本" name="releasedIn" required>
      <USelect v-model="state.releasedIn" :items="versionItems" class="w-full" />
    </AdminSourceField>
    <AdminSourceField label="最低稀有度" name="minRarity" required>
      <USelect v-model="state.minRarity" :items="rarityItems" class="w-full" />
    </AdminSourceField>
    <AdminSourceField label="最高稀有度" name="maxRarity" required>
      <USelect v-model="state.maxRarity" :items="rarityItems" class="w-full" />
    </AdminSourceField>
  </div>

  <AdminSourceField
    v-for="b in BONUSES"
    :key="b.key"
    :label="b.label"
    :name="`i18n.zh-TW.${b.key}`"
    :help="'help' in b ? b.help : undefined"
  >
    <UTextarea
      :model-value="text[b.key] ?? ''"
      autoresize
      :rows="2"
      class="w-full"
      @update:model-value="(v) => (text[b.key] = nullable(v))"
    />
  </AdminSourceField>
</template>
