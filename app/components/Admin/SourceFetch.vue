<script setup lang="ts">
import { diffDetailed } from "#shared/admin/diff";
import type { SourceCandidate } from "#shared/sources/adapters";
import {
  applySuggestions,
  type FieldSuggestion,
  type SourceId,
  suggestFields,
} from "#shared/sources/suggest";

/**
 * 從 Yatta 擷取（武器、聖遺物）：逐欄列出與目前資料不同的地方，挑選後填入表單（不會直接儲存）。
 * 新增時先以名稱搜尋候選，選好後整份填入
 */
type Draft = {
  id: number;
  slug: string;
  sourceRefs: { yatta?: number | string; hoyowiki?: string };
};
const props = defineProps<{
  entity: "weapons" | "artifacts";
  noun: string;
  state: Draft;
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
const yattaId = ref<number>();

/** 擷取 Yatta 並與目前的資料比對；回傳擷取到的資料（失敗時為 undefined） */
async function fetchAndPlan(ref: string) {
  try {
    const res = await adminFetch<Record<string, FetchResult>>("sources/fetch", {
      method: "POST",
      body: { entity: props.entity, refs: { yatta: ref }, slug: props.state.slug || undefined },
    });
    const r = res.yatta;
    if (!r?.ok) {
      toast.add({ color: "error", title: "擷取失敗", description: r?.error });
      return;
    }
    notes.value = r.notes;
    yattaId.value = Number(ref);
    fields.value = suggestFields(
      JSON.parse(JSON.stringify(props.state)),
      { yatta: r.draft },
      () => ["yatta"],
    ).filter((f) => !SKIPPED.has(f.path.split(".")[0]!));
    picks.value = Object.fromEntries(fields.value.map((f) => [f.path, f.pick]));
    return r.draft;
  } catch (e) {
    const err = apiError(e);
    if (err.status !== undefined && err.status !== 403)
      toast.add({ color: "error", title: "擷取失敗", description: err.message });
  }
}

async function run() {
  if (props.isNew) {
    searchOpen.value = true;
    return;
  }
  const ref = String(props.state.sourceRefs.yatta ?? props.state.id ?? "");
  if (!ref || ref === "0") {
    toast.add({ color: "error", title: "先填遊戲 ID 才能擷取" });
    return;
  }
  loading.value = true;
  try {
    if (await fetchAndPlan(ref)) open.value = true;
  } finally {
    loading.value = false;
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

const refsChanged = computed(() => props.state.sourceRefs.yatta !== yattaId.value);

function next() {
  const n = applySuggestions(
    JSON.parse(JSON.stringify(props.state)) as Draft,
    fields.value,
    picks.value,
  );
  n.sourceRefs = { ...n.sourceRefs, yatta: yattaId.value };
  return n;
}

function apply() {
  emit("apply", next());
  open.value = false;
  toast.add({ title: "已填入表單", description: "確認後按「儲存」才會寫入。" });
}

// 新增：以名稱搜尋 Yatta 的候選，選好後整份填入
const searchOpen = ref(false);
const query = ref("");
const searching = ref(false);
const candidates = ref<SourceCandidate[]>([]);
const picked = ref<string>();

async function search() {
  if (!query.value.trim()) return;
  searching.value = true;
  try {
    const res = await adminFetch<Record<string, { ok: boolean; items?: SourceCandidate[] }>>(
      "sources/search",
      { query: { entity: props.entity, q: query.value.trim() } },
    );
    candidates.value = res.yatta?.items ?? [];
    picked.value = candidates.value.length === 1 ? candidates.value[0]!.ref : undefined;
  } catch (e) {
    const err = apiError(e);
    if (err.status !== undefined && err.status !== 403)
      toast.add({ color: "error", title: "搜尋失敗", description: err.message });
  } finally {
    searching.value = false;
  }
}

async function fillNew() {
  if (!picked.value) return;
  loading.value = true;
  try {
    const draft = await fetchAndPlan(picked.value);
    if (!draft) return;
    const n = next();
    if (!n.slug && typeof draft.slug === "string") n.slug = draft.slug;
    emit("apply", n);
    searchOpen.value = false;
    toast.add({
      title: "已填入表單",
      description: `Yatta 沒有${props.noun}的實裝版本，請確認「實裝版本」後再儲存。`,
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
    :ui="{ label: 'hidden sm:inline' }"
    @click="run"
  />

  <UModal v-model:open="searchOpen" :title="`從 Yatta 建立${noun}`">
    <template #body>
      <div class="flex flex-col gap-4">
        <form class="flex gap-2" @submit.prevent="search">
          <UInput
            v-model="query"
            icon="i-lucide-search"
            :placeholder="`${noun}名稱或遊戲 ID`"
            class="flex-1"
            autofocus
          />
          <UButton type="submit" label="搜尋" :loading="searching" />
        </form>
        <p v-if="!candidates.length" class="text-sm text-muted">沒有候選</p>
        <div class="flex flex-col gap-1">
          <button
            v-for="c in candidates"
            :key="c.ref"
            type="button"
            class="flex items-center gap-3 rounded-md p-2 text-start hover:bg-elevated"
            :class="picked === c.ref ? 'bg-primary/10 ring-1 ring-primary' : ''"
            @click="picked = c.ref"
          >
            <img v-if="c.icon" :src="iconUrl(c.icon)" alt="" class="size-10 bg-elevated rounded" />
            <span class="flex-1">{{ c.name }}</span>
            <span class="text-xs text-muted">{{ c.note ?? c.ref }}</span>
          </button>
        </div>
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
          :disabled="!picked"
          @click="fillNew"
        />
      </div>
    </template>
  </UModal>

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
        <p v-if="sameAsSource" class="text-sm text-muted">
          和來源一致，沒有需要更新的內容{{ refsChanged ? "；套用會記下來源 ID" : "" }}。
        </p>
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
          :disabled="sameAsSource && !refsChanged"
          @click="apply"
        />
      </div>
    </template>
  </USlideover>
</template>
