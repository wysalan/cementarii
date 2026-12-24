<script setup lang="ts">
import { skillAsset } from "#shared/sources/assets";
import { parseDescriptionText, parseTalentAttributes } from "@/utils/parser";
import type { CharacterDraft } from "#shared/admin/schemas";

type Ability = CharacterDraft["abilities"][number];
type Group = "combat" | "passive" | "constellation";

const abilities = defineModel<Ability[]>({ required: true });
const props = defineProps<{
  group: Group;
  glossary: CharacterDraft["i18n"]["zh-TW"]["glossary"];
}>();

const KINDS: Record<Group, Ability["kind"][]> = {
  combat: ["normal_attack", "elemental_skill", "elemental_burst", "alternate_sprint"],
  passive: ["passive"],
  constellation: ["constellation"],
};
const KIND_LABELS: Record<Ability["kind"], string> = {
  normal_attack: "普通攻擊",
  elemental_skill: "元素戰技",
  elemental_burst: "元素爆發",
  alternate_sprint: "替代衝刺",
  passive: "固有天賦",
  constellation: "命之座",
};
const kindItems = KINDS.combat.map((k) => ({ label: KIND_LABELS[k], value: k }));
const isCombat = computed(() => props.group === "combat");

/** 這個分頁的技能（保留在整份陣列中的位置，錯誤訊息的路徑要用） */
const items = computed(() =>
  abilities.value
    .map((a, index) => ({ a, index }))
    .filter(({ a }) => KINDS[props.group].includes(a.kind))
    .sort(
      (x, y) =>
        KINDS[props.group].indexOf(x.a.kind) - KINDS[props.group].indexOf(y.a.kind) ||
        x.a.sortOrder - y.a.sortOrder ||
        Number(x.a.isEnhanced) - Number(y.a.isEnhanced),
    ),
);

const cards = computed(() => {
  const rows = items.value;
  if (props.group === "constellation") return rows.map((row) => [row]);
  const bySkill = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = `${row.a.kind}:${row.a.sortOrder}`;
    const card = bySkill.get(key);
    if (card) card.push(row);
    else bySkill.set(key, [row]);
  }
  return [...bySkill.values()];
});

const keyOf = loreRowKey();
const indices = computed(() => [...new Set(items.value.map(({ a }) => a.sortOrder))]);
const expanded = reactive(new WeakSet<Ability>());
function toggle(a: Ability) {
  if (expanded.has(a)) expanded.delete(a);
  else expanded.add(a);
}
function move(from: number, to: number) {
  if (!isCombat.value) moveAbilityGroup(abilities.value, props.group, from, to);
}

// 預覽用前台的 parser，技能攤平成前台 API 的形狀
const flat = computed(() =>
  abilities.value.map((a) => ({ ...a, ...a.i18n["zh-TW"] })),
) as ComputedRef<never[]>;
const preview = (a: Ability) =>
  parseDescriptionText(a.i18n["zh-TW"].description, flat.value, props.glossary as never);
const level = ref(10);
const previewByLevel = reactive(new WeakSet<Ability>());
const attributes = (a: Ability) =>
  parseTalentAttributes(
    { ...a, ...a.i18n["zh-TW"] } as never,
    level.value,
    previewByLevel.has(a) ? "level" : "shared",
  );

const hasEnhanced = (a: Ability) =>
  abilities.value.some(
    (b) => b !== a && b.kind === a.kind && b.sortOrder === a.sortOrder && b.isEnhanced,
  );

function add() {
  const sortOrder = isCombat.value
    ? 0
    : Math.max(0, ...items.value.map(({ a }) => a.sortOrder)) + 1;
  const kind = isCombat.value
    ? (KINDS.combat.find((k) => !abilities.value.some((a) => a.kind === k)) ?? "alternate_sprint")
    : KINDS[props.group][0]!;
  const ability: Ability = {
    kind,
    sortOrder,
    isEnhanced: false,
    icon: null,
    parameters: isCombat.value ? {} : null,
    i18n: {
      "zh-TW": {
        name: "",
        description: "",
        labels: isCombat.value ? [] : null,
        labelsByLevel: null,
      },
    },
  };
  abilities.value.push(ability);
  expanded.add(ability);
}
function addEnhanced(a: Ability) {
  // 編輯過的陣列裡會有 Vue 的 proxy，structuredClone 無法複製
  const enhanced: Ability = { ...JSON.parse(JSON.stringify(a)), isEnhanced: true };
  abilities.value.push(enhanced);
  expanded.add(enhanced);
}
const remove = (index: number) => abilities.value.splice(index, 1);
</script>

