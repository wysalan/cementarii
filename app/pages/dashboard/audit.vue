<script setup lang="ts">
import {
  auditEntities,
  auditActions,
  auditTime,
  type AuditSummary,
  type AuditEntry,
} from "#shared/admin/audit";
import { diffValues } from "#shared/admin/diff";

definePageMeta({ layout: "admin" });
const adminFetch = useAdminApi();
const entity = ref("all");
const from = ref("");
const to = ref("");
const invalid = computed(() => Boolean(from.value && to.value && from.value > to.value));
const page = ref(1);
const pageSize = 25;
const options = [
  { label: "所有類別", value: "all" },
  ...Object.entries(auditEntities).map(([value, label]) => ({ value, label })),
];
const entityName = (key: string) => options.find((o) => o.value === key)?.label ?? key;
watch(
  [entity, from, to],
  () => {
    page.value = 1;
  },
  { flush: "sync" },
);
const { data, status, refresh } = useAsyncData(
  "admin-audit",
  () => {
    if (invalid.value) return Promise.resolve([]);
    return adminFetch<AuditSummary[]>("audit", {
      query: {
        summary: 1,
        entity: entity.value === "all" ? undefined : entity.value,
        from: from.value || undefined,
        to: to.value || undefined,
        offset: (page.value - 1) * pageSize,
        limit: pageSize + 1,
      },
    });
  },
  { watch: [entity, from, to, page] },
);
function reset() {
  entity.value = "all";
  from.value = to.value = "";
  page.value = 1;
}

const selected = ref<AuditSummary>();
const open = ref(false);
const detail = shallowRef<AuditEntry>();
const failed = ref(false);
async function show(entry: AuditSummary) {
  selected.value = entry;
  open.value = true;
  failed.value = false;
  detail.value = undefined;
  try {
    const [row] = await adminFetch<AuditEntry[]>("audit", { query: { logId: entry.id } });
    if (selected.value?.id === entry.id) {
      detail.value = row;
      failed.value = !row;
    }
  } catch {
    if (selected.value?.id === entry.id) failed.value = true;
  }
}
const changes = computed(() =>
  detail.value ? diffValues(detail.value.before ?? {}, detail.value.after ?? {}) : [],
);
</script>

<template>
  <AdminPanel title="修改紀錄">
    <div class="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
      <UFormField label="資料類別" class="col-span-2">
        <USelect v-model="entity" :items="options" class="w-full sm:w-40" />
      </UFormField>
      <UFormField label="開始日期"
        ><UInput v-model="from" type="date" :max="to || undefined" class="w-full"
      /></UFormField>
      <UFormField label="結束日期"
        ><UInput v-model="to" type="date" :min="from || undefined" class="w-full"
      /></UFormField>
      <UButton label="清除篩選" variant="ghost" icon="i-lucide-filter-x" @click="reset" />
    </div>
    <p class="text-muted text-sm">日期與時間以台灣時間（UTC+8）顯示，包含結束日。</p>
    <UAlert v-if="invalid" color="warning" title="開始日期不可晚於結束日期" />
    <p v-else-if="status === 'pending'" role="status">載入中…</p>
    <UAlert
      v-else-if="status === 'error'"
      color="error"
      title="無法載入修改紀錄"
      :actions="[{ label: '重試', onClick: () => refresh() }]"
    />
    <template v-else>
      <p v-if="!data?.length" class="text-muted">沒有符合條件的修改紀錄。</p>
      <ul
        v-else
        class="flex flex-col gap-2 md:gap-0 md:divide-y md:divide-default md:border md:border-default md:rounded-lg"
      >
        <li
          v-for="e in data.slice(0, pageSize)"
          :key="e.id"
          class="max-md:border max-md:border-default max-md:rounded-lg"
        >
          <button
            type="button"
            class="text-left w-full p-3 grid grid-cols-[1fr_auto] md:grid-cols-[12rem_6rem_1fr_1fr_auto] gap-x-3 gap-y-1 items-center hover:bg-elevated text-sm"
            @click="show(e)"
          >
            <span class="text-muted">{{ auditTime(e.at) }}</span>
            <UBadge class="justify-self-start" :label="auditActions[e.action]" variant="subtle" />
            <span class="font-medium break-all">{{ entityName(e.entity) }} · {{ e.entityId }}</span>
            <span class="text-muted break-all max-md:row-start-3">{{ e.actor }}</span>
            <span class="text-primary text-end">#{{ e.id }} 明細</span>
          </button>
        </li>
      </ul>
      <div
        v-if="page > 1 || (data?.length ?? 0) > pageSize"
        class="flex items-center justify-center gap-4"
      >
        <UButton :disabled="page === 1" label="上一頁" @click="page--" />
        <span class="text-sm">第 {{ page }} 頁</span>
        <UButton :disabled="(data?.length ?? 0) <= pageSize" label="下一頁" @click="page++" />
      </div>
    </template>
    <UModal
      v-model:open="open"
      :title="`修改紀錄 #${selected?.id}`"
      :description="
        selected &&
        `${entityName(selected.entity)} · ${selected.entityId} · ${auditActions[selected.action]}`
      "
      :ui="{ content: 'sm:max-w-3xl' }"
    >
      <template #body>
        <UAlert v-if="failed" color="error" title="無法載入這筆紀錄" />
        <p v-else-if="!detail">載入中…</p>
        <template v-else>
          <p class="text-sm text-muted mb-4">{{ auditTime(detail.at) }} · {{ detail.actor }}</p>
          <AdminDiffList :entries="changes" />
        </template>
      </template>
    </UModal>
  </AdminPanel>
</template>
