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

function setTips(v: Voiceline, value: unknown) {
  const text = String(value ?? "");
  if (text.trim()) v.tips = text;
  else delete v.tips;
}
function setTasks(v: Voiceline, value: unknown) {
  if (Array.isArray(value) && value.length) v.tasks = value as Voiceline["tasks"];
  else delete v.tasks;
}
const add = () => voicelines.value.push({ type: "friendship", title: "", text: "" });
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex flex-col sm:flex-row gap-2">
      <UInput v-model="q" icon="i-lucide-search" placeholder="標題或內容" class="sm:w-64" />
      <USelect v-model="filter" :items="filterItems" class="sm:w-32" />
    </div>
    <template v-for="(v, i) in voicelines" :key="i">
      <details v-show="visible(v)" class="rounded-lg border border-default">
        <summary class="cursor-pointer p-3 flex items-center gap-2">
          <UBadge
            :label="v.type === 'battle' ? '戰鬥' : '友好度'"
            :color="v.type === 'battle' ? 'warning' : 'neutral'"
            variant="subtle"
          />
          <span class="font-medium flex-1 min-w-0 truncate">{{ v.title || "（未命名）" }}</span>
          <AdminSourceTag name="語音" :label="v.title" :item="v" />
          <AdminMoveButtons v-model="voicelines" :index="i" />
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
            <UTextarea v-model="v.text" autoresize :rows="2" :maxrows="20" class="w-full" />
          </UFormField>
          <UFormField label="解鎖條件" :name="`${base}.${i}.tips`">
            <UInput
              :model-value="v.tips ?? ''"
              class="w-full"
              @update:model-value="(x) => setTips(v, x)"
            />
          </UFormField>
          <UFormField label="解鎖任務" :name="`${base}.${i}.tasks`" help="JSON；留空表示沒有">
            <AdminJsonInput
              :model-value="v.tasks ?? null"
              @update:model-value="(x) => setTasks(v, x)"
            />
          </UFormField>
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
