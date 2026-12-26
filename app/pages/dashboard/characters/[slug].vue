<script setup lang="ts">
import { characterDraft, type CharacterDraft, type MaterialDraft } from "#shared/admin/schemas";

definePageMeta({ layout: "admin" });

const route = useRoute();
const slug = computed(() => (route.params.slug === "new" ? undefined : String(route.params.slug)));

const adminFetch = useAdminApi();
const { data: suggestions, refresh: refreshSuggestions } = useLazyAsyncData(
  () => `admin-character-suggestions-${slug.value ?? "new"}`,
  () =>
    adminFetch<{ codes: string[]; regions: string[] }>("character-suggestions", {
      query: { exclude: slug.value },
    }),
);
const { data: versionList, refresh: refreshVersions } = await useAsyncData("admin-versions", () =>
  adminFetch<{ items: { version: string }[] }>("versions", { query: { pageSize: 200 } }),
);
const newMaterials = useNewMaterials();
newMaterials.recheck();
// 回到這頁時同步其他分頁新增的版本、所屬代碼、地區和素材。
const onFocus = () => {
  newMaterials.recheck();
  return Promise.all([refreshVersions(), refreshSuggestions()]);
};
onMounted(() => window.addEventListener("focus", onFocus));
onBeforeUnmount(() => window.removeEventListener("focus", onFocus));
const versions = computed(() => (versionList.value?.items ?? []).map((v) => v.version));

const empty = (): CharacterDraft => ({
  slug: "",
  gameId: 0,
  status: "draft",
  element: null,
  weaponType: "sword",
  bodyType: "girl",
  rarity: 4,
  association: "",
  birthMonth: null,
  birthDay: null,
  stats: {
    base: { hp: 0, attack: 0, defense: 0, ascensionStat: 0 },
    curves: { hp: "", attack: "", defense: "" },
    ascensionStat: "FIGHT_PROP_ATTACK_PERCENT",
    promotions: [20, 40, 50, 60, 70, 80, 90].map((maxLevel) => ({
      maxLevel,
      hp: 0,
      attack: 0,
      defense: 0,
      ascensionStat: 0,
    })),
  },
  images: { icon: "", gacha: "" },
  releasedIn: versions.value[0] ?? "", // 版本由新到舊
  releasedAt: null,
  enhancedIn: null,
  sourceRefs: {},
  i18n: {
    "zh-TW": {
      name: "",
      title: null,
      description: "",
      affiliation: null,
      region: null,
      constellationName: null,
      voiceActors: null,
      glossary: null,
    },
  },
  lore: { "zh-TW": { stories: [], voicelines: [] } },
  abilities: [],
  costs: [],
  outfits: [],
});

const sections = [
  { label: "基本資料", value: "basic" },
  { label: "數值", value: "stats" },
  { label: "技能", value: "combat" },
  { label: "固有天賦", value: "passive" },
  { label: "命之座", value: "constellation" },
  { label: "素材消耗", value: "costs" },
  { label: "故事", value: "stories" },
  { label: "語音", value: "voicelines" },
  { label: "衣裝", value: "outfits" },
  { label: "名詞說明", value: "glossary" },
];

/** 欄位路徑屬於哪個分頁（技能依種類分到三個分頁） */
function sectionOf(path: string, state: CharacterDraft) {
  const [head, second] = path.split(".");
  if (head === "abilities") {
    // abilities.<順序> 或 abilities.<種類>（發布前檢查用）
    const kind = state.abilities[Number(second)]?.kind ?? second;
    return kind === "passive" || kind === "constellation" ? kind : "combat";
  }
  if (head === "lore") return path.includes("voicelines") ? "voicelines" : "stories";
  if (path.startsWith("i18n.zh-TW.glossary")) return "glossary";
  if (head === "stats" || head === "costs" || head === "outfits") return head;
  if (head === "related") return "costs";
  return "basic";
}

const COST_GROUPS = [
  { kind: "ascension", label: "角色突破", stage: (s: number) => `第 ${s} 階`, max: 8 },
  { kind: "talent", label: "天賦升級", stage: (s: number) => `升到 ${s + 1} 級`, max: 9 },
];

// 素材消耗用到、資料庫還沒有的素材，儲存時一併新增
const relatedOf = (state: CharacterDraft) =>
  newMaterials
    .pendingOf(state.costs.map((c) => c.materialId).filter((id) => id > 0))
    .map((data) => ({ entity: "materials", data }));
const onSaved = (related: { entity: string; data: unknown }[]) =>
  newMaterials.saved(related.map((r) => r.data as MaterialDraft));
</script>

<template>
  <AdminEditor
    :key="slug ?? 'new'"
    entity="characters"
    :id="slug"
    :title="slug ? `角色 ${slug}` : '新增角色'"
    :schema="characterDraft"
    :empty="empty"
    :id-of="(c) => c.slug"
    :sections="sections"
    :section-of="sectionOf"
    publishable
    :related="relatedOf"
    @saved="onSaved"
  >
    <template #actions="{ state, isNew, defaults }">
      <AdminCharacterFetch
        :state="state"
        :defaults="defaults"
        :is-new="isNew"
        :sections="sections"
        :section-of="sectionOf"
        @apply="(next) => Object.assign(state, next)"
      />
      <UButton
        v-if="!isNew"
        icon="i-lucide-eye"
        label="預覽存檔"
        aria-label="預覽（已儲存的內容）"
        :to="`/dashboard/preview/character/${state.slug}`"
        target="_blank"
      />
    </template>
    <template #default="{ state, isNew, section }">
      <AdminCharacterBasic
        v-if="section === 'basic'"
        :model-value="state"
        :is-new="isNew"
        :versions="versions"
        :association-suggestions="suggestions?.codes ?? []"
        :region-suggestions="suggestions?.regions ?? []"
      />
      <AdminCharacterStats v-else-if="section === 'stats'" v-model="state.stats" />
      <AdminCharacterAbilities
        v-else-if="section === 'combat' || section === 'passive' || section === 'constellation'"
        v-model="state.abilities"
        :group="section"
        :glossary="state.i18n['zh-TW'].glossary"
      />
      <AdminCosts v-else-if="section === 'costs'" v-model="state.costs" :groups="COST_GROUPS" />
      <AdminCharacterStories
        v-else-if="section === 'stories'"
        v-model="state.lore['zh-TW'].stories"
      />
      <AdminCharacterVoicelines
        v-else-if="section === 'voicelines'"
        v-model="state.lore['zh-TW'].voicelines"
      />
      <AdminCharacterOutfits
        v-else-if="section === 'outfits'"
        v-model="state.outfits"
        :versions="versions"
        :game-id="state.gameId"
        :images="state.images"
      />
      <AdminCharacterGlossary
        :abilities="state.abilities"
        v-else-if="section === 'glossary'"
        v-model="state.i18n['zh-TW'].glossary"
      />
    </template>
  </AdminEditor>
</template>
