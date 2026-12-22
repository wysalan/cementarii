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
const add = (slot: ArtifactSlot) =>
  (pieces.value[slot] = {
    icon: "",
    i18n: { "zh-TW": { name: "", description: null, story: null } },
  });
</script>

<template>
  <section
    v-for="slot in ARTIFACT_SLOTS"
    :key="slot"
    class="flex flex-col gap-3 border-b border-default pb-4 last:border-0"
  >
    <div class="flex items-center gap-2">
      <h3 class="font-semibold">{{ SLOT_LABELS[slot] }}</h3>
      <UButton
        v-if="pieces[slot]"
        icon="i-lucide-x"
        size="xs"
        variant="ghost"
        color="neutral"
        aria-label="移除這個部位"
        @click="delete pieces[slot]"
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
    <template v-if="pieces[slot]">
      <div class="grid gap-4 sm:grid-cols-2">
        <AdminSourceField label="名稱" :name="`pieces.${slot}.i18n.zh-TW.name`" required>
          <UInput v-model="pieces[slot].i18n['zh-TW'].name" class="w-full" />
        </AdminSourceField>
        <AdminSourceField label="圖示" :name="`pieces.${slot}.icon`" required>
          <div class="flex items-center gap-2">
            <AdminAsset
              v-if="pieces[slot].icon"
              :asset="relicAsset(pieces[slot].icon)"
              img-class="size-10"
            />
            <UInput v-model="pieces[slot].icon" class="w-full" />
          </div>
        </AdminSourceField>
      </div>
      <AdminSourceField label="簡介" :name="`pieces.${slot}.i18n.zh-TW.description`">
        <UTextarea
          :model-value="pieces[slot].i18n['zh-TW'].description ?? ''"
          autoresize
          :rows="2"
          class="w-full"
          @update:model-value="(v) => (pieces[slot]!.i18n['zh-TW'].description = nullable(v))"
        />
      </AdminSourceField>
      <AdminSourceField label="故事" :name="`pieces.${slot}.i18n.zh-TW.story`">
        <UTextarea
          :model-value="pieces[slot].i18n['zh-TW'].story ?? ''"
          autoresize
          :rows="4"
          class="w-full"
          @update:model-value="(v) => (pieces[slot]!.i18n['zh-TW'].story = nullable(v))"
        />
      </AdminSourceField>
    </template>
  </section>
</template>
