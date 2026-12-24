<script setup lang="ts" generic="T extends object">
import type { z } from "zod";
import type { CheckIssue } from "#shared/admin/checks";
import { draftAssets } from "#shared/sources/assets";
import type { MaterialDraft } from "#shared/admin/schemas";
import { diffValues } from "#shared/admin/diff";

/**
 * 後台編輯頁的外框：載入整份資料、儲存列、刪除、發布、離開提醒、歷史紀錄
 * 欄位由預設 slot 提供，綁定 slot 傳出的 `state`；有 sections 時分成多個分頁，slot 依 `section` 顯示對應的欄位
 */
const props = defineProps<{
  /** API 的資料類別，例如 materials */
  entity: string;
  /** 沒有時是新增 */
  id?: string;
  title: string;
  schema: z.ZodType<T>;
  /** 新增時的初始值 */
  empty: () => T;
  idOf: (data: T) => string | number;
  /** 編輯內容的分頁；沒有時只有一頁 */
  sections?: { label: string; value: string }[];
  /** 欄位路徑屬於哪個分頁，用來在分頁上標出錯誤數 */
  sectionOf?: (path: string, state: T) => string;
  /** 有發布狀態（state.status） */
  publishable?: boolean;
  /** 儲存時一併新增的其他資料（例如角色用到的新素材） */
  related?: (state: T) => Related[];
}>();
type Related = { entity: string; data: unknown };
const emit = defineEmits<{ saved: [related: Related[]] }>();

defineSlots<{
  default(props: { state: T; isNew: boolean; section: string }): unknown;
  /** 標題列的其他按鈕（例如從來源擷取） */
  actions(props: { state: T; isNew: boolean; defaults?: T }): unknown;
}>();

const listPath = computed(() => {
  const base = "/dashboard/" + props.entity;
  const previous = import.meta.client ? window.history.state?.back : undefined;
  return typeof previous === "string" && previous.startsWith(base + "?") ? previous : base;
});
const adminFetch = useAdminApi();
const toast = useToast();
const form = useTemplateRef("form");

const clone = (v: T): T => JSON.parse(JSON.stringify(v));
const path = computed(() => `${props.entity}/${encodeURIComponent(props.id ?? "")}`);
const isNew = computed(() => props.id === undefined);

const original = ref<T>();
const displayTitle = computed(() => {
  const saved = original.value as { i18n?: { "zh-TW"?: { name?: string } } } | undefined;
  const name = saved?.i18n?.["zh-TW"]?.name;
  return name && !isNew.value ? name : props.title;
});
const state = ref<T>();
const hash = ref<string>();
const restoredFrom = ref<number>();
const loadError = ref<string>();
const images = computed(() =>
  state.value
    ? draftAssets(
        props.entity,
        state.value,
        (props.related?.(state.value) ?? [])
          .filter((r) => r.entity === "materials")
          .map((r) => r.data as MaterialDraft),
      )
    : [],
);
const assets = provideEditorAssets(images);
const review = provideSourceReview(state);
const saving = ref(false);
const publishing = ref(false);
/** 完成後會以伺服器的內容取代整份表單，期間不能編輯 */
const locked = computed(() => saving.value || publishing.value);
const busy = computed(() => locked.value || assets.converting.size > 0);

function apply(data: T, newHash?: string) {
  assets.clear();
  review.clear();
  original.value = clone(data);
  state.value = clone(data);
  hash.value = newHash;
  restoredFrom.value = undefined;
}

async function load() {
  if (isNew.value) return apply(props.empty());
  try {
    const res = await adminFetch<{ data: T; hash: string }>(path.value);
    apply(res.data, res.hash);
  } catch (e) {
    loadError.value = apiError(e).message;
  }
}
await load();

const changes = computed(() => [
  ...(original.value && state.value ? diffValues(original.value, state.value) : []),
  ...Array.from(assets.pending, ([target, image]) => ({
    path: target,
    before: assets.present.value[target] ? "原圖" : undefined,
    after: image.file ? "上傳替換" : "從 lunaris 擷取",
  })),
]);
const dirty = computed(() => changes.value.length > 0 || restoredFrom.value !== undefined);

function revert() {
  if (original.value) apply(original.value, hash.value);
}

