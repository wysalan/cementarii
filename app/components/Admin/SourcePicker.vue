<script setup lang="ts">
import type { EntityKind, SourceCandidate } from "#shared/sources/adapters";

const props = defineProps<{
  entity: EntityKind;
  noun: string;
  name: string;
  gameId: number;
  wikiId?: string;
  iconUrl: (icon: string) => string;
  isNew: boolean;
  loading: boolean;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ pick: [yatta: string, hoyowiki?: string] }>();
const adminFetch = useAdminApi();
const query = ref("");
const searching = ref(false);
const error = ref("");
type Source = "yatta" | "hoyowiki";
type Results = Partial<Record<Source, { ok: boolean; items?: SourceCandidate[]; error?: string }>>;
const results = shallowRef<Results>({});
const sources = computed<Source[]>(() =>
  props.entity === "characters" ? ["yatta", "hoyowiki"] : ["yatta"],
);
const picked = ref<Partial<Record<Source, string>>>({});
const currentId = computed(() => (!props.isNew && props.gameId ? String(props.gameId) : undefined));
const fallback = computed(
  () => currentId.value && !results.value.yatta?.items?.some((c) => c.ref === currentId.value),
);

function selectYatta(id: string) {
  const name =
    results.value.yatta?.items?.find((c) => c.ref === id)?.name ??
    (id === currentId.value ? props.name : undefined);
  const wiki = results.value.hoyowiki?.items ?? [];
  const matches = wiki.filter((c) => c.name === name);
  picked.value = {
    yatta: id,
    hoyowiki:
      wiki.find((c) => c.ref === props.wikiId)?.ref ??
      (matches.length === 1 ? matches[0]!.ref : undefined),
  };
}

let request = 0;
async function search() {
  const q = query.value.trim();
  if (!q || props.loading) return;
  const id = ++request;
  searching.value = true;
  error.value = "";
  results.value = {};
  picked.value = { yatta: currentId.value };
  try {
    const res = await adminFetch<Results>("sources/search", { query: { entity: props.entity, q } });
    if (id !== request) return;
    results.value = res;
    const list = res.yatta?.items ?? [];
    const ref = currentId.value ?? (list.length === 1 ? list[0]!.ref : undefined);
    if (ref) selectYatta(ref);
  } catch (e) {
    if (id === request) error.value = apiError(e).message;
  } finally {
    if (id === request) searching.value = false;
  }
}
watch(open, (v) => {
  request++;
  if (!v) return;
  query.value = props.name;
  searching.value = false;
  results.value = {};
  error.value = "";
  picked.value = { yatta: currentId.value };
  void search();
});
</script>

<template>
  <UModal
    v-model:open="open"
    :title="'選擇' + noun + '來源'"
    :dismissible="!loading"
    :close="!loading"
  >
    <template #body>
      <div class="flex flex-col gap-4">
        <form class="flex gap-2" @submit.prevent.stop="search">
          <UInput
            v-model="query"
            icon="i-lucide-search"
            :placeholder="noun + '名稱或遊戲 ID'"
            class="flex-1"
            autofocus
          />
          <UButton
            type="submit"
            label="搜尋"
            :loading="searching"
            :disabled="loading || !query.trim()"
          />
        </form>
        <UAlert v-if="error" color="warning" title="搜尋失敗" :description="error" />
        <section v-for="source in sources" :key="source" class="flex flex-col gap-2">
          <h3 class="text-sm font-semibold">
            {{ source === "yatta" ? "Yatta（必選）" : "HoYoWiki（選填，補技能引言）" }}
          </h3>
          <p v-if="results[source]?.error" class="text-sm text-warning">
            {{ results[source]?.error }}
          </p>
          <p
            v-else-if="results[source]?.ok && !results[source]?.items?.length"
            class="text-sm text-muted"
          >
            沒有候選
          </p>
          <UButton
            v-if="source === 'yatta' && fallback && !searching"
            :label="'使用目前遊戲 ID ' + currentId"
            :color="picked.yatta === currentId ? 'primary' : 'neutral'"
            :disabled="loading"
            @click="selectYatta(currentId!)"
          />
          <button
            v-for="c in results[source]?.items"
            :key="c.ref"
            type="button"
            class="flex items-center gap-3 rounded-md p-2 text-start hover:bg-elevated"
            :aria-pressed="picked[source] === c.ref"
            :disabled="loading"
            :class="picked[source] === c.ref ? 'bg-primary/10 ring-1 ring-primary' : ''"
            @click="
              source === 'yatta'
                ? selectYatta(c.ref)
                : (picked.hoyowiki = picked.hoyowiki === c.ref ? undefined : c.ref)
            "
          >
            <img
              v-if="c.icon"
              :src="source === 'yatta' ? iconUrl(c.icon) : c.icon"
              alt=""
              class="size-10 bg-elevated rounded"
            />
            <span class="flex-1">{{ c.name }}</span>
            <span class="text-xs text-muted">{{ c.note ?? c.ref }}</span>
          </button>
        </section>
        <p
          v-if="currentId && picked.yatta && picked.yatta !== currentId"
          class="text-sm text-warning"
        >
          所選 Yatta ID 與遊戲 ID 不同。這次僅比對內容，不會變更遊戲 ID。
        </p>
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton label="取消" :disabled="loading" @click="open = false" />
        <UButton
          :label="isNew ? '擷取並填入' : '擷取並比對'"
          color="primary"
          variant="solid"
          :loading="loading"
          :disabled="searching || !picked.yatta"
          @click="emit('pick', picked.yatta!, picked.hoyowiki)"
        />
      </div>
    </template>
  </UModal>
</template>
