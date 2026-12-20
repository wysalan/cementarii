<script setup lang="ts">
import { characterDraft, type CharacterDraft } from "#shared/admin/schemas";

definePageMeta({ layout: "admin" });

const route = useRoute();
const slug = computed(() => (route.params.slug === "new" ? undefined : String(route.params.slug)));

const adminFetch = useAdminApi();
const { data: versionList } = await useAsyncData("admin-versions", () =>
  adminFetch<{ items: { version: string }[] }>("versions", { query: { pageSize: 200 } }),
);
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
];
const sectionOf = (path: string) => (path.startsWith("stats") ? "stats" : "basic");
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
  >
    <template #default="{ state, isNew, section }">
      <AdminCharacterBasic
        v-if="section === 'basic'"
        :model-value="state"
        :is-new="isNew"
        :versions="versions"
      />
      <AdminCharacterStats v-else-if="section === 'stats'" v-model="state.stats" />
    </template>
  </AdminEditor>
</template>