<template>
  <div data-lore-list class="flex flex-col gap-3">
    <div v-if="isCombat" class="flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:gap-4">
      <span class="text-muted">詳細屬性預覽等級</span>
      <div class="flex items-center gap-4 sm:w-80">
        <USlider
          v-model="level"
          :min="1"
          :max="15"
          :step="1"
          aria-label="詳細屬性預覽等級"
          :aria-valuetext="`${level} 級`"
          class="h-10 flex-1"
        />
        <span class="w-10 text-end font-medium tabular-nums">{{ level }} 級</span>
      </div>
    </div>

    <p v-else-if="items.some(({ a }) => a.isEnhanced)" class="text-sm text-muted">
      排序時，原版與加強版會一起移動。
    </p>
    <div
      v-for="card in cards"
      :key="keyOf(card[0]!.a)"
      :data-lore-index="isCombat ? undefined : card[0]!.a.sortOrder"
      class="rounded-xl border border-default min-w-0 divide-y divide-default"
      :class="isCombat ? 'p-4 sm:p-6' : 'p-3 sm:p-4'"
    >
      <div
        v-for="({ a, index }, position) in card"
        :key="keyOf(a)"
        class="py-3 first:pt-0 last:pb-0 sm:py-4 sm:first:pt-0 sm:last:pb-0"
      >
        <div class="flex flex-wrap items-center gap-2">
          <AdminAsset
            v-if="a.icon"
            :asset="skillAsset(a.icon)"
            img-class="size-8 rounded-full bg-elevated"
          />
          <button
            type="button"
            :aria-expanded="expanded.has(a)"
            class="flex items-center gap-2 flex-1 min-w-24 text-start font-medium"
            @click="toggle(a)"
          >
            <UIcon
              :name="expanded.has(a) ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
              class="size-4 shrink-0 text-muted"
            />
            <span v-if="!isCombat && position === 0" class="text-muted tabular-nums">{{
              a.sortOrder
            }}</span>
            <span class="flex min-w-0 flex-col">
              <span v-if="isCombat" class="text-xs text-muted">{{ KIND_LABELS[a.kind] }}</span>
              <span class="truncate">{{ a.i18n["zh-TW"].name || "（未命名）" }}</span>
            </span>
          </button>
          <AdminSourceTag name="技能" :label="a.i18n['zh-TW'].name" :item="a" />
          <UBadge
            v-if="a.isEnhanced"
            :label="group === 'constellation' ? '加強後' : '加強版'"
            color="info"
            variant="subtle"
          />
          <UBadge v-else-if="hasEnhanced(a)" label="原版" color="neutral" variant="subtle" />
          <div class="ms-auto flex items-center gap-1 max-sm:basis-full max-sm:justify-end">
            <UButton
              v-if="!a.isEnhanced && !hasEnhanced(a)"
              label="建立加強版"
              size="xs"
              variant="ghost"
              @click="addEnhanced(a)"
            />
            <AdminMoveButtons
              v-if="!isCombat && position === 0"
              :indices="indices"
              :index="a.sortOrder"
              @move="move"
              @remove="remove(index)"
            />
            <UButton
              v-else
              icon="i-lucide-trash-2"
              size="xs"
              variant="ghost"
              color="error"
              :aria-label="a.isEnhanced ? '刪除加強版' : '刪除'"
              @click="remove(index)"
            />
          </div>
        </div>

        <div v-show="expanded.has(a)" class="mt-5 flex flex-col gap-5 min-w-0">
          <div
            class="grid gap-4 sm:grid-cols-2"
            :class="isCombat ? 'xl:grid-cols-4' : 'xl:grid-cols-3'"
          >
            <UFormField v-if="isCombat" label="種類" :name="`abilities.${index}.kind`">
              <USelect v-model="a.kind" :items="kindItems" class="w-full" />
            </UFormField>
            <UFormField
              label="名稱"
              :name="`abilities.${index}.i18n.zh-TW.name`"
              class="sm:col-span-2"
            >
              <UInput v-model="a.i18n['zh-TW'].name" class="w-full" />
            </UFormField>
            <UFormField label="圖示" :name="`abilities.${index}.icon`">
              <UInput
                :model-value="a.icon ?? ''"
                class="w-full"
                @update:model-value="(v) => (a.icon = String(v).trim() || null)"
              />
            </UFormField>
          </div>

          <div class="grid gap-3 lg:grid-cols-2">
            <UFormField label="描述" :name="`abilities.${index}.i18n.zh-TW.description`">
              <AdminTextarea
                v-model="a.i18n['zh-TW'].description"
                :rows="4"
                :maxrows="20"
                class="w-full text-sm leading-relaxed"
              />
            </UFormField>
            <div class="flex flex-col gap-1">
              <span class="text-sm text-muted">預覽</span>
              <!-- eslint-disable-next-line vue/no-v-html -->
              <div
                class="text-sm leading-relaxed rounded-md bg-elevated/50 p-3"
                v-html="preview(a)"
              />
            </div>
          </div>

          <template v-if="isCombat">
            <section class="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <h4 class="font-medium text-sm lg:col-span-2">共用屬性</h4>
              <div class="flex min-w-0 flex-col gap-3">
                <p class="text-sm text-muted">
                  顯示格式可引用倍率，例如 {param1:F1P} 會顯示為一位小數的百分比。
                </p>
                <AdminCharacterAttributeRows
                  v-model="a.i18n['zh-TW'].labels"
                  :path="`abilities.${index}.i18n.zh-TW.labels`"
                />
              </div>
              <div class="flex min-w-0 flex-col gap-3 lg:sticky lg:top-4 lg:self-start">
                <div class="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
                  <span>{{ level }} 級預覽</span>
                  <UCheckbox
                    v-if="a.i18n['zh-TW'].labelsByLevel"
                    label="預覽分級設定"
                    :model-value="previewByLevel.has(a)"
                    @update:model-value="
                      (checked) =>
                        checked === true ? previewByLevel.add(a) : previewByLevel.delete(a)
                    "
                  />
                </div>
                <dl
                  class="text-sm rounded-md bg-elevated/50 p-3 grid grid-cols-1 sm:grid-cols-2 break-words gap-x-4 gap-y-1 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto"
                >
                  <template v-for="(row, i) in attributes(a)" :key="i">
                    <dt class="text-muted">{{ row.text }}</dt>
                    <dd>{{ row.value }}</dd>
                  </template>
                </dl>
              </div>
            </section>

            <details class="text-sm">
              <summary class="cursor-pointer text-muted">
                倍率（{{ Object.keys(a.parameters ?? {}).length }} 個參數）
              </summary>
              <div class="pt-2">
                <AdminCharacterParameters v-model="a.parameters" />
              </div>
            </details>

            <details class="text-sm">
              <summary class="cursor-pointer text-muted">
                分級屬性（{{ a.i18n["zh-TW"].labelsByLevel ? "自訂" : "沿用共用屬性" }}）
              </summary>
              <div class="pt-3">
                <AdminCharacterLevelLabels
                  v-model="a.i18n['zh-TW'].labelsByLevel"
                  :base="a.i18n['zh-TW'].labels"
                  :path="`abilities.${index}.i18n.zh-TW.labelsByLevel`"
                />
              </div>
            </details>
          </template>
        </div>
      </div>
    </div>

    <UButton
      icon="i-lucide-plus"
      :label="group === 'combat' ? '新增技能' : group === 'passive' ? '新增固有天賦' : '新增命之座'"
      variant="outline"
      class="self-start"
      @click="add"
    />
  </div>
</template>