// 發布前檢查的結果（發布時，或已發布的資料儲存時）
const check = reactive({
  open: false,
  mode: "publish" as "publish" | "save" | "saved",
  issues: [] as CheckIssue[],
});
function showCheck(mode: typeof check.mode, issues: CheckIssue[]) {
  Object.assign(check, { open: true, mode, issues });
}
/** 422 是檢查沒通過，回傳檢查結果 */
const checkIssuesOf = (err: { status?: number; data?: unknown }) =>
  err.status === 422 ? (err.data as { issues?: CheckIssue[] } | undefined)?.issues : undefined;
function jumpTo(path: string) {
  if (props.sectionOf && state.value) tab.value = props.sectionOf(path, state.value);
}

// 儲存
async function save() {
  if (!state.value || busy.value) return;
  saving.value = true;
  const related = props.related?.(state.value) ?? [];
  try {
    const res = await adminFetch<{ data: T; hash: string; warnings?: CheckIssue[] }>(
      isNew.value ? props.entity : path.value,
      {
        method: isNew.value ? "POST" : "PUT",
        body: assets.body({
          data: state.value,
          hash: hash.value,
          restoredFrom: restoredFrom.value,
          ...(related.length ? { related } : {}),
        }),
      },
    );
    assets.saved();
    apply(res.data, res.hash);
    emit("saved", related);
    const warnings = res.warnings ?? [];
    toast.add({
      color: warnings.length ? "warning" : "success",
      title: "已儲存",
      description: warnings.length ? `還有 ${warnings.length} 項警告` : undefined,
      actions: warnings.length
        ? [{ label: "查看", onClick: () => showCheck("saved", warnings) }]
        : undefined,
    });
    if (isNew.value)
      await navigateTo(`/dashboard/${props.entity}/${encodeURIComponent(props.idOf(res.data))}`, {
        replace: true,
      });
  } catch (e) {
    const err = apiError(e);
    const issues = checkIssuesOf(err);
    if (issues) showCheck("save", issues);
    else if (err.status === 400 && Array.isArray(err.data)) {
      const errors = (err.data as FieldIssue[]).map((i) => ({ name: i.path, message: i.message }));
      form.value?.setErrors(errors);
      onFormError({ errors });
    } else if (err.status !== 409 && err.status !== undefined && err.status !== 403)
      toast.add({ color: "error", title: "儲存失敗", description: err.message });
  } finally {
    saving.value = false;
  }
}

// 刪除
const deleteOpen = ref(false);
const deleteRefs = ref<{ label: string; to?: string }[]>([]);
const deleting = ref(false);
async function remove() {
  deleting.value = true;
  try {
    await adminFetch(path.value, { method: "DELETE", body: { hash: hash.value } });
    assets.clear();
    original.value = state.value; // 已刪除，離開時不用再提醒
    deleteOpen.value = false;
    toast.add({ color: "success", title: "已刪除" });
    await navigateTo(`/dashboard/${props.entity}`);
  } catch (e) {
    const err = apiError(e);
    if (err.status === 409 && Array.isArray(err.data)) deleteRefs.value = err.data;
    else if (err.status !== 409 && err.status !== undefined && err.status !== 403)
      toast.add({ color: "error", title: "刪除失敗", description: err.message });
  } finally {
    deleting.value = false;
  }
}

// 發布與改回草稿：要先儲存修改
const status = computed(() => (state.value as { status?: string } | undefined)?.status);
const statusBadge = computed(() => {
  if (!props.publishable || isNew.value || !status.value) return;
  const published = status.value === "published";
  return {
    label: published ? "已發布" : "草稿",
    color: published ? "success" : "neutral",
    variant: "subtle",
  } as const;
});
/** confirm：檢查只有警告時，確認後再發布 */
async function togglePublish(confirm = false) {
  publishing.value = true;
  try {
    const action = status.value === "published" ? "unpublish" : "publish";
    const res = await adminFetch<{ data: T; hash: string }>(`${path.value}/${action}`, {
      method: "POST",
      body: { hash: hash.value, ...(confirm ? { confirm } : {}) },
    });
    apply(res.data, res.hash);
    check.open = false;
    toast.add({ color: "success", title: action === "publish" ? "已發布" : "已改回草稿" });
  } catch (e) {
    const err = apiError(e);
    const issues = checkIssuesOf(err);
    if (issues) showCheck("publish", issues);
    else if (err.status !== 409 && err.status !== undefined && err.status !== 403)
      toast.add({ color: "error", title: "操作失敗", description: err.message });
  } finally {
    publishing.value = false;
  }
}

