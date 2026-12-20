<script setup lang="ts">
import { diffDetailed } from "#shared/admin/diff";
import type { CharacterDraft } from "#shared/admin/schemas";
import type { SourceCandidate } from "#shared/sources/adapters";
import { travelerOf } from "#shared/sources/character";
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

/** Yatta 的 ID：已記下的，或依遊戲 ID 推算（旅行者加上元素） */
function yattaRef() {
  const s = props.state;
  if (s.sourceRefs.yatta !== undefined) return String(s.sourceRefs.yatta);
  if (!s.gameId) return undefined;
  const traveler = travelerOf(s.slug);
  return traveler ? `${s.gameId}-${traveler.element}` : String(s.gameId);
}

/** HoYoWiki 的 ID：已記下的，或以名稱搜尋完全相同的條目 */
async function hoyowikiRef() {
  if (props.state.sourceRefs.hoyowiki) return props.state.sourceRefs.hoyowiki;
  const name = props.state.i18n["zh-TW"].name.trim();
  if (!name) return undefined;
  const res = await adminFetch<
    Record<string, { ok: boolean; items?: { ref: string; name: string }[] }>
  >("sources/search", { query: { entity: "characters", q: name } }).catch(() => undefined);
  return res?.hoyowiki?.items?.find((x) => x.name === name)?.ref;
}

type FetchResult = { ok: true; draft: FetchedCharacter } | { ok: false; error: string };

async function run() {
  if (props.isNew) {
    query.value = props.state.i18n["zh-TW"].name;
    searchOpen.value = true;
    if (query.value) await search();
    return;
  }
  const yatta = yattaRef();
  if (!props.state.slug || !yatta) {
    toast.add({ color: "error", title: "先填 slug 與遊戲 ID 才能擷取" });
    return;
  }
  loading.value = true;
  try {
    await fetchAndPlan(yatta, await hoyowikiRef());
    if (plan.value) open.value = true;
  } finally {
    loading.value = false;
  }
}

