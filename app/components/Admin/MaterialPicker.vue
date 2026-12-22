<script setup lang="ts">
import { storageConfig } from "@/site.config";
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ pick: [id: number] }>();
const adminFetch = useAdminApi();
type Material = { id: number; name: string | null; icon: string; rarity: number };
const query = ref("");
const page = ref(1);
const limit = 20;
const items = ref<Material[]>([]);
const total = ref(0);
const loading = ref(false);
const error = ref("");
const cache = useState<Record<number, { name: string; icon: string } | null>>(
  "admin-material-info",
  () => ({}),
);
watch(open, () => {
  query.value = "";
  page.value = 1;
});
watch(query, () => (page.value = 1));
watch([open, query, page], (_, __, cleanup) => {
  if (!open.value) return;
  let active = true;
  error.value = "";
  loading.value = true;
  items.value = [];
  const timer = setTimeout(
    async () => {
      try {
        const result = await adminFetch<{ items: Material[]; total: number }>("materials", {
          query: { q: query.value.trim() || undefined, page: page.value, pageSize: limit },
        });
        if (active) {
          items.value = result.items;
          total.value = result.total;
        }
      } catch (e) {
        if (active) error.value = apiError(e).message;
      } finally {
        if (active) loading.value = false;
      }
    },
    query.value ? 220 : 0,
  );
  cleanup(() => {
    active = false;
    clearTimeout(timer);
  });
});
function pick(m: Material) {
  cache.value[m.id] = { name: m.name || String(m.id), icon: m.icon };
  emit("pick", m.id);
  open.value = false;
}
</script>
<template>
  <UModal v-model:open="open" title="選擇素材">
    <template #body>
      <div class="flex flex-col gap-2">
        <UInput
          v-model="query"
          icon="i-lucide-search"
          autofocus
          placeholder="素材名稱或 ID"
          class="w-full"
          @keydown.enter.prevent
        />
        <p v-if="loading" class="text-sm text-muted">搜尋中…</p>
        <p v-else-if="error" class="text-sm text-error">{{ error }}</p>
        <p v-else-if="!items.length" class="text-sm text-muted">
          找不到素材，可在消耗欄位直接輸入遊戲 ID。
        </p>
        <div v-else class="max-h-[52dvh] overflow-y-auto">
          <button
            v-for="m in items"
            :key="m.id"
            class="flex w-full items-center gap-3 rounded p-2 text-start hover:bg-elevated"
            type="button"
            @click="pick(m)"
          >
            <img :src="`${storageConfig.baseUrl}/item-icon/${m.icon}.webp`" alt="" class="size-9" />
            <span class="flex-1">{{ m.name || "未命名" }}</span
            ><span class="text-xs text-muted">{{ m.rarity }}★ · {{ m.id }}</span>
          </button>
        </div>
        <UPagination
          v-if="!loading && !error && total > limit"
          v-model:page="page"
          :total="total"
          :items-per-page="limit"
          :sibling-count="0"
          :show-edges="false"
          size="xs"
        />
      </div>
    </template>
  </UModal>
</template>
