<script setup lang="ts">
import { diffDetailed } from "#shared/admin/diff";
import type { CharacterDraft } from "#shared/admin/schemas";
import {
  applyCharacterFetch,
  type CharacterFetchChoice,
  type CharacterFetchPlan,
  defaultChoice,
  type FetchedCharacter,
  planCharacterFetch,
} from "#shared/sources/characterFetch";
import type { FieldSuggestion, SourceId } from "#shared/sources/suggest";
import { LUNARIS_URL } from "#shared/sources/images";
import { canonicalJson } from "#shared/sources/text";

/**
 * 從來源擷取角色：列出與目前資料不同的欄位與項目，挑選後填入表單（不會直接儲存）。
 * 新增時先以名稱搜尋候選，選好後整份填入
 */
const props = defineProps<{
  state: CharacterDraft;
  defaults?: CharacterDraft;
  isNew: boolean;
  sections: { label: string; value: string }[];
  sectionOf: (path: string, state: CharacterDraft) => string;
}>();
const emit = defineEmits<{ apply: [next: CharacterDraft] }>();

const adminFetch = useAdminApi();
const toast = useToast();

const SOURCE_LABELS: Record<string, string> = { yatta: "Yatta", hoyowiki: "HoYoWiki" };
const KIND_LABELS: Record<string, string> = {
  normal_attack: "普通攻擊",
  elemental_skill: "元素戰技",
  elemental_burst: "元素爆發",
  alternate_sprint: "替代衝刺",
  passive: "固有天賦",
  constellation: "命之座",
};
const FIELD_LABELS: Record<string, string> = {
  gameId: "遊戲 ID",
  element: "元素",
  weaponType: "武器",
  bodyType: "體型",
  rarity: "稀有度",
  association: "所屬代碼",
  birthMonth: "生日（月）",
  birthDay: "生日（日）",
  "images.icon": "頭像",
  "images.gacha": "立繪",
  releasedIn: "實裝版本",
  releasedAt: "實裝時間",
  enhancedIn: "角色加強版本",
  costs: "素材消耗",
  "i18n.zh-TW.name": "名稱",
  "i18n.zh-TW.title": "稱號",
  "i18n.zh-TW.description": "簡介",
  "i18n.zh-TW.affiliation": "所屬",
  "i18n.zh-TW.region": "地區",
  "i18n.zh-TW.constellationName": "命之座",
  "i18n.zh-TW.voiceActors.zhCN": "聲優（中文）",
  "i18n.zh-TW.voiceActors.ja": "聲優（日文）",
  "i18n.zh-TW.voiceActors.en": "聲優（英文）",
  "i18n.zh-TW.voiceActors.ko": "聲優（韓文）",
  "stats.promotions": "突破數值",
  "stats.ascensionStat": "突破屬性",
};
function labelOf(path: string) {
  if (FIELD_LABELS[path]) return FIELD_LABELS[path];
  const effect = /^i18n\.zh-TW\.glossary\.relatedEffects\.(.+)$/.exec(path);
  if (effect) return `相關效果：${effect[1]}`;
  if (path.startsWith("stats.")) return `數值：${path.slice(6)}`;
  return path;
}

