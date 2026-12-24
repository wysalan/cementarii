<script setup lang="ts">
import { diffDetailed } from "#shared/admin/diff";
import {
  applySuggestions,
  type FieldSuggestion,
  type SourceId,
  suggestFields,
} from "#shared/sources/suggest";

/**
 * 從 Yatta 擷取（武器、聖遺物、素材）：逐欄列出與目前資料不同的地方，挑選後填入表單（不會直接儲存）。
 * 新增時先以名稱搜尋候選，選好後整份填入
 */
type Draft = {
  id: number;
  slug?: string;
  releasedIn?: string | null;
  i18n: { "zh-TW": { name: string } };
};
const props = defineProps<{
  entity: "weapons" | "artifacts" | "materials";
  noun: string;
  state: Draft;
  defaults?: Draft;
  isNew: boolean;
  sections: { label: string; value: string }[];
  sectionOf: (path: string) => string;
  labelOf: (path: string) => string;
  iconUrl: (icon: string) => string;
}>();
const emit = defineEmits<{ apply: [next: Draft] }>();

const adminFetch = useAdminApi();
const toast = useToast();

// 表單另外處理、不列入比對的欄位
const SKIPPED = new Set(["slug", "status", "sourceRefs"]);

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

type FetchResult =
  | { ok: true; draft: Record<string, unknown>; notes: string[] }
  | { ok: false; error: string };

const loading = ref(false);
const open = ref(false);
const notes = ref<string[]>([]);
const fields = shallowRef<FieldSuggestion[]>([]);
const picks = ref<Record<string, SourceId | undefined>>({});
const review = useSourceReview();
const fetchBase = createFetchBase<Draft>();

/** 擷取 Yatta 並與 base 比對；回傳擷取到的資料（失敗時為 undefined） */
async function fetchAndPlan(base: Draft, ref: string) {
  try {
    const res = await adminFetch<Record<string, FetchResult>>("sources/fetch", {
      method: "POST",
      body: { entity: props.entity, refs: { yatta: ref }, slug: base.slug || undefined },
    });
    const r = res.yatta;
    if (!r?.ok) {
      toast.add({ color: "error", title: "擷取失敗", description: r?.error });
      return;
    }
    notes.value = r.notes;
    fields.value = suggestFields(
      base,
      { yatta: r.draft },
      () => ["yatta"],
      "",
      props.defaults,
    ).filter((f) => (props.isNew || f.path !== "id") && !SKIPPED.has(f.path.split(".")[0]!));
    picks.value = Object.fromEntries(fields.value.map((f) => [f.path, f.pick]));
    return r.draft;
  } catch (e) {
    const err = apiError(e);
    if (err.status !== undefined && err.status !== 403)
      toast.add({ color: "error", title: "擷取失敗", description: err.message });
  }
}

const groups = computed(() =>
  props.sections
    .map((s) => ({ ...s, fields: fields.value.filter((f) => props.sectionOf(f.path) === s.value) }))
    .filter((g) => g.fields.length),
);

const KEEP = "keep";
const optionsOf = (f: FieldSuggestion) => [
  ...Object.entries(f.values).map(([source, v]) => ({
    value: source,
    label: source === "yatta" ? "Yatta" : source,
    description: preview(v),
  })),
  { value: KEEP, label: "維持目前", description: preview(f.current) },
];
const pick = (path: string, v: unknown) =>
  (picks.value[path] = v === KEEP ? undefined : (v as SourceId));

function next(base: Draft) {
  review.record(fields.value);
  return applySuggestions(base, fields.value, picks.value);
}

function apply() {
  emit("apply", next(JSON.parse(JSON.stringify(props.state))));
  open.value = false;
  toast.add({ title: "已填入表單", description: "確認後按「儲存」才會寫入。" });
}

const searchOpen = ref(false);
async function fetchSelected(id: string) {
  loading.value = true;
  try {
    const base = fetchBase.baseOf(id, props.state, props.defaults);
    const draft = await fetchAndPlan(base, id);
    if (!draft) return;
    searchOpen.value = false;
    if (!props.isNew) {
      open.value = true;
      return;
    }
    const n = next(base);
    if (!n.slug && typeof draft.slug === "string") n.slug = draft.slug;
    if (
      !draft.releasedIn &&
      props.defaults &&
      n.releasedIn === props.defaults.releasedIn &&
      props.entity !== "materials"
    )
      n.releasedIn = "";
    emit("apply", n);
    fetchBase.applied(id);
    toast.add({
      title: "已填入表單",
      description:
        props.entity === "materials"
          ? "請確認素材分類與圖示後再儲存。"
          : `請確認${props.noun}的網址代稱與實裝版本後再儲存。`,
    });
    for (const note of notes.value)
      toast.add({ color: "warning", title: "需要手動處理", description: note, duration: 0 });
  } finally {
    loading.value = false;
  }
}

const sameAsSource = computed(() => !fields.value.length);
</script>

<template>
  <UButton
    icon="i-lucide-download"
    label="從來源擷取"
    aria-label="從來源擷取"
    :loading="loading"
    @click="searchOpen = true"
  />

  <AdminSourcePicker
    v-model:open="searchOpen"
    :entity="entity"
    :noun="noun"
    :name="state.i18n['zh-TW'].name"
    :game-id="state.id"
    :icon-url="iconUrl"
    :is-new="isNew"
    :loading="loading"
    @pick="fetchSelected"
  />

  <USlideover
    v-model:open="open"
    :side="wide ? 'right' : 'bottom'"
    title="擷取結果"
    description="來源：Yatta"
    :ui="{ content: wide ? 'max-w-2xl' : 'max-h-[85vh]' }"
  >
    <template #body>
      <div class="flex flex-col gap-6">
        <UAlert
          v-for="n in notes"
          :key="n"
          color="warning"
          variant="subtle"
          title="需要手動處理"
          :description="n"
        />
        <p v-if="sameAsSource" class="text-sm text-muted">和來源一致，沒有需要更新的內容。</p>
        <section v-for="g in groups" :key="g.value" class="flex flex-col gap-3">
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
              :model-value="picks[f.path] ?? KEEP"
              :items="optionsOf(f)"
              :ui="{ description: 'whitespace-pre-wrap break-all' }"
              @update:model-value="(v) => pick(f.path, v)"
            />
            <details
              v-if="Array.isArray(f.current) || typeof f.current === 'object'"
              class="text-sm"
            >
              <summary class="cursor-pointer text-muted">詳細差異</summary>
              <AdminDiffList
                class="pt-2"
                :entries="diffDetailed(f.current, f.values.yatta)"
                before-label="目前"
                after-label="Yatta"
              />
            </details>
          </div>
        </section>
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton label="取消" @click="open = false" />
        <UButton
          label="填入表單"
          color="primary"
          variant="solid"
          :disabled="sameAsSource"
          @click="apply"
        />
      </div>
    </template>
  </USlideover>
</template>
