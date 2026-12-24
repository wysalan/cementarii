<script setup lang="ts">
import { itemAsset } from "#shared/sources/assets";
import { LUNARIS_URL } from "#shared/sources/images";
import { MATERIAL_CATEGORIES, materialDraft, type MaterialDraft } from "#shared/admin/schemas";

definePageMeta({ layout: "admin" });

const route = useRoute();
const id = computed(() => (route.params.id === "new" ? undefined : String(route.params.id)));

const adminFetch = useAdminApi();
const { data: versions, refresh: refreshVersions } = useAsyncData("admin-versions", () =>
  adminFetch<{ items: { version: string }[] }>("versions", { query: { pageSize: 200 } }),
);
const onFocus = () => refreshVersions();
onMounted(() => window.addEventListener("focus", onFocus));
onBeforeUnmount(() => window.removeEventListener("focus", onFocus));
const versionItems = computed(() => [
  { label: "未設定", value: "none" },
  ...(versions.value?.items ?? []).map((v) => ({ label: v.version, value: v.version })),
]);
const empty = (): MaterialDraft => ({
  id: 0,
  releasedIn: null,
  category: "AVATAR_MATERIAL",
  rarity: 1,
  icon: "",
  sourceRefs: {},
  i18n: { "zh-TW": { name: "", typeText: null, description: null, sources: null } },
});

const labels: Record<string, string> = {
  id: "ID",
  releasedIn: "實裝版本",
  category: "分類",
  rarity: "稀有度",
  icon: "圖示",
  "i18n.zh-TW.name": "名稱",
  "i18n.zh-TW.typeText": "類型文字",
  "i18n.zh-TW.description": "說明",
  "i18n.zh-TW.sources": "取得方式",
};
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
    <template #actions="{ state, isNew, defaults }">
      <AdminSourceFetch
        entity="materials"
        noun="素材"
        :state="state"
        :defaults="defaults"
        :is-new="isNew"
        :sections="[{ label: '素材', value: 'edit' }]"
        :section-of="() => 'edit'"
        :label-of="(path) => labels[path] ?? path"
        :icon-url="(icon) => `${LUNARIS_URL}/items/${icon}.webp`"
        @apply="(next) => Object.assign(state, next)"
      />
    </template>
    <template #default="{ state, isNew }">
      <div class="grid gap-4 sm:grid-cols-2">
        <AdminSourceField label="ID" name="id" help="遊戲內部的道具 ID，建立後不能修改" required>
          <UInput v-model.number="state.id" type="number" :disabled="!isNew" class="w-full" />
        </AdminSourceField>
        <AdminSourceField label="名稱" name="i18n.zh-TW.name" required>
          <UInput v-model="state.i18n['zh-TW'].name" class="w-full" />
        </AdminSourceField>
        <AdminSourceField label="分類" name="category" required>
          <USelect v-model="state.category" :items="categoryItems" class="w-full" />
        </AdminSourceField>
        <AdminSourceField label="稀有度" name="rarity" required>
          <USelect v-model="state.rarity" :items="rarityItems" class="w-full" />
        </AdminSourceField>
        <AdminSourceField label="實裝版本" name="releasedIn">
          <USelect
            :model-value="state.releasedIn ?? 'none'"
            :items="versionItems"
            class="w-full"
            @update:model-value="(v) => (state.releasedIn = v === 'none' ? null : String(v))"
          />
        </AdminSourceField>
        <AdminSourceField label="類型文字" name="i18n.zh-TW.typeText" help="例如「角色天賦素材」">
          <UInput
            :model-value="state.i18n['zh-TW'].typeText ?? ''"
            class="w-full"
            @update:model-value="(v) => (state.i18n['zh-TW'].typeText = nullable(String(v)))"
          />
        </AdminSourceField>
        <AdminSourceField label="圖示" name="icon" required>
          <div class="flex items-center gap-2">
            <AdminAsset
              v-if="state.icon"
              :asset="itemAsset(state.icon)"
              img-class="size-10 shrink-0"
            />
            <UInput v-model="state.icon" placeholder="UI_ItemIcon_104001" class="w-full" />
          </div>
        </AdminSourceField>
      </div>

      <AdminSourceField label="說明" name="i18n.zh-TW.description">
        <UTextarea
          :model-value="state.i18n['zh-TW'].description ?? ''"
          autoresize
          :rows="3"
          class="w-full"
          @update:model-value="(v) => (state.i18n['zh-TW'].description = nullable(String(v)))"
        />
      </AdminSourceField>

      <AdminSourceField label="取得方式" name="i18n.zh-TW.sources">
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
      </AdminSourceField>

      <div class="grid gap-4 sm:grid-cols-2">
        <AdminSourceField label="HoYoWiki ID" name="sourceRefs.hoyowiki">
          <UInput
            :model-value="state.sourceRefs.hoyowiki ?? ''"
            class="w-full"
            @update:model-value="(v) => (state.sourceRefs.hoyowiki = String(v).trim() || undefined)"
          />
        </AdminSourceField>
      </div>
    </template>
  </AdminEditor>
</template>