// 分頁與各分頁的錯誤數
const sectionItems = computed(() => props.sections ?? [{ label: "編輯", value: "edit" }]);
const showTabs = computed(() => !!props.sections || !isNew.value);
const errorPaths = ref<string[]>([]);
const errorCount = (section: string) =>
  props.sectionOf && state.value
    ? errorPaths.value.filter((p) => props.sectionOf!(p, state.value!) === section).length
    : 0;
function onFormError(event: { errors: { name?: string }[] }) {
  errorPaths.value = event.errors.map((e) => e.name ?? "");
  const first = errorPaths.value[0];
  if (first !== undefined && props.sectionOf && state.value)
    tab.value = props.sectionOf(first, state.value);
  toast.add({ color: "error", title: "有欄位不正確" });
}
watch(
  state,
  () => {
    if (errorPaths.value.length)
      errorPaths.value = (form.value?.getErrors() ?? []).map((e) => e.name ?? "");
  },
  { deep: true },
);

// 從歷史紀錄還原：只載入表單，確認後再儲存
const tab = ref(sectionItems.value[0]!.value);
function restore(snapshot: unknown, logId: number) {
  assets.clear();
  review.clear();
  const data = clone(snapshot as T);
  // 還原不會改變發布狀態
  if (original.value && "status" in original.value)
    Object.assign(data, { status: original.value.status });
  state.value = data;
  restoredFrom.value = logId;
  tab.value = sectionItems.value[0]!.value;
  toast.add({ title: `已載入 #${logId} 的內容`, description: "確認後按「儲存」才會寫入。" });
}

// 離開提醒
onBeforeRouteLeave(() => {
  if (dirty.value && !window.confirm("有未儲存的修改，確定要離開嗎？")) return false;
});
const onBeforeUnload = (e: BeforeUnloadEvent) => {
  if (dirty.value) e.preventDefault();
};
onMounted(() => window.addEventListener("beforeunload", onBeforeUnload));
onBeforeUnmount(() => window.removeEventListener("beforeunload", onBeforeUnload));

const tabs = computed(() => [
  ...sectionItems.value.map((s) => {
    const n = errorCount(s.value);
    return { ...s, badge: n ? { label: String(n), color: "error" as const } : undefined };
  }),
  ...(isNew.value ? [] : [{ label: "歷史紀錄", value: "history" }]),
]);
</script>