/** 選項說明用的簡短內容 */
function preview(v: unknown) {
  if (v === null || v === undefined || v === "") return "（空）";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return `${v.length} 筆`;
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

// 桌機從右側、手機從底部打開
const wide = ref(true);
let media: MediaQueryList | undefined;
const onMedia = () => (wide.value = !!media?.matches);
onMounted(() => {
  media = window.matchMedia("(min-width: 768px)");
  onMedia();
  media.addEventListener("change", onMedia);
});
onBeforeUnmount(() => media?.removeEventListener("change", onMedia));

const loading = ref(false);
const open = ref(false);
const failures = ref<{ source: string; message: string }[]>([]);
const plan = shallowRef<CharacterFetchPlan>();
const choice = ref<CharacterFetchChoice>();
const refs = ref<CharacterDraft["sourceRefs"]>({});

const searchOpen = ref(false);
const review = useSourceReview();
const successful = ref<string[]>([]);
type FetchResult =
  | { ok: true; draft: FetchedCharacter; notes: string[] }
  | { ok: false; error: string };

const fetchBase = createFetchBase<CharacterDraft>();

function run() {
  const { gameId, sourceRefs } = props.state;
  if (props.isNew || !gameId || !sourceRefs.hoyowiki) searchOpen.value = true;
  else void fetchSelected(String(gameId), sourceRefs.hoyowiki);
}

/** 向各來源擷取並與 base 比對；回傳 Yatta 的結果（新增時有產生的 slug） */
async function fetchAndPlan(base: CharacterDraft, yatta: string, hoyowiki: string | undefined) {
  plan.value = undefined;
  try {
    const asked: Record<string, string> = { yatta, ...(hoyowiki ? { hoyowiki } : {}) };
    const res = await adminFetch<Record<string, FetchResult>>("sources/fetch", {
      method: "POST",
      body: { entity: "characters", refs: asked, slug: base.slug.trim() || undefined },
    });
    failures.value = Object.entries(res).flatMap(([source, r]) =>
      r.ok ? [] : [{ source, message: r.error }],
    );
    const sources = Object.fromEntries(
      Object.entries(res).flatMap(([source, r]) => (r.ok ? [[source, r.draft]] : [])),
    ) as Partial<Record<SourceId, FetchedCharacter>>;
    if (!Object.keys(sources).length) {
      toast.add({
        color: "error",
        title: "擷取失敗",
        description: failures.value.map((f) => f.message).join("\n"),
      });
      return;
    }
    successful.value = Object.keys(sources);
    if (res.yatta?.ok && res.yatta.notes.length) {
      // 同一條目下載失敗時，保留有說明影響範圍的引言錯誤。
      failures.value = failures.value.filter((f) => f.source !== "hoyowiki");
      failures.value.push({ source: "hoyowiki", message: res.yatta.notes.join("\n") });
    }
    refs.value = sources.hoyowiki ? { hoyowiki } : {};
    plan.value = planCharacterFetch(base, sources, props.defaults);
    if (!props.isNew) plan.value.fields = plan.value.fields.filter((f) => f.path !== "gameId");
    choice.value = defaultChoice(plan.value);
    return sources.yatta as (FetchedCharacter & { slug?: string }) | undefined;
  } catch (e) {
    const err = apiError(e);
    if (err.status !== undefined && err.status !== 403)
      toast.add({ color: "error", title: "擷取失敗", description: err.message });
  }
}

async function fetchSelected(yatta: string, hoyowiki?: string) {
  loading.value = true;
  try {
    const base = fetchBase.baseOf(yatta, props.state, props.defaults);
    const fetched = await fetchAndPlan(base, yatta, hoyowiki);
    if (!plan.value) return;
    if (!props.isNew) {
      searchOpen.value = false;
      open.value = true;
      return;
    }
    // 整份資料來自 Yatta，Yatta 失敗時不填入
    if (!fetched) {
      toast.add({
        color: "error",
        title: "Yatta 擷取失敗",
        description: failures.value.find((f) => f.source === "yatta")?.message,
      });
      return;
    }
    const next = applyCharacterFetch(base, plan.value, choice.value!);
    if (!next.slug.trim()) next.slug = fetched.slug ?? "";
    next.sourceRefs = { ...next.sourceRefs, ...refs.value };
    // 實裝時間對應不到版本時留空，不沿用預設的最新版本
    const noVersion = fetched && !fetched.releasedIn;
    if (noVersion) next.releasedIn = "";
    for (const f of failures.value)
      toast.add({
        color: "warning",
        title: (SOURCE_LABELS[f.source] ?? f.source) + " 擷取失敗",
        description: f.message,
        duration: 0,
      });
    review.recordCharacter(next, plan.value, choice.value!);
    emit("apply", next);
    fetchBase.applied(yatta);
    searchOpen.value = false;
    toast.add({
      title: "已填入表單",
      description: "請檢查各分頁（實裝版本、衣裝、素材消耗中要一併新增的素材）後再儲存。",
    });
    if (!next.slug)
      toast.add({
        color: "warning",
        title: "請補填網址代稱（slug）",
        description: "來源無法自動產生代稱，請在「基本資料」填寫後再儲存。",
        duration: 0,
      });
    if (noVersion)
      toast.add({
        color: "warning",
        title: "實裝版本對應不到",
        description: "請在基本資料的「實裝版本」選單選取版本，或直接新增版本。",
        duration: 0,
      });
  } finally {
    loading.value = false;
  }
}

/** 次要來源才不同（優先來源和目前一樣）的欄位，預設收起來 */
const isSecondary = (f: FieldSuggestion) =>
  canonicalJson(f.values[f.pick]) === canonicalJson(f.current);

const fieldGroups = computed(() => {
  const fields = plan.value?.fields.filter((f) => !isSecondary(f)) ?? [];
  return props.sections
    .map((s) => ({
      ...s,
      fields: fields.filter((f) => props.sectionOf(f.path, props.state) === s.value),
    }))
    .filter((g) => g.fields.length);
});
const secondary = computed(() => plan.value?.fields.filter(isSecondary) ?? []);

const KEEP = "keep";
const optionsOf = (f: FieldSuggestion) => [
  ...Object.entries(f.values).map(([source, v]) => ({
    value: source,
    label: SOURCE_LABELS[source] ?? source,
    description: preview(v),
  })),
  { value: KEEP, label: "維持目前", description: preview(f.current) },
];
function pickField(path: string, v: unknown) {
  choice.value!.fields[path] = v === KEEP ? undefined : (v as SourceId);
}

/** 語音類型改成中文 */
const loreLabel = (label: string) =>
  label.replace("［friendship］", "［友好度］").replace("［battle］", "［戰鬥］");
/** 故事、語音的項目對應到的目前內容（新項目沒有） */
function loreCurrent(diff: { current: unknown[]; match: (number | undefined)[] }, id: string) {
  const j = diff.match[Number(id) - 1];
  return j === undefined ? undefined : diff.current[j];
}

function toggle(set: Set<string>, key: string, on: boolean | "indeterminate") {
  if (on === true) set.add(key);
  else set.delete(key);
}

const itemCount = computed(() => {
  const p = plan.value;
  if (!p) return 0;
  return (
    p.abilities.length +
    p.outfits.length +
    p.stories.items.length +
    p.voicelines.items.length +
    p.fields.length
  );
});
const refsChanged = computed(
  () =>
    canonicalJson({ ...props.state.sourceRefs, ...refs.value }) !==
    canonicalJson(props.state.sourceRefs),
);

function apply() {
  const next = applyCharacterFetch(
    JSON.parse(JSON.stringify(props.state)),
    plan.value!,
    choice.value!,
  );
  next.sourceRefs = { ...next.sourceRefs, ...refs.value };
  review.recordCharacter(next, plan.value!, choice.value!);
  emit("apply", next);
  open.value = false;
  toast.add({ title: "已填入表單", description: "確認後按「儲存」才會寫入。" });
}
</script>

<template>
  <UButton
    icon="i-lucide-download"
    label="從來源擷取"
    aria-label="從來源擷取"
    :loading="loading"
    @click="run"
  />

  <UButton
    v-if="!isNew && state.sourceRefs.hoyowiki"
    icon="i-lucide-search"
    aria-label="重新選擇來源"
    label="重選來源"
    @click="searchOpen = true"
    :disabled="loading"
  />
  <AdminSourcePicker
    v-model:open="searchOpen"
    entity="characters"
    noun="角色"
    :name="state.i18n['zh-TW'].name"
    :game-id="state.gameId"
    :wiki-id="state.sourceRefs.hoyowiki"
    :icon-url="(icon) => LUNARIS_URL + '/avataricon/' + icon + '.webp'"
    :is-new="isNew"
    :loading="loading"
    @pick="fetchSelected"
  />

  <USlideover
    v-model:open="open"
    :side="wide ? 'right' : 'bottom'"
    title="擷取結果"
    :description="`來源：${successful.map((s) => SOURCE_LABELS[s] ?? s).join('、') || '無'}`"
    :ui="{ content: wide ? 'max-w-2xl' : 'max-h-[85vh]' }"
  >
    <template #body>
      <div v-if="plan && choice" class="flex flex-col gap-6">
        <UAlert
          v-for="f in failures"
          :key="f.source"
          color="error"
          variant="subtle"
          :title="`${SOURCE_LABELS[f.source] ?? f.source} 擷取失敗`"
          :description="f.message"
        />
        <p v-if="!itemCount" class="text-sm text-muted">
          和來源一致，沒有需要更新的內容{{ refsChanged ? "；套用會記下來源 ID" : "" }}。
        </p>

        <section v-for="g in fieldGroups" :key="g.value" class="flex flex-col gap-3">
          <h3 class="font-semibold">{{ g.label }}</h3>
          <div
            v-for="f in g.fields"
            :key="f.path"
            class="rounded-lg border border-default p-3 flex flex-col gap-2"
          >
            <div class="flex items-center gap-2">
              <span class="font-medium">{{ labelOf(f.path) }}</span>
              <UBadge
                :label="f.status === 'fill' ? '來源填入' : '與資料庫不同'"
                :color="f.status === 'fill' ? 'success' : 'warning'"
                variant="subtle"
              />
            </div>
            <URadioGroup
              :model-value="choice.fields[f.path] ?? KEEP"
              :items="optionsOf(f)"
              :ui="{ description: 'whitespace-pre-wrap break-all' }"
              @update:model-value="(v) => pickField(f.path, v)"
            />
            <details
              v-if="Array.isArray(f.current) || typeof f.current === 'object'"
              class="text-sm"
            >
              <summary class="cursor-pointer text-muted">詳細差異</summary>
              <AdminDiffList
                class="pt-2"
                :entries="diffDetailed(f.current, f.values[f.pick])"
                before-label="目前"
                :after-label="SOURCE_LABELS[f.pick]"
              />
            </details>
          </div>
        </section>

        <section v-if="plan.abilities.length" class="flex flex-col gap-3">
          <h3 class="font-semibold">技能、固有天賦、命之座</h3>
          <div
            v-for="a in plan.abilities"
            :key="a.key"
            class="rounded-lg border border-default p-3 flex flex-col gap-2"
          >
            <div class="flex items-center gap-2">
              <UCheckbox
                :model-value="choice.abilities.has(a.key)"
                :label="`${KIND_LABELS[a.item.kind]} ${a.item.i18n['zh-TW'].name}${a.item.isEnhanced ? '（加強後）' : ''}`"
                @update:model-value="(v) => toggle(choice!.abilities, a.key, v)"
              />
              <UBadge
                :label="a.status === 'new' ? '新增' : '內容不同'"
                :color="a.status === 'new' ? 'success' : 'warning'"
                variant="subtle"
              />
            </div>
            <details v-if="a.current" class="text-sm">
              <summary class="cursor-pointer text-muted">詳細差異</summary>
              <AdminDiffList
                class="pt-2"
                :entries="diffDetailed(a.current, a.item)"
                before-label="目前"
                after-label="Yatta"
              />
            </details>
          </div>
        </section>

        <section v-if="plan.outfits.length" class="flex flex-col gap-3">
          <h3 class="font-semibold">衣裝</h3>
          <div
            v-for="o in plan.outfits"
            :key="o.key"
            class="rounded-lg border border-default p-3 flex flex-col gap-2"
          >
            <div class="flex items-center gap-2">
              <UCheckbox
                :model-value="choice.outfits.has(o.key)"
                :label="`${o.item.i18n['zh-TW'].name}（${o.key}）`"
                @update:model-value="(v) => toggle(choice!.outfits, o.key, v)"
              />
              <UBadge
                :label="o.status === 'new' ? '新增' : '內容不同'"
                :color="o.status === 'new' ? 'success' : 'warning'"
                variant="subtle"
              />
            </div>
            <details v-if="o.current" class="text-sm">
              <summary class="cursor-pointer text-muted">詳細差異</summary>
              <AdminDiffList
                class="pt-2"
                :entries="diffDetailed(o.current, o.item)"
                before-label="目前"
                after-label="Yatta"
              />
            </details>
          </div>
        </section>

        <section
          v-for="lore in [
            { key: 'stories' as const, label: '故事', diff: plan.stories },
            { key: 'voicelines' as const, label: '語音', diff: plan.voicelines },
          ].filter((x) => x.diff.items.length)"
          :key="lore.key"
          class="flex flex-col gap-2"
        >
          <h3 class="font-semibold">{{ lore.label }}</h3>
          <div v-for="i in lore.diff.items" :key="i.id" class="flex flex-col gap-1">
            <UCheckbox
              :model-value="choice[lore.key].has(i.id)"
              :label="loreLabel(i.label)"
              @update:model-value="(v) => toggle(choice![lore.key], i.id, v)"
            />
            <details v-if="loreCurrent(lore.diff, i.id)" class="text-sm ps-6">
              <summary class="cursor-pointer text-muted">詳細差異</summary>
              <AdminDiffList
                class="pt-2"
                :entries="
                  diffDetailed(loreCurrent(lore.diff, i.id), lore.diff.generated[Number(i.id) - 1])
                "
                before-label="目前"
                after-label="Yatta"
              />
            </details>
          </div>
        </section>

        <details v-if="secondary.length" class="text-sm">
          <summary class="cursor-pointer text-muted">
            只有其他來源不同的欄位（{{ secondary.length }}），預設維持目前的值
          </summary>
          <div class="flex flex-col gap-3 pt-3">
            <div
              v-for="f in secondary"
              :key="f.path"
              class="rounded-lg border border-default p-3 flex flex-col gap-2"
            >
              <span class="font-medium">{{ labelOf(f.path) }}</span>
              <URadioGroup
                :model-value="choice.fields[f.path] ?? KEEP"
                :items="optionsOf(f)"
                :ui="{ description: 'whitespace-pre-wrap break-all' }"
                @update:model-value="(v) => pickField(f.path, v)"
              />
            </div>
          </div>
        </details>
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton label="取消" @click="open = false" />
        <UButton
          label="填入表單"
          color="primary"
          variant="solid"
          :disabled="!itemCount && !refsChanged"
          @click="apply"
        />
      </div>
    </template>
  </USlideover>
</template>
