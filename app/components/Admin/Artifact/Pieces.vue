<script setup lang="ts">
import type { ArtifactDraft } from "#shared/admin/schemas";
import { relicAsset } from "#shared/sources/assets";
import { ARTIFACT_SLOTS, type ArtifactSlot } from "#shared/sources/artifact";

const pieces = defineModel<ArtifactDraft["pieces"]>({ required: true });

const SLOT_LABELS: Record<ArtifactSlot, string> = {
  flower: "生之花",
  plume: "死之羽",
  sands: "時之沙",
  goblet: "空之杯",
  circlet: "理之冠",
};
const nullable = (v: unknown) => (String(v ?? "").trim() ? String(v) : null);
const expanded = reactive<Partial<Record<ArtifactSlot, boolean>>>({});
function add(slot: ArtifactSlot) {
  pieces.value[slot] = {
    icon: "",
    i18n: { "zh-TW": { name: "", description: null, story: null } },
  };
  expanded[slot] = true;
}
function remove(slot: ArtifactSlot) {
  delete pieces.value[slot];
  delete expanded[slot];
}
</script>

<template>
  <section
    v-for="slot in ARTIFACT_SLOTS"
    :key="slot"
    class="min-w-0 rounded-xl border border-default p-4 sm:p-6"
  >
    <div class="flex items-center gap-2">
      <AdminAsset
        v-if="pieces[slot]?.icon"
        :asset="relicAsset(pieces[slot].icon)"
        img-class="size-10"
      />
      <button
        v-if="pieces[slot]"
        type="button"
        :aria-expanded="!!expanded[slot]"
        class="flex min-w-0 flex-1 items-center gap-2 text-start font-medium"
        @click="expanded[slot] = !expanded[slot]"
      >
        <UIcon
          :name="expanded[slot] ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
          class="size-4 shrink-0 text-muted"
        />
        <span class="flex min-w-0 flex-col">
          <span class="text-xs text-muted">{{ SLOT_LABELS[slot] }}</span>
          <span class="truncate">{{ pieces[slot].i18n["zh-TW"].name || "（未命名）" }}</span>
        </span>
      </button>
      <h3 v-else class="flex-1 font-semibold">{{ SLOT_LABELS[slot] }}</h3>
      <UButton
        v-if="pieces[slot]"
        icon="i-lucide-x"
        size="xs"
        variant="ghost"
        color="neutral"
        :aria-label="`移除${SLOT_LABELS[slot]}`"
        @click="remove(slot)"
      />
      <UButton
        v-else
        icon="i-lucide-plus"
        label="新增"
        size="xs"
        variant="ghost"
        @click="add(slot)"
      />
    </div>
    <div v-if="pieces[slot]" v-show="expanded[slot]" class="mt-5 flex flex-col gap-5">
      <div class="grid gap-4 sm:grid-cols-2">
        <AdminSourceField label="名稱" :name="`pieces.${slot}.i18n.zh-TW.name`" required>
          <UInput v-model="pieces[slot].i18n['zh-TW'].name" class="w-full" />
        </AdminSourceField>
        <AdminSourceField label="圖示" :name="`pieces.${slot}.icon`" required>
          <UInput v-model="pieces[slot].icon" class="w-full" />
        </AdminSourceField>
      </div>
      <AdminSourceField label="簡介" :name="`pieces.${slot}.i18n.zh-TW.description`">
        <AdminTextarea
          :model-value="pieces[slot].i18n['zh-TW'].description ?? ''"
          :rows="2"
          class="w-full"
          @update:model-value="(v) => (pieces[slot]!.i18n['zh-TW'].description = nullable(v))"
        />
      </AdminSourceField>
      <AdminSourceField label="故事" :name="`pieces.${slot}.i18n.zh-TW.story`">
        <AdminTextarea
          :model-value="pieces[slot].i18n['zh-TW'].story ?? ''"
          :rows="4"
          class="w-full"
          @update:model-value="(v) => (pieces[slot]!.i18n['zh-TW'].story = nullable(v))"
        />
      </AdminSourceField>
    </div>
  </section>
</template>