<template>
  <AdminPanel :title="displayTitle">
    <template #trailing>
      <UBadge v-if="statusBadge" v-bind="statusBadge" class="shrink-0" />
    </template>
    <template #actions>
      <div class="hidden md:flex items-center gap-2">
        <UButton label="全部還原" :disabled="busy || !dirty" @click="revert" />
        <UButton
          label="儲存"
          color="primary"
          variant="solid"
          :loading="saving"
          :disabled="busy || !dirty || !state"
          @click="form?.submit()"
        />
      </div>
    </template>
    <UAlert v-if="loadError" color="error" :title="loadError" />
    <div v-else-if="state" :inert="locked" class="pb-24 md:pb-0 flex flex-col gap-5 min-w-0">
      <div class="flex flex-col gap-3 lg:flex-row lg:justify-between lg:items-center">
        <UButton
          :to="listPath"
          icon="i-lucide-arrow-left"
          label="返回列表"
          variant="link"
          class="self-start shrink-0 px-0"
        />
        <div class="flex flex-wrap items-center gap-2">
          <slot
            v-if="state"
            name="actions"
            :state="state"
            :is-new="isNew"
            :defaults="isNew ? original : undefined"
          />
          <AdminAssetsMissing v-if="state" :assets="images" />
          <UPopover v-if="changes.length">
            <UButton
              variant="ghost"
              color="warning"
              :label="`${changes.length} 項未儲存`"
              icon="i-lucide-list-checks"
            />
            <template #content>
              <div class="p-3 max-w-[90vw] w-120 max-h-[70vh] overflow-auto">
                <AdminDiffList :entries="changes" />
              </div>
            </template>
          </UPopover>
          <UTooltip v-if="statusBadge" :text="dirty ? '先儲存修改' : ''" :disabled="busy || !dirty">
            <UButton
              :label="status === 'published' ? '改回草稿' : '發布'"
              :aria-label="status === 'published' ? '改回草稿' : '發布'"
              :icon="status === 'published' ? 'i-lucide-eye-off' : 'i-lucide-send'"
              :disabled="dirty || busy"
              :loading="publishing"
              @click="togglePublish()"
            />
          </UTooltip>
          <UBadge
            v-if="restoredFrom"
            :label="`還原自 #${restoredFrom}`"
            color="info"
            variant="subtle"
          />
        </div>
      </div>
      <UForm
        class="admin-form min-w-0 rounded-xl border border-default bg-default p-4 sm:p-6 lg:p-7"
        ref="form"
        :schema="schema"
        :state="state"
        @submit="save"
        @error="onFormError"
      >
        <USelect
          v-if="showTabs"
          v-model="tab"
          :items="
            tabs.map((s) => ({
              value: s.value,
              label: s.label + (errorCount(s.value) ? ' · ' + errorCount(s.value) + ' 個錯誤' : ''),
            }))
          "
          aria-label="編輯分頁"
          icon="i-lucide-panels-top-left"
          class="xl:hidden w-full mb-4"
          size="lg"
        />
        <UTabs
          v-if="showTabs"
          v-model="tab"
          :items="tabs"
          class="w-full"
          variant="link"
          :ui="{
            list: 'hidden xl:flex overflow-x-auto overflow-y-hidden justify-start mb-4',
            trigger: 'shrink-0 flex-none px-3',
            content: 'min-w-0',
          }"
        >
          <template #content="{ item }">
            <AdminHistory
              v-if="item.value === 'history'"
              :key="hash"
              :entity="entity"
              :id="id!"
              :current="state"
              @restore="restore"
            />
            <AdminLocaleTabs
              v-else-if="'i18n' in state && item.value !== 'stats' && item.value !== 'costs'"
            >
              <slot :state="state" :is-new="isNew" :section="String(item.value)" />
            </AdminLocaleTabs>
            <div v-else class="flex flex-col gap-6 pt-2 min-w-0">
              <slot :state="state" :is-new="isNew" :section="String(item.value)" />
            </div>
          </template>
        </UTabs>
        <AdminLocaleTabs v-else-if="'i18n' in state">
          <slot :state="state" :is-new="isNew" :section="sectionItems[0]!.value" />
        </AdminLocaleTabs>
        <div v-else class="flex flex-col gap-4">
          <slot :state="state" :is-new="isNew" :section="sectionItems[0]!.value" />
        </div>
      </UForm>
      <div v-if="!isNew" class="border-t border-default pt-4 flex justify-end">
        <UButton
          icon="i-lucide-trash-2"
          color="error"
          variant="ghost"
          label="刪除這筆資料"
          @click="((deleteRefs = []), (deleteOpen = true))"
        />
      </div>
    </div>

    <!-- 手機版：儲存列固定在底部 -->
    <div
      v-if="state"
      class="admin-save-bar md:hidden fixed inset-x-0 bottom-0 z-20 flex items-center gap-2 border-t border-default bg-default p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <span class="text-sm text-muted flex-1">{{
        dirty ? `${changes.length} 項未儲存` : "沒有修改"
      }}</span>
      <UButton label="全部還原" :disabled="busy || !dirty" @click="revert" />
      <UButton
        label="儲存"
        color="primary"
        variant="solid"
        :loading="saving"
        :disabled="busy || !dirty"
        @click="form?.submit()"
      />
    </div>

    <AdminSourceReview />
    <AdminCheckDialog
      v-model:open="check.open"
      :issues="check.issues"
      :mode="check.mode"
      :confirming="publishing"
      @confirm="togglePublish(true)"
      @jump="jumpTo"
    />

    <UModal v-model:open="deleteOpen" title="刪除這筆資料？">
      <template #body>
        <div v-if="deleteRefs.length" class="flex flex-col gap-2">
          <p>還有以下資料引用它，請先移除引用：</p>
          <ul class="list-disc ps-5 text-sm max-h-[50vh] overflow-auto space-y-2 break-words">
            <li v-for="r in deleteRefs" :key="r.label">
              <NuxtLink v-if="r.to" :to="r.to" target="_blank" class="text-primary hover:underline"
                >{{ r.label }} ↗</NuxtLink
              >
              <template v-else>{{ r.label }}</template>
            </li>
          </ul>
        </div>
        <p v-else>刪除後可以從歷史紀錄找到最後的內容重新建立。</p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton label="取消" @click="deleteOpen = false" />
          <UButton
            v-if="!deleteRefs.length"
            label="刪除"
            color="error"
            variant="solid"
            :loading="deleting"
            @click="remove"
          />
        </div>
      </template>
    </UModal>
  </AdminPanel>
</template>