/** 向各來源擷取並與目前的資料比對；回傳 Yatta 的結果（新增時有產生的 slug） */
async function fetchAndPlan(yatta: string, hoyowiki: string | undefined) {
  plan.value = undefined;
  try {
    const asked: Record<string, string> = { yatta, ...(hoyowiki ? { hoyowiki } : {}) };
    const res = await adminFetch<Record<string, FetchResult>>("sources/fetch", {
      method: "POST",
      body: { entity: "characters", refs: asked, slug: props.state.slug || undefined },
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
    // 只記下成功的來源；Yatta 的 ID 是純數字時存成數字
    refs.value = {
      ...(sources.yatta ? { yatta: /^\d+$/.test(yatta) ? Number(yatta) : yatta } : {}),
      ...(sources.hoyowiki ? { hoyowiki } : {}),
    };
    plan.value = planCharacterFetch(JSON.parse(JSON.stringify(props.state)), sources);
    choice.value = defaultChoice(plan.value);
    return sources.yatta as (FetchedCharacter & { slug?: string }) | undefined;
  } catch (e) {
    const err = apiError(e);
    if (err.status !== undefined && err.status !== 403)
      toast.add({ color: "error", title: "擷取失敗", description: err.message });
  }
}

// 新增：以名稱搜尋候選，選好 Yatta（必選）與 HoYoWiki（名稱相同的自動選）後整份填入
const searchOpen = ref(false);
const query = ref("");
const searching = ref(false);
const candidates = ref<Record<string, SourceCandidate[]>>({});
const picked = ref<Record<string, string | undefined>>({});

async function search() {
  if (!query.value.trim()) return;
  searching.value = true;
  try {
    const res = await adminFetch<Record<string, { ok: boolean; items?: SourceCandidate[] }>>(
      "sources/search",
      { query: { entity: "characters", q: query.value.trim() } },
    );
    candidates.value = Object.fromEntries(
      Object.entries(res).map(([source, r]) => [source, r.items ?? []]),
    );
    const yatta = candidates.value.yatta ?? [];
    picked.value = { yatta: yatta.length === 1 ? yatta[0]!.ref : undefined };
    matchHoyowiki();
  } catch (e) {
    const err = apiError(e);
    if (err.status !== undefined && err.status !== 403)
      toast.add({ color: "error", title: "搜尋失敗", description: err.message });
  } finally {
    searching.value = false;
  }
}
/** HoYoWiki 自動選名稱與 Yatta 候選相同的條目 */
function matchHoyowiki() {
  const name = candidates.value.yatta?.find((c) => c.ref === picked.value.yatta)?.name;
  picked.value.hoyowiki = candidates.value.hoyowiki?.find((c) => c.name === name)?.ref;
}
function pickYatta(ref: string) {
  picked.value.yatta = ref;
  matchHoyowiki();
}

async function fillNew() {
  const yatta = picked.value.yatta;
  if (!yatta) return;
  loading.value = true;
  try {
    const fetched = await fetchAndPlan(yatta, picked.value.hoyowiki);
    if (!plan.value) return;
    // 整份資料來自 Yatta，Yatta 失敗時不填入
    if (!fetched) {
      toast.add({
        color: "error",
        title: "Yatta 擷取失敗",
        description: failures.value.find((f) => f.source === "yatta")?.message,
      });
      return;
    }
    const next = applyCharacterFetch(
      JSON.parse(JSON.stringify(props.state)),
      plan.value,
      choice.value!,
    );
    if (!next.slug && fetched?.slug) next.slug = fetched.slug;
    next.sourceRefs = { ...next.sourceRefs, ...refs.value };
    // 實裝時間對應不到版本時留空，不沿用預設的最新版本
    const noVersion = fetched && !fetched.releasedIn;
    if (noVersion) next.releasedIn = "";
    emit("apply", next);
    searchOpen.value = false;
    toast.add({
      title: "已填入表單",
      description: "請檢查各分頁（實裝版本、衣裝、素材消耗中要一併新增的素材）後再儲存。",
    });
    if (noVersion)
      toast.add({
        color: "warning",
        title: "實裝版本對應不到",
        description:
          "實裝時間晚於目前所有版本。請在新分頁的「遊戲版本」新增版本，回到這頁後再選擇（版本清單會自動更新）。",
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
    p.fields.length -
    secondary.value.length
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
    :ui="{ label: 'hidden sm:inline' }"
    @click="run"
  />

  <UModal v-model:open="searchOpen" title="從來源建立角色">
    <template #body>
      <div class="flex flex-col gap-4">
        <form class="flex gap-2" @submit.prevent="search">
          <UInput
            v-model="query"
            icon="i-lucide-search"
            placeholder="角色名稱或遊戲 ID"
            class="flex-1"
            autofocus
          />
          <UButton type="submit" label="搜尋" :loading="searching" />
        </form>
        <section v-for="source in ['yatta', 'hoyowiki']" :key="source" class="flex flex-col gap-1">
          <h3 class="text-sm font-semibold">
            {{ SOURCE_LABELS[source]
            }}{{ source === "yatta" ? "（必選）" : "（選填，補技能引言）" }}
          </h3>
          <p v-if="!candidates[source]?.length" class="text-sm text-muted">沒有候選</p>
          <button
            v-for="c in candidates[source]"
            :key="c.ref"
            type="button"
            class="flex items-center gap-3 rounded-md p-2 text-start hover:bg-elevated"
            :class="picked[source] === c.ref ? 'bg-primary/10 ring-1 ring-primary' : ''"
            @click="
              source === 'yatta'
                ? pickYatta(c.ref)
                : (picked.hoyowiki = picked.hoyowiki === c.ref ? undefined : c.ref)
            "
          >
            <img
              v-if="c.icon"
              :src="source === 'yatta' ? `${LUNARIS_URL}/avataricon/${c.icon}.webp` : c.icon"
              alt=""
              class="size-10 rounded-full bg-elevated"
            />
            <span class="flex-1">{{ c.name }}</span>
            <span class="text-xs text-muted">{{ c.note ?? c.ref }}</span>
          </button>
        </section>
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton label="取消" @click="searchOpen = false" />
        <UButton
          label="擷取並填入"
          color="primary"
          variant="solid"
          :loading="loading"
          :disabled="!picked.yatta"
          @click="fillNew"
        />
      </div>
    </template>
  </UModal>

  <USlideover
    v-model:open="open"
    :side="wide ? 'right' : 'bottom'"
    title="擷取結果"
    :description="`來源：${
      Object.keys(refs)
        .map((s) => SOURCE_LABELS[s] ?? s)
        .join('、') || '無'
    }`"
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
