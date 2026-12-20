<script setup lang="ts">
import { artifactDraft, type ArtifactDraft } from "#shared/admin/schemas";
import { relicAsset } from "#shared/sources/assets";
import { ARTIFACT_SLOTS } from "#shared/sources/artifact";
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

const empty = (): ArtifactDraft => ({
  id: 0,
  slug: "",
  status: "draft",
  minRarity: 4,
  maxRarity: 5,
  releasedIn: versions.value[0] ?? "", // 版本由新到舊
  sourceRefs: {},
  i18n: { "zh-TW": { name: "", bonus1pc: null, bonus2pc: null, bonus4pc: null } },
  pieces: {},
});

const sections = [
  { label: "基本資料", value: "basic" },
  { label: "部位", value: "pieces" },
];
const sectionOf = (path: string) => (path.startsWith("pieces") ? "pieces" : "basic");

const SLOT_LABELS: Record<string, string> = {
  flower: "生之花",
  plume: "死之羽",
  sands: "時之沙",
  goblet: "空之杯",
  circlet: "理之冠",
};
const FIELD_LABELS: Record<string, string> = {
  icon: "圖示",
  "i18n.zh-TW.name": "名稱",
  "i18n.zh-TW.description": "簡介",
  "i18n.zh-TW.story": "故事",
};
const LABELS: Record<string, string> = {
  id: "遊戲 ID",
  minRarity: "最低稀有度",
  maxRarity: "最高稀有度",
  "i18n.zh-TW.name": "名稱",
  "i18n.zh-TW.bonus1pc": "1 件套效果",
  "i18n.zh-TW.bonus2pc": "2 件套效果",
  "i18n.zh-TW.bonus4pc": "4 件套效果",
};
function labelOf(path: string) {
  const m = /^pieces\.(\w+)(?:\.(.+))?$/.exec(path);
  if (!m) return LABELS[path] ?? path;
  const slot = SLOT_LABELS[m[1]!] ?? m[1]!;
  return m[2] ? `${slot} ${FIELD_LABELS[m[2]] ?? m[2]}` : slot;
}

const assetsOf = (state: ArtifactDraft) =>
  ARTIFACT_SLOTS.flatMap((s) => (state.pieces[s]?.icon ? [relicAsset(state.pieces[s].icon)] : []));
</script>

<template>
  <AdminEditor
    :key="slug ?? 'new'"
    entity="artifacts"
    :id="slug"
    :title="slug ? `聖遺物 ${slug}` : '新增聖遺物'"
    :schema="artifactDraft"
    :empty="empty"
    :id-of="(a) => a.slug"
    :sections="sections"
    :section-of="(path) => sectionOf(path)"
    publishable
  >
    <template #actions="{ state, isNew }">
      <AdminSourceFetch
        entity="artifacts"
        noun="聖遺物"
        :state="state"
        :is-new="isNew"
        :sections="sections"
        :section-of="sectionOf"
        :label-of="labelOf"
        :icon-url="(icon) => `${LUNARIS_URL}/artifacts/${icon}.webp`"
        @apply="(next) => Object.assign(state, next)"
      />
      <AdminAssetsMissing :assets="assetsOf(state)" />
      <UButton
        v-if="!isNew"
        icon="i-lucide-eye"
        label="預覽"
        aria-label="預覽（已儲存的內容）"
        :to="`/dashboard/preview/artifact/${state.slug}`"
        target="_blank"
        :ui="{ label: 'hidden sm:inline' }"
      />
    </template>
    <template #default="{ state, isNew, section }">
      <AdminArtifactBasic
        v-if="section === 'basic'"
        :model-value="state"
        :is-new="isNew"
        :versions="versions"
      />
      <AdminArtifactPieces v-else-if="section === 'pieces'" v-model="state.pieces" />
    </template>
  </AdminEditor>
</template>
