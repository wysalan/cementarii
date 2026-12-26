<script setup lang="ts">
import { MATERIAL_CATEGORIES } from "#shared/admin/schemas";
import { itemAsset } from "#shared/sources/assets";

/** 素材消耗（角色分成突破與天賦兩種 kind；武器沒有 kind） */
type Cost = { kind?: string; stage: number; materialId: number; count: number };
export type CostGroup = {
  kind?: string;
  label: string;
  stage: (stage: number) => string;
  max: number;
};

const costs = defineModel<Cost[]>({ required: true });
const props = defineProps<{ groups: CostGroup[] }>();
const { infoOf } = useMaterialInfo();
const picking = ref(false);
const selected = shallowRef<Cost>();
function search(cost: Cost) {
  selected.value = cost;
  picking.value = true;
}

/** 每個階段的素材（保留在整份陣列中的位置） */
const groups = computed(() =>
  props.groups.map((k) => ({
    ...k,
    stages: Array.from({ length: k.max }, (_, i) => i + 1).map((stage) => ({
      stage,
      rows: costs.value
        .map((c, index) => ({ c, index }))
        .filter(({ c }) => c.kind === k.kind && c.stage === stage),
    })),
  })),
);

const add = (kind: string | undefined, stage: number) =>
  costs.value.push({ ...(kind ? { kind } : {}), stage, materialId: 0, count: 1 });

// 資料庫還沒有的素材：從 Yatta 擷取後，儲存角色時一併新增
const newMaterials = useNewMaterials();
const missing = computed(() =>
  newMaterials.missingOf(costs.value.map((c) => c.materialId).filter((id) => id > 0)),
);
const pending = computed(() =>
  newMaterials.pendingOf(costs.value.map((c) => c.materialId).filter((id) => id > 0)),
);
const categoryItems = Object.entries(MATERIAL_CATEGORIES).map(([value, label]) => ({
  value,
  label,
}));
/** 素材名稱；資料庫還沒有、已擷取的標成將新增 */
function materialLabel(id: number) {
  const info = infoOf(id);
  if (info) return info.name;
  if (info === undefined) return "…";
  const draft = newMaterials.drafts.value[id];
  return draft ? `將新增：${draft.i18n["zh-TW"].name}` : "找不到素材";
}
const loadAll = () =>
  missing.value.filter((id) => !newMaterials.drafts.value[id]).forEach(newMaterials.load);
</script>

<template>
  <div class="flex flex-col gap-6">
    <AdminMaterialPicker
      v-model:open="picking"
      @pick="
        (id) => {
          if (selected) selected.materialId = id;
        }
      "
    />
    <AdminSourceTag name="costs" label="素材消耗" class="self-start" />
    <section
      v-if="missing.length"
      class="rounded-lg border border-warning/50 bg-warning/5 p-3 flex flex-col gap-3"
    >
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="font-semibold">將一併新增的素材</h3>
        <span class="text-sm text-muted">資料庫還沒有這些素材，儲存表單時會一起新增</span>
        <UButton
          v-if="missing.some((id) => !newMaterials.drafts.value[id])"
          icon="i-lucide-download"
          label="從 Yatta 擷取"
          size="sm"
          class="ms-auto"
          :loading="newMaterials.loading.value.length > 0"
          @click="loadAll"
        />
      </div>
      <div v-for="id in missing" :key="id" class="flex flex-wrap items-center gap-2">
        <template v-if="newMaterials.drafts.value[id]">
          <AdminAsset :asset="itemAsset(newMaterials.drafts.value[id]!.icon)" img-class="size-8" />
          <span class="text-sm w-20 shrink-0">{{ id }}</span>
          <span class="text-sm flex-1 min-w-32">
            {{ newMaterials.drafts.value[id]!.i18n["zh-TW"].name }}
            <span class="text-muted">・{{ newMaterials.drafts.value[id]!.rarity }}★</span>
          </span>
          <UFormField
            :name="`related.${pending.indexOf(newMaterials.drafts.value[id]!)}.category`"
            class="w-full sm:w-56"
          >
            <USelect
              v-model="newMaterials.drafts.value[id]!.category"
              :items="categoryItems"
              placeholder="選擇分類"
              size="sm"
              class="w-full"
            />
          </UFormField>
        </template>
        <template v-else>
          <span class="text-sm w-20 shrink-0 ps-10">{{ id }}</span>
          <span
            class="text-sm flex-1"
            :class="newMaterials.errors.value[id] ? 'text-error' : 'text-muted'"
          >
            {{
              newMaterials.loading.value.includes(id)
                ? "擷取中…"
                : (newMaterials.errors.value[id] ?? "還沒擷取")
            }}
          </span>
        </template>
      </div>
    </section>

    <section v-for="g in groups" :key="g.kind" class="flex flex-col gap-2">
      <h3 class="font-semibold">{{ g.label }}</h3>
      <div
        v-for="s in g.stages"
        :key="s.stage"
        class="flex flex-col gap-2 rounded-xl border border-default px-4 pt-4 pb-2"
      >
        <h4 class="text-sm text-muted font-medium">{{ g.stage(s.stage) }}</h4>
        <div class="flex flex-col min-w-0">
          <div
            v-for="{ c, index } in s.rows"
            :key="index"
            class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 border-b border-default py-3 first:pt-0 lg:flex"
          >
            <UFormField
              :name="`costs.${index}.materialId`"
              label="素材 ID"
              class="w-full lg:w-32 shrink-0"
            >
              <UInput
                v-model.number="c.materialId"
                aria-label="素材 ID"
                type="number"
                size="sm"
                class="w-full"
              />
            </UFormField>
            <div class="grid size-10 shrink-0 place-items-center">
              <AdminListIcon
                v-if="c.materialId > 0 && infoOf(c.materialId) !== undefined"
                folder="item-icon"
                :icon="infoOf(c.materialId)?.icon ?? null"
                frame-class="size-8"
              />
            </div>
            <button
              type="button"
              aria-label="搜尋素材"
              :title="c.materialId ? materialLabel(c.materialId) : '搜尋素材'"
              class="col-span-2 min-h-10 flex items-center gap-2 rounded-lg bg-elevated p-2 text-sm min-w-0 flex-1 text-start hover:text-primary"
              @click="search(c)"
            >
              <UIcon name="i-lucide-search" class="shrink-0 size-4" /><span
                class="truncate"
                :class="
                  !c.materialId || infoOf(c.materialId) !== null
                    ? ''
                    : newMaterials.drafts.value[c.materialId]
                      ? 'text-warning'
                      : 'text-error'
                "
              >
                {{ c.materialId ? materialLabel(c.materialId) : "搜尋素材" }}
              </span>
            </button>
            <UFormField :name="`costs.${index}.count`" label="數量" class="w-36 shrink-0">
              <AdminStepper v-model="c.count" :min="1" label="數量" />
            </UFormField>
            <UButton
              icon="i-lucide-x"
              size="xs"
              variant="ghost"
              color="neutral"
              class="size-10 justify-center justify-self-end"
              aria-label="移除素材"
              title="移除素材"
              @click="costs.splice(index, 1)"
            />
          </div>
          <UButton
            icon="i-lucide-plus"
            label="新增素材"
            size="xs"
            variant="ghost"
            class="h-8 self-start"
            :class="{ 'mt-2': s.rows.length }"
            @click="add(g.kind, s.stage)"
          />
        </div>
      </div>
    </section>
  </div>
</template>
