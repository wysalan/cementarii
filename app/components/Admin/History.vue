<script setup lang="ts">
import { diffValues } from "#shared/admin/diff";

type AuditEntry = {
  id: number;
  at: string;
  actor: string;
  action: "create" | "update" | "delete" | "publish" | "unpublish" | "restore";
  before: unknown;
  after: unknown;
};

const props = defineProps<{ entity: string; id: string; current: unknown }>();
const emit = defineEmits<{ restore: [snapshot: unknown, logId: number] }>();

const ACTIONS: Record<AuditEntry["action"], string> = {
  create: "新增",
  update: "修改",
  delete: "刪除",
  publish: "發布",
  unpublish: "取消發布",
  restore: "還原",
};

const adminFetch = useAdminApi();
const { data: entries, status } = useAsyncData(`audit:${props.entity}:${props.id}`, () =>
  adminFetch<AuditEntry[]>("audit", {
    query: { entity: props.entity, id: props.id, limit: 100 },
  }),
);

const snapshotOf = (e: AuditEntry) => e.after ?? e.before;
const formatTime = (at: string) => new Date(at).toLocaleString("zh-TW", { hour12: false });

// 選一筆：和目前的表單比較；選兩筆：兩個版本互相比較（舊的在左）
const selected = ref<number[]>([]);
function toggle(id: number) {
  selected.value = selected.value.includes(id)
    ? selected.value.filter((x) => x !== id)
    : [...selected.value, id].slice(-2);
}
const comparison = computed(() => {
  const picked = (entries.value ?? [])
    .filter((e) => selected.value.includes(e.id))
    .sort((a, b) => a.id - b.id);
  const [a, b] = picked;
  if (!a) return undefined;
  if (!b)
    return {
      labels: [`#${a.id}`, "目前的表單"],
      diff: diffValues(snapshotOf(a), props.current),
    };
  return { labels: [`#${a.id}`, `#${b.id}`], diff: diffValues(snapshotOf(a), snapshotOf(b)) };
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-sm text-muted">
      勾選一筆和目前的表單比較，勾選兩筆互相比較。還原只會把那個版本載入表單，確認後再儲存。
    </p>
    <p v-if="status === 'pending'" class="text-muted">載入中…</p>
    <p v-else-if="!entries?.length" class="text-muted">還沒有修改紀錄（匯入的資料沒有紀錄）。</p>

    <ul v-else class="flex flex-col divide-y divide-default border border-default rounded-lg">
      <li v-for="e in entries" :key="e.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
        <UCheckbox
          :model-value="selected.includes(e.id)"
          :aria-label="`選取 #${e.id}`"
          @update:model-value="toggle(e.id)"
        />
        <span class="text-muted text-sm">#{{ e.id }}</span>
        <UBadge :label="ACTIONS[e.action]" variant="subtle" />
        <span class="text-sm">{{ formatTime(e.at) }}</span>
        <span class="text-sm text-muted truncate">{{ e.actor }}</span>
        <UButton
          class="ms-auto"
          size="sm"
          label="還原到這個版本"
          :disabled="e.after === null"
          @click="emit('restore', e.after, e.id)"
        />
      </li>
    </ul>

    <div v-if="comparison" class="flex flex-col gap-2">
      <h3 class="font-semibold">{{ comparison.labels[0] }} → {{ comparison.labels[1] }}</h3>
      <AdminDiffList
        :entries="comparison.diff"
        :before-label="comparison.labels[0]"
        :after-label="comparison.labels[1]"
      />
    </div>
  </div>
</template>
