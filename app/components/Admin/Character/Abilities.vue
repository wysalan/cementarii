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

// 預覽用前台的 parser，技能攤平成前台 API 的形狀
const flat = computed(() =>
  abilities.value.map((a) => ({ ...a, ...a.i18n["zh-TW"] })),
) as ComputedRef<never[]>;
const preview = (a: Ability) =>
  parseDescriptionText(a.i18n["zh-TW"].description, flat.value, props.glossary as never);
const level = ref(10);
const attributes = (a: Ability) =>
  parseTalentAttributes({ ...a, ...a.i18n["zh-TW"] } as never, level.value);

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
  abilities.value.push({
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
  });
}
const addEnhanced = (a: Ability) =>
  abilities.value.push({ ...structuredClone(toRaw(a)), isEnhanced: true });
const remove = (index: number) => abilities.value.splice(index, 1);
</script>

<template>
  <div class="flex flex-col gap-4">
    <div v-if="isCombat" class="flex items-center gap-2 text-sm">
      <span class="text-muted">詳細屬性預覽等級</span>
      <USelect
        v-model="level"
        :items="Array.from({ length: 15 }, (_, i) => i + 1)"
        size="sm"
        class="w-20"
      />
    </div>

    <div
      v-for="{ a, index } in items"
      :key="index"
      class="rounded-lg border border-default p-3 flex flex-col gap-3"
    >
      <div class="flex flex-wrap items-center gap-2">
        <AdminAsset
          v-if="a.icon"
          :asset="skillAsset(a.icon)"
          img-class="size-8 rounded-full bg-elevated"
        />
        <span class="font-semibold">{{ a.i18n["zh-TW"].name || "（未命名）" }}</span>
        <AdminSourceTag name="技能" :label="a.i18n['zh-TW'].name" :item="a" />
        <UBadge v-if="a.isEnhanced" label="加強後" color="info" variant="subtle" />
        <div class="ms-auto flex items-center gap-1">
          <UButton
            v-if="!a.isEnhanced && !hasEnhanced(a)"
            label="建立加強版"
            size="xs"
            variant="ghost"
            @click="addEnhanced(a)"
          />
          <UButton
            icon="i-lucide-trash-2"
            size="xs"
            variant="ghost"
            color="error"
            aria-label="刪除"
            @click="remove(index)"
          />
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-4">
        <UFormField v-if="isCombat" label="種類" :name="`abilities.${index}.kind`">
          <USelect v-model="a.kind" :items="kindItems" class="w-full" />
        </UFormField>
        <UFormField v-else label="順序" :name="`abilities.${index}.sortOrder`">
          <UInput v-model.number="a.sortOrder" type="number" class="w-full" />
        </UFormField>
        <UFormField label="名稱" :name="`abilities.${index}.i18n.zh-TW.name`" class="sm:col-span-2">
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
          <UTextarea
            v-model="a.i18n['zh-TW'].description"
            autoresize
            :rows="4"
            :maxrows="20"
            class="w-full font-mono text-xs"
          />
        </UFormField>
        <div class="flex flex-col gap-1">
          <span class="text-sm text-muted">預覽</span>
          <!-- eslint-disable-next-line vue/no-v-html -->
          <div class="text-sm leading-relaxed rounded-md bg-elevated/50 p-3" v-html="preview(a)" />
        </div>
      </div>

      <template v-if="isCombat">
        <div class="grid gap-3 lg:grid-cols-2">
          <UFormField
            label="詳細屬性（labels）"
            :name="`abilities.${index}.i18n.zh-TW.labels`"
            help="一行一個，例如「一段傷害|{param1:F1P}」"
          >
            <AdminLinesInput
              :model-value="a.i18n['zh-TW'].labels ?? []"
              @update:model-value="(v) => (a.i18n['zh-TW'].labels = v)"
            />
          </UFormField>
          <div class="flex flex-col gap-1">
            <span class="text-sm text-muted">{{ level }} 級預覽</span>
            <dl
              class="text-sm rounded-md bg-elevated/50 p-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1"
            >
              <template v-for="(row, i) in attributes(a)" :key="i">
                <dt class="text-muted">{{ row.text }}</dt>
                <dd>{{ row.value }}</dd>
              </template>
            </dl>
          </div>
        </div>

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
            各等級的 labels（{{ a.i18n["zh-TW"].labelsByLevel ? "有" : "與 labels 相同" }}）
          </summary>
          <div class="pt-2">
            <UFormField
              :name="`abilities.${index}.i18n.zh-TW.labelsByLevel`"
              help="格式會隨等級改變時才需要（例如 F1P → P）：15 個陣列；留空表示各等級都與 labels 相同"
            >
              <AdminJsonInput v-model="a.i18n['zh-TW'].labelsByLevel" />
            </UFormField>
          </div>
        </details>
      </template>
    </div>

    <UButton icon="i-lucide-plus" label="新增" variant="ghost" class="self-start" @click="add" />
  </div>
</template>
