<script setup lang="ts">
import type { CharacterDraft } from "#shared/admin/schemas";

type Voiceline = CharacterDraft["lore"]["zh-TW"]["voicelines"][number];
const voicelines = defineModel<Voiceline[]>({ required: true });
const base = "lore.zh-TW.voicelines";

const filter = ref<"all" | Voiceline["type"]>("all");
const q = ref("");
const visible = (v: Voiceline) =>
  (filter.value === "all" || v.type === filter.value) &&
  (!q.value || v.title.includes(q.value) || v.text.includes(q.value));

const typeItems = [
  { label: "友好度", value: "friendship" },
  { label: "戰鬥", value: "battle" },
];
const filterItems = [{ label: "全部", value: "all" }, ...typeItems];

function add() {
  q.value = "";
  voicelines.value.push({
    type: filter.value === "battle" ? "battle" : "friendship",
    title: "",
    text: "",
  });
}
const keyOf = loreRowKey();
const indices = computed(() => voicelines.value.flatMap((row, i) => (visible(row) ? [i] : [])));
</script>

<template>
  <div data-lore-list class="flex flex-col gap-2">
    <div class="flex flex-col sm:flex-row gap-2">
      <UInput v-model="q" icon="i-lucide-search" placeholder="標題或內容" class="sm:w-64" />
      <USelect v-model="filter" :items="filterItems" class="sm:w-32" />
    </div>
    <p v-if="!indices.length" class="text-sm py-3 text-muted" role="status">
      {{ voicelines.length ? "沒有符合篩選條件的語音" : "尚未新增語音" }}
    </p>
    <template v-for="(v, i) in voicelines" :key="keyOf(v)">
      <details :data-lore-index="i" v-show="visible(v)" class="rounded-lg border border-default">
        <summary class="cursor-pointer p-2 sm:p-3 flex flex-wrap items-center gap-1 sm:gap-2">
          <UBadge
            :label="v.type === 'battle' ? '戰鬥' : '友好度'"
            :color="v.type === 'battle' ? 'warning' : 'neutral'"
            variant="subtle"
          />
          <span class="font-medium flex-1 min-w-16 truncate">{{ v.title || "（未命名）" }}</span>
          <AdminSourceTag name="語音" :label="v.title" :item="v" />
          <AdminMoveButtons
            :indices="indices"
            :index="i"
            @move="(from, to) => moveVisible(voicelines, indices, from, to)"
            @remove="voicelines.splice(i, 1)"
          />
        </summary>
        <div class="flex flex-col gap-3 p-3 pt-0">
          <div class="grid gap-3 sm:grid-cols-3">
            <UFormField label="類型" :name="`${base}.${i}.type`">
              <USelect v-model="v.type" :items="typeItems" class="w-full" />
            </UFormField>
            <UFormField label="標題" :name="`${base}.${i}.title`" class="sm:col-span-2" required>
              <UInput v-model="v.title" class="w-full" />
            </UFormField>
          </div>
          <UFormField label="內容" :name="`${base}.${i}.text`" required>
            <AdminTextarea v-model="v.text" :rows="2" :maxrows="20" class="w-full" />
          </UFormField>
          <AdminCharacterVoiceUnlock :voice="v" :base="`${base}.${i}`" />
        </div>
      </details>
    </template>
    <UButton
      icon="i-lucide-plus"
      label="新增語音"
      variant="ghost"
      class="self-start"
      @click="add"
    />
  </div>
</template>
