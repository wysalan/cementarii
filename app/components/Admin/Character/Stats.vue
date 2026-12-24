<script setup lang="ts">
import type { CharacterDraft } from "#shared/admin/schemas";

const stats = defineModel<CharacterDraft["stats"]>({ required: true });

const { t, tm } = useI18n();
const propItems = computed(() =>
  Object.keys(tm("fightProp") as Record<string, string>).map((p) => ({
    label: t(`fightProp.${p}`),
    value: p,
  })),
);
const propLabel = (p: string) => propItems.value.find((x) => x.value === p)?.label ?? p;

const BASE = [
  { key: "hp", label: "生命值" },
  { key: "attack", label: "攻擊力" },
  { key: "defense", label: "防禦力" },
] as const;

// 突破屬性以外的基礎屬性（例如元素精通 100）
const extra = computed(() => Object.entries(stats.value.base.extra ?? {}));
function setExtra(entries: [string, number][]) {
  stats.value.base.extra = entries.length ? Object.fromEntries(entries) : undefined;
}
const available = computed(() =>
  propItems.value.filter((p) => !extra.value.some(([key]) => key === p.value)),
);
function addExtra() {
  const prop =
    available.value.find((p) => p.value === "FIGHT_PROP_ELEMENT_MASTERY") ?? available.value[0];
  if (prop) setExtra([...extra.value, [prop.value, 0]]);
}
</script>

<template>
  <div class="grid gap-4 sm:grid-cols-2">
    <AdminSourceField label="突破屬性" name="stats.ascensionStat" required>
      <USelect v-model="stats.ascensionStat" :items="propItems" class="w-full" />
    </AdminSourceField>
    <AdminSourceField label="突破屬性初始值" name="stats.base.ascensionStat">
      <UInput v-model.number="stats.base.ascensionStat" type="number" step="any" class="w-full" />
    </AdminSourceField>
  </div>

  <div class="grid gap-5 lg:grid-cols-3">
    <div v-for="b in BASE" :key="b.key" class="flex flex-col gap-2">
      <AdminSourceField :label="`1 級${b.label}`" :name="`stats.base.${b.key}`" required>
        <UInput v-model.number="stats.base[b.key]" type="number" step="any" class="w-full" />
      </AdminSourceField>
      <AdminSourceField :label="`${b.label}成長曲線`" :name="`stats.curves.${b.key}`" required>
        <AdminCurveSelect v-model="stats.curves[b.key]" kind="character" />
      </AdminSourceField>
    </div>
  </div>

  <AdminSourceField
    label="其他基礎屬性"
    name="stats.base.extra"
    help="突破屬性以外，1 級就有的屬性"
  >
    <div class="flex flex-col gap-2">
      <div
        v-for="([prop, value], i) in extra"
        :key="i"
        class="flex flex-col sm:flex-row sm:items-center gap-3"
      >
        <USelect
          :model-value="prop"
          :items="propItems.filter((p) => p.value === prop || available.includes(p))"
          class="w-full sm:w-48"
          @update:model-value="
            (v) => setExtra(extra.map((e, j) => (j === i ? [String(v), e[1]] : e)))
          "
        />
        <UInput
          :model-value="value"
          type="number"
          step="any"
          class="w-full sm:w-32"
          @update:model-value="
            (v) => setExtra(extra.map((e, j) => (j === i ? [e[0], Number(v)] : e)))
          "
        />
        <UButton
          icon="i-lucide-x"
          variant="ghost"
          color="neutral"
          aria-label="移除"
          @click="setExtra(extra.filter((_, j) => j !== i))"
        />
      </div>
      <UButton
        icon="i-lucide-plus"
        label="新增屬性"
        variant="ghost"
        class="self-start"
        :disabled="!available.length"
        @click="addExtra"
      />
    </div>
  </AdminSourceField>

  <AdminSourceField label="突破加成" name="stats.promotions" help="每一階累計增加的數值">
    <div class="overflow-x-auto">
      <table
        class="text-sm min-w-max [&_tr>:first-child]:sticky [&_tr>:first-child]:left-0 [&_tr>:first-child]:z-10 [&_tr>:first-child]:bg-default"
      >
        <thead>
          <tr class="text-muted text-left">
            <th class="pe-2 font-normal">階</th>
            <th class="pe-2 font-normal">等級上限</th>
            <th v-for="b in BASE" :key="b.key" class="pe-2 font-normal">{{ b.label }}</th>
            <th class="pe-2 font-normal">{{ propLabel(stats.ascensionStat) }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(p, i) in stats.promotions" :key="i">
            <td class="pe-2 text-muted">{{ i }}</td>
            <td class="pe-2 py-1">
              <USelect
                v-model="p.maxLevel"
                :items="[20, 40, 50, 60, 70, 80, 90]"
                size="sm"
                class="w-20"
              />
            </td>
            <td v-for="b in BASE" :key="b.key" class="pe-2 py-1">
              <UInput v-model.number="p[b.key]" type="number" step="any" size="sm" class="w-32" />
            </td>
            <td class="pe-2 py-1">
              <UInput
                v-model.number="p.ascensionStat"
                type="number"
                step="any"
                size="sm"
                class="w-32"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </AdminSourceField>
</template>
