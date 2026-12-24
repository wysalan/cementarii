<script setup lang="ts">
import type { InternalApi } from "nitropack/types";
import { MATERIAL_CATEGORIES } from "#shared/admin/schemas";

definePageMeta({ layout: "admin" });
type Preview = InternalApi["/api/dashboard/changelog"]["get"];
type Row = Preview["items"][number] & {
  selected: boolean;
  created: boolean;
  error: string;
  slug: string;
  category?: string;
  notes: string[];
};
const labels = { characters: "角色", weapons: "武器", artifacts: "聖遺物", materials: "素材" };
const categories = Object.entries(MATERIAL_CATEGORIES).map(([value, label]) => ({ value, label }));
const api = useAdminApi();
const version = ref("");
const choices = ref<string[]>([]);
const preview = ref<Preview>();
const releasedOn = ref("");
const rows = ref<Row[]>([]);
const loading = ref(true);
const running = ref(false);
const current = ref<Row>();
const error = ref("");
const progress = ref(0);
const total = ref(0);
const pending = computed(() => rows.value.filter((row) => !row.skip && !row.existing));
const eligible = computed(() => pending.value.filter((row) => !row.manualCategory || row.category));
const selected = computed(() => eligible.value.filter((row) => row.selected));
const groups = computed(() =>
  Object.entries(labels)
    .map(([kind, label]) => ({ label, entries: rows.value.filter((r) => r.kind === kind) }))
    .filter((g) => g.entries.length),
);
const created = computed(() => rows.value.filter((r) => r.created).length);
const failed = computed(() => rows.value.filter((r) => r.error).length);
const cancelled = ref(false);
onBeforeUnmount(() => {
  cancelled.value = true;
});
onMounted(() => load());
async function load() {
  if (running.value) return;
  version.value = version.value.trim();
  if (version.value && !/^\d+\.\d+$/.test(version.value)) {
    error.value = "請輸入正確的版本號，例如 7.3";
    return;
  }
  loading.value = true;
  error.value = "";
  preview.value = undefined;
  rows.value = [];
  total.value = 0;
  try {
    const data = await api<Preview>("changelog", {
      query: { version: version.value.trim() || undefined },
    });
    preview.value = data;
    choices.value = data.versions;
    version.value = data.version;
    releasedOn.value = data.releasedOn ?? "";
    rows.value = data.items.map((row) => ({
      ...row,
      selected: !row.existing && !row.skip && !row.manualCategory,
      created: false,
      slug: "",
      error: "",
      notes: [],
    }));
  } catch (e) {
    error.value = apiError(e).message;
  } finally {
    loading.value = false;
  }
}
async function run(queue: Row[]) {
  const plan = preview.value;
  if (!plan || plan.version !== version.value || running.value) return;
  running.value = true;
  error.value = "";
  cancelled.value = false;
  progress.value = 0;
  total.value = queue.length;
  try {
    if (!plan.exists) {
      await api("versions", {
        method: "POST",
        body: { data: { version: plan.version, releasedOn: releasedOn.value || null } },
      });
      plan.exists = true;
    }
    // 先建立素材，後續角色及武器才能引用。每筆獨立提交，失敗不影響後續項目。
    for (const row of [...queue].sort(
      (a, b) => Number(b.kind === "materials") - Number(a.kind === "materials"),
    )) {
      if (cancelled.value) break;
      current.value = row;
      row.error = "";
      try {
        const saved = await api<InternalApi["/api/dashboard/changelog"]["post"]>("changelog", {
          method: "POST",
          body: {
            version: plan.version,
            kind: row.kind,
            ref: row.ref,
            slug: row.slug.trim() || undefined,
            category: row.category,
          },
        });
        row.existing = saved.id;
        row.created = saved.created;
        row.notes = saved.notes;
        row.selected = false;
      } catch (e) {
        const err = apiError(e);
        row.error = err.message;
        if (Array.isArray(err.data) && err.data[0]?.path) row.error += `（${err.data[0].path}）`;
        if (!err.status || err.status === 401 || err.status === 403) break;
      }
      progress.value++;
    }
  } catch (e) {
    error.value = apiError(e).message;
  } finally {
    running.value = false;
    current.value = undefined;
  }
}
</script>

