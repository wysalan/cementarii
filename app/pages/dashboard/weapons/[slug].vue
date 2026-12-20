<script setup lang="ts">
import { weaponDraft, type MaterialDraft, type WeaponDraft } from "#shared/admin/schemas";
import { itemAsset, weaponAssets } from "#shared/sources/assets";
import { LUNARIS_URL } from "#shared/sources/images";

definePageMeta({ layout: "admin" });

const route = useRoute();
const slug = computed(() => (route.params.slug === "new" ? undefined : String(route.params.slug)));

const adminFetch = useAdminApi();
const { data: versionList, refresh: refreshVersions } = await useAsyncData("admin-versions", () =>
  adminFetch<{ items: { version: string }[] }>("versions", { query: { pageSize: 200 } }),
);
// 在其他分頁新增版本後，回到這頁時重新載入版本清單
const onFocus = () => refreshVersions();
onMounted(() => window.addEventListener("focus", onFocus));
onBeforeUnmount(() => window.removeEventListener("focus", onFocus));
const versions = computed(() => (versionList.value?.items ?? []).map((v) => v.version));

const empty = (): WeaponDraft => ({
  id: 0,
  slug: "",
  status: "draft",
  weaponType: "sword",
  rarity: 4,
  substatType: null,
  stats: {
    base: { attack: 0 },
    curves: { attack: "" },
    promotions: [20, 40, 50, 60, 70, 80, 90].map((maxLevel) => ({ maxLevel, attack: 0 })),
  },
  refinementParams: [],
  images: { icon: "", gacha: "" },
  releasedIn: versions.value[0] ?? "", // 版本由新到舊
  sourceRefs: {},
  i18n: {
    "zh-TW": { name: "", description: "", effectName: null, effectDescription: null, story: null },
  },
  costs: [],
});

const sections = [
  { label: "基本資料", value: "basic" },
  { label: "數值", value: "stats" },
  { label: "精煉", value: "refinement" },
  { label: "素材消耗", value: "costs" },
  { label: "故事", value: "story" },
];

function sectionOf(path: string) {
  const head = path.split(".")[0];
  if (head === "stats" || head === "substatType") return "stats";
  if (head === "refinementParams" || path.startsWith("i18n.zh-TW.effect")) return "refinement";
  if (head === "costs" || head === "related") return "costs";
  if (path === "i18n.zh-TW.story") return "story";
  return "basic";
}

const LABELS: Record<string, string> = {
  id: "遊戲 ID",
  weaponType: "武器類型",
  rarity: "稀有度",
  substatType: "副詞條",
  "stats.base.attack": "1 級攻擊力",
  "stats.base.substat": "1 級副詞條數值",
  "stats.curves.attack": "攻擊力成長曲線",
  "stats.curves.substat": "副詞條成長曲線",
  "stats.promotions": "突破加成",
  refinementParams: "精煉數值",
  "images.icon": "圖示",
  "images.gacha": "立繪",
  costs: "素材消耗",
  "i18n.zh-TW.name": "名稱",
  "i18n.zh-TW.description": "簡介",
  "i18n.zh-TW.effectName": "特效名稱",
  "i18n.zh-TW.effectDescription": "特效說明",
  "i18n.zh-TW.story": "故事",
};
const labelOf = (path: string) => LABELS[path] ?? path;

const COST_GROUPS = [{ label: "武器突破", stage: (s: number) => `第 ${s} 階`, max: 6 }];

// 素材消耗用到、資料庫還沒有的素材，儲存時一併新增
const newMaterials = useNewMaterials();
const relatedOf = (state: WeaponDraft) =>
  newMaterials
    .pendingOf(state.costs.map((c) => c.materialId).filter((id) => id > 0))
    .map((data) => ({ entity: "materials", data }));
const onSaved = (related: { entity: string; data: unknown }[]) =>
  newMaterials.saved(related.map((r) => r.data as MaterialDraft));
const assetsOf = (state: WeaponDraft) => [
  ...weaponAssets(state.images).filter((a) => !a.target.endsWith("/")),
  ...relatedOf(state).map((r) => itemAsset((r.data as MaterialDraft).icon)),
];
const nullable = (v: unknown) => (String(v ?? "").trim() ? String(v) : null);
</script>

<template>
  <AdminEditor
    :key="slug ?? 'new'"
    entity="weapons"
    :id="slug"
    :title="slug ? `武器 ${slug}` : '新增武器'"
    :schema="weaponDraft"
    :empty="empty"
    :id-of="(w) => w.slug"
    :sections="sections"
    :section-of="(path) => sectionOf(path)"
    publishable
    :related="relatedOf"
    @saved="onSaved"
  >
    <template #actions="{ state, isNew }">
      <AdminSourceFetch
        entity="weapons"
        noun="武器"
        :state="state"
        :is-new="isNew"
        :sections="sections"
        :section-of="sectionOf"
        :label-of="labelOf"
        :icon-url="(icon) => `${LUNARIS_URL}/weaponicon/${icon}.webp`"
        @apply="(next) => Object.assign(state, next)"
      />
      <AdminAssetsMissing :assets="assetsOf(state)" />
      <UButton
        v-if="!isNew"
        icon="i-lucide-eye"
        label="預覽"
        aria-label="預覽（已儲存的內容）"
        :to="`/dashboard/preview/weapon/${state.slug}`"
        target="_blank"
        :ui="{ label: 'hidden sm:inline' }"
      />
    </template>
    <template #default="{ state, isNew, section }">
      <AdminWeaponBasic
        v-if="section === 'basic'"
        :model-value="state"
        :is-new="isNew"
        :versions="versions"
      />
      <AdminWeaponStats v-else-if="section === 'stats'" :model-value="state" />
      <AdminWeaponRefinement v-else-if="section === 'refinement'" :model-value="state" />
      <AdminCosts v-else-if="section === 'costs'" v-model="state.costs" :groups="COST_GROUPS" />
      <UFormField v-else-if="section === 'story'" label="故事" name="i18n.zh-TW.story">
        <UTextarea
          :model-value="state.i18n['zh-TW'].story ?? ''"
          autoresize
          :rows="12"
          class="w-full"
          @update:model-value="(v) => (state.i18n['zh-TW'].story = nullable(v))"
        />
      </UFormField>
    </template>
  </AdminEditor>
</template>
