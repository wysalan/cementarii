<script setup lang="ts">
import type { WeaponDraft } from "#shared/admin/schemas";

const state = defineModel<WeaponDraft>({ required: true });
const stats = computed(() => state.value.stats);

const { t, tm } = useI18n();
const NONE = "none";
const propItems = computed(() => [
  { label: "無副詞條", value: NONE },
  ...Object.keys(tm("fightProp") as Record<string, string>).map((p) => ({
    label: t(`fightProp.${p}`),
    value: p,
  })),
]);

/** 副詞條改成沒有時，一併移除初始值與成長曲線 */
function setSubstat(v: unknown) {
  if (v === NONE) {
    state.value.substatType = null;
    delete stats.value.base.substat;
    delete stats.value.curves.substat;
    return;
  }
  state.value.substatType = String(v);
  stats.value.base.substat ??= 0;
  stats.value.curves.substat ??= "";
}
</script>

<template>
  <div class="grid gap-4 sm:grid-cols-2">
    <AdminSourceField label="1 級攻擊力" name="stats.base.attack" required>
      <AdminNumberInput v-model="stats.base.attack" class="w-full" />
    </AdminSourceField>
    <AdminSourceField label="攻擊力成長曲線" name="stats.curves.attack" required>
      <AdminCurveSelect v-model="stats.curves.attack" kind="attack" />
    </AdminSourceField>
    <AdminSourceField label="副詞條" name="substatType">
      <USelect
        :model-value="state.substatType ?? NONE"
        :items="propItems"
        class="w-full"
        @update:model-value="setSubstat"
      />
    </AdminSourceField>
    <div class="hidden sm:block" />
    <template v-if="state.substatType">
      <AdminSourceField label="1 級副詞條數值" name="stats.base.substat">
        <AdminNumberInput
          :model-value="stats.base.substat ?? Number.NaN"
          class="w-full"
          @update:model-value="(v) => (stats.base.substat = v)"
        />
      </AdminSourceField>
      <AdminSourceField label="副詞條成長曲線" name="stats.curves.substat">
        <AdminCurveSelect v-model="stats.curves.substat" kind="substat" />
      </AdminSourceField>
    </template>
  </div>

  <AdminSourceField label="突破加成" name="stats.promotions" help="每一階累計增加的攻擊力">
    <div class="overflow-x-auto">
      <table
        class="text-sm min-w-max [&_tr>:first-child]:sticky [&_tr>:first-child]:left-0 [&_tr>:first-child]:z-10 [&_tr>:first-child]:bg-default"
      >
        <thead>
          <tr class="text-muted text-left">
            <th class="pe-2 font-normal">階</th>
            <th class="pe-2 font-normal">等級上限</th>
            <th class="pe-2 font-normal">攻擊力</th>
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
            <td class="pe-2 py-1">
              <AdminNumberInput v-model="p.attack" size="sm" class="w-32" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </AdminSourceField>
</template>