<template>
  <AdminPanel title="版本匯入">
    <section class="rounded-xl border border-default bg-default p-4 sm:p-6 space-y-4">
      <div class="flex flex-wrap items-end gap-3">
        <UFormField label="遊戲版本" class="min-w-0 flex-1 sm:max-w-56">
          <UInputMenu
            v-model="version"
            :items="choices"
            mode="autocomplete"
            placeholder="留空查詢最新版"
            :disabled="loading || running"
            class="w-full"
            @keydown.enter="!loading && load()"
          />
        </UFormField>
        <UButton
          label="查詢更新"
          icon="i-lucide-refresh-cw"
          :loading="loading"
          :disabled="running || loading"
          @click="load"
        />
        <UButton
          v-if="preview?.exists"
          :to="`/dashboard/versions/${preview.version}`"
          variant="link"
          :label="`查看 ${preview.version} 版本內容`"
        />
      </div>
      <p class="text-sm text-muted">
        僅新增勾選的資料，已存在的項目會略過。角色、武器與聖遺物以草稿儲存，素材直接建檔。圖片請在編輯頁補齊。
      </p>
      <UAlert v-if="error" color="error" :title="error" />
      <p v-if="loading" role="status">正在比對 Yatta 與資料庫…</p>
      <template v-else-if="preview && preview.version === version">
        <UFormField
          v-if="!preview.exists"
          :label="`新增 ${version} 版 · 更新日期`"
          help="匯入時一併建立版本，日期可留空後補。"
        >
          <UInput v-model="releasedOn" type="date" :disabled="running" />
        </UFormField>
        <div class="border-t border-default pt-4 flex flex-wrap items-center gap-3">
          <UCheckbox
            label="全選待新增項目"
            :disabled="running || !eligible.length"
            :model-value="
              selected.length === 0
                ? false
                : selected.length === eligible.length
                  ? true
                  : 'indeterminate'
            "
            @update:model-value="(v) => eligible.forEach((r) => (r.selected = v === true))"
          />
          <span class="text-sm text-muted"
            >已存在 {{ rows.filter((r) => r.existing && !r.created).length }} · 待新增
            {{ pending.length }}</span
          >
          <UButton
            class="sm:ms-auto"
            icon="i-lucide-import"
            :disabled="running || (!selected.length && preview.exists)"
            :loading="running"
            :label="
              selected.length
                ? `一鍵新增（${selected.length}）`
                : preview.exists
                  ? '未選取新增項目'
                  : '建立版本'
            "
            @click="run(selected)"
          />
          <UButton
            v-if="running"
            variant="outline"
            :disabled="cancelled"
            label="完成此筆後停止"
            @click="cancelled = true"
          />
        </div>
        <div v-if="total" role="status" class="space-y-2 text-sm">
          <UProgress v-if="running" :model-value="progress" :max="total" />
          <p>
            {{
              running ? `處理中 ${progress} / ${total} · ${current?.name ?? "建立版本"} · ` : ""
            }}已新增 {{ created }} 筆，失敗 {{ failed }} 筆
          </p>
        </div>
        <p v-if="preview.ignored.length" class="text-xs text-muted wrap-break-word">
          未支援的 Yatta 分類已略過（{{ preview.ignored.join("、") }}）。
        </p>
      </template>
      <p v-else-if="preview" class="text-sm text-muted">請查詢新版本後再匯入。</p>
    </section>
    <template v-if="preview && preview.version === version">
      <section
        v-for="g of groups"
        :key="g.label"
        class="rounded-xl border border-default bg-default px-4 sm:px-6"
      >
        <h2 class="font-semibold py-4">{{ g.label }} · {{ g.entries.length }}</h2>
        <div
          v-for="row of g.entries"
          :key="row.ref"
          class="flex flex-col gap-3 py-4 border-t border-default"
        >
          <div class="flex items-center gap-3">
            <UCheckbox
              v-model="row.selected"
              :disabled="
                !!row.existing || row.skip || running || (!!row.manualCategory && !row.category)
              "
              :aria-label="row.name"
            />
            <div class="min-w-0 flex-1">
              <NuxtLink
                v-if="row.existing"
                :to="`/dashboard/${row.kind}/${encodeURIComponent(row.existing)}`"
                class="text-primary hover:underline"
                >{{ row.name }}</NuxtLink
              >
              <span v-else class="font-medium">{{ row.name }}</span>
              <p class="text-xs text-muted mt-1">{{ row.ref }}</p>
            </div>
            <UBadge
              variant="subtle"
              :color="row.error ? 'error' : row.created ? 'success' : 'neutral'"
              :label="
                current === row
                  ? '處理中'
                  : row.created
                    ? '已新增'
                    : row.existing
                      ? '已存在'
                      : row.skip
                        ? '已略過'
                        : row.error
                          ? '失敗'
                          : '待新增'
              "
            />
          </div>
          <p v-for="note in row.notes" :key="note" class="text-warning text-sm">{{ note }}</p>
          <template v-if="row.error || (row.manualCategory && !row.existing)">
            <p v-if="row.manualCategory" class="text-warning text-sm">
              來源分類為「{{ row.manualCategory }}」，請指定對應分類後再匯入，或保留未勾選。
            </p>
            <p v-if="row.error" class="text-error text-sm wrap-break-word">{{ row.error }}</p>
            <div class="flex flex-wrap gap-3">
              <USelect
                v-if="row.kind === 'materials'"
                v-model="row.category"
                @update:model-value="row.selected = true"
                :items="categories"
                placeholder="手動指定素材分類"
                :disabled="running"
              />
              <UInput v-else v-model="row.slug" placeholder="手動指定 slug" :disabled="running" />
              <UButton
                v-if="row.error"
                label="重試"
                variant="outline"
                :disabled="running"
                @click="run([row])"
              />
            </div>
          </template>
        </div>
      </section>
    </template>
  </AdminPanel>
</template>
