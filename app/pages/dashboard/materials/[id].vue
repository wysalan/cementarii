<script setup lang="ts">
import { storageConfig } from "@/site.config";
import { MATERIAL_CATEGORIES, materialDraft, type MaterialDraft } from "#shared/admin/schemas";

definePageMeta({ layout: "admin" });

const route = useRoute();
const id = computed(() => (route.params.id === "new" ? undefined : String(route.params.id)));

const empty = (): MaterialDraft => ({
  id: 0,
  category: "AVATAR_MATERIAL",
  rarity: 1,
  icon: "",
  sourceRefs: {},
  i18n: { "zh-TW": { name: "", typeText: null, description: null, sources: null } },
});

const categoryItems = Object.entries(MATERIAL_CATEGORIES).map(([value, label]) => ({
  label,
  value,
}));
const rarityItems = [1, 2, 3, 4, 5].map((n) => ({ label: "★".repeat(n), value: n }));

/** 空字串存成 NULL */
const nullable = (v: string) => (v.trim() ? v : null);
</script>

<template>
  <AdminEditor
    :key="id ?? 'new'"
    entity="materials"
    :id="id"
    :title="id ? `素材 ${id}` : '新增素材'"
    :schema="materialDraft"
    :empty="empty"
    :id-of="(m) => m.id"
  >
    <template #default="{ state, isNew }">
      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField label="ID" name="id" help="遊戲內部的道具 ID，建立後不能修改" required>
          <UInput v-model.number="state.id" type="number" :disabled="!isNew" class="w-full" />
        </UFormField>
        <UFormField label="名稱" name="i18n.zh-TW.name" required>
          <UInput v-model="state.i18n['zh-TW'].name" class="w-full" />
        </UFormField>
        <UFormField label="分類" name="category" required>
          <USelect v-model="state.category" :items="categoryItems" class="w-full" />
        </UFormField>
        <UFormField label="稀有度" name="rarity" required>
          <USelect v-model="state.rarity" :items="rarityItems" class="w-full" />
        </UFormField>
        <UFormField label="類型文字" name="i18n.zh-TW.typeText" help="例如「角色天賦素材」">
          <UInput
            :model-value="state.i18n['zh-TW'].typeText ?? ''"
            class="w-full"
            @update:model-value="(v) => (state.i18n['zh-TW'].typeText = nullable(String(v)))"
          />
        </UFormField>
        <UFormField label="圖示" name="icon" required>
          <div class="flex items-center gap-2">
            <img
              v-if="state.icon"
              :src="`${storageConfig.baseUrl}/item-icon/${state.icon}.webp`"
              alt=""
              class="size-10 shrink-0"
            />
            <UInput v-model="state.icon" placeholder="UI_ItemIcon_104001" class="w-full" />
          </div>
        </UFormField>
      </div>

      <UFormField label="說明" name="i18n.zh-TW.description">
        <UTextarea
          :model-value="state.i18n['zh-TW'].description ?? ''"
          autoresize
          :rows="3"
          class="w-full"
          @update:model-value="(v) => (state.i18n['zh-TW'].description = nullable(String(v)))"
        />
      </UFormField>

      <UFormField label="取得方式" name="i18n.zh-TW.sources">
        <div class="flex flex-col gap-2">
          <UCheckbox
            label="尚無資料"
            :model-value="state.i18n['zh-TW'].sources === null"
            @update:model-value="(v) => (state.i18n['zh-TW'].sources = v ? null : [])"
          />
          <AdminLinesInput
            v-if="state.i18n['zh-TW'].sources !== null"
            v-model="state.i18n['zh-TW'].sources"
            placeholder="一行一個；留空表示沒有一般取得方式"
          />
        </div>
      </UFormField>

      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField label="Yatta ID" name="sourceRefs.yatta">
          <UInput
            :model-value="String(state.sourceRefs.yatta ?? '')"
            class="w-full"
            @update:model-value="(v) => (state.sourceRefs.yatta = String(v).trim() || undefined)"
          />
        </UFormField>
        <UFormField label="HoYoWiki ID" name="sourceRefs.hoyowiki">
          <UInput
            :model-value="state.sourceRefs.hoyowiki ?? ''"
            class="w-full"
            @update:model-value="(v) => (state.sourceRefs.hoyowiki = String(v).trim() || undefined)"
          />
        </UFormField>
      </div>
    </template>
  </AdminEditor>
</template>
