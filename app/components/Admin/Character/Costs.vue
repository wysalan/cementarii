<script setup lang="ts">
import { storageConfig } from "@/site.config";
import type { CharacterDraft } from "#shared/admin/schemas";

type Cost = CharacterDraft["costs"][number];
const costs = defineModel<Cost[]>({ required: true });
const infoOf = useMaterialInfo();

const KINDS = [
  { kind: "ascension" as const, label: "角色突破", stage: (s: number) => `第 ${s} 階`, max: 8 },
  { kind: "talent" as const, label: "天賦升級", stage: (s: number) => `升到 ${s + 1} 級`, max: 9 },
];

/** 每個階段的素材（保留在整份陣列中的位置） */
const groups = computed(() =>
  KINDS.map((k) => ({
    ...k,
    stages: Array.from({ length: k.max }, (_, i) => i + 1).map((stage) => ({
      stage,
      rows: costs.value
        .map((c, index) => ({ c, index }))
        .filter(({ c }) => c.kind === k.kind && c.stage === stage),
    })),
  })),
);

const add = (kind: Cost["kind"], stage: number) =>
  costs.value.push({ kind, stage, materialId: 0, count: 1 });
</script>

<template>
  <div class="flex flex-col gap-6">
    <section v-for="g in groups" :key="g.kind" class="flex flex-col gap-2">
      <h3 class="font-semibold">{{ g.label }}</h3>
      <div
        v-for="s in g.stages"
        :key="s.stage"
        class="flex flex-col sm:flex-row gap-2 border-b border-default pb-2"
      >
        <span class="text-sm text-muted sm:w-24 shrink-0 pt-1.5">{{ g.stage(s.stage) }}</span>
        <div class="flex flex-col gap-1 w-full">
          <div v-for="{ c, index } in s.rows" :key="index" class="flex items-center gap-2">
            <img
              v-if="infoOf(c.materialId)"
              :src="`${storageConfig.baseUrl}/item-icon/${infoOf(c.materialId)!.icon}.webp`"
              alt=""
              class="size-8 shrink-0"
            />
            <div v-else class="size-8 shrink-0" />
            <UFormField :name="`costs.${index}.materialId`" class="w-22 sm:w-28 shrink-0">
              <UInput v-model.number="c.materialId" type="number" size="sm" class="w-full" />
            </UFormField>
            <span
              class="text-sm truncate min-w-0 flex-1"
              :class="infoOf(c.materialId) === null ? 'text-error' : ''"
            >
              {{
                infoOf(c.materialId) === null ? "找不到素材" : (infoOf(c.materialId)?.name ?? "…")
              }}
            </span>
            <UFormField :name="`costs.${index}.count`" class="w-18 sm:w-24 shrink-0">
              <UInput v-model.number="c.count" type="number" size="sm" class="w-full" />
            </UFormField>
            <UButton
              icon="i-lucide-x"
              size="xs"
              variant="ghost"
              color="neutral"
              aria-label="移除"
              @click="costs.splice(index, 1)"
            />
          </div>
          <UButton
            icon="i-lucide-plus"
            label="素材"
            size="xs"
            variant="ghost"
            class="self-start"
            @click="add(g.kind, s.stage)"
          />
        </div>
      </div>
    </section>
  </div>
</template>
