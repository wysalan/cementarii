<script setup lang="ts">
import { storageConfig } from "@/site.config";
import type { CharacterDraft } from "#shared/admin/schemas";

type Outfit = CharacterDraft["outfits"][number];
const outfits = defineModel<Outfit[]>({ required: true });
const props = defineProps<{ versions: string[]; gameId: number; images: Outfit["images"] }>();
const base = "outfits";

const NONE = "none";
const versionItems = computed(() => [
  { label: "未填", value: NONE },
  ...props.versions.map((v) => ({ label: v, value: v })),
]);

/** 只能有一套預設衣裝 */
function setDefault(o: Outfit) {
  for (const x of outfits.value) x.isDefault = x === o;
}
function add() {
  // 衣裝 ID 規則：200000 + 角色編號 × 100 + 順序
  const first = 200000 + (props.gameId - 10000000) * 100;
  const used = new Set(outfits.value.map((o) => o.outfitId));
  let outfitId = first;
  while (used.has(outfitId)) outfitId++;
  outfits.value.push({
    outfitId,
    variant: outfits.value[0]?.variant ?? "default",
    isDefault: !outfits.value.length,
    images: outfits.value.length ? { icon: "", gacha: "" } : { ...props.images },
    releasedIn: null,
    i18n: { "zh-TW": { name: "", description: null } },
  });
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div
      v-for="(o, i) in outfits"
      :key="i"
      class="rounded-lg border border-default p-3 flex flex-col gap-3"
    >
      <div class="flex items-center gap-3">
        <img
          v-if="o.images.icon"
          :src="`${storageConfig.baseUrl}/avatar-icon/${o.images.icon}.webp`"
          alt=""
          class="size-12 rounded-full bg-elevated"
        />
        <span class="font-semibold flex-1 min-w-0 truncate">
          {{ o.i18n["zh-TW"].name || "（未命名）" }}
        </span>
        <UBadge v-if="o.isDefault" label="預設" variant="subtle" />
        <UButton v-else label="設為預設" size="xs" variant="ghost" @click="setDefault(o)" />
        <UButton
          icon="i-lucide-trash-2"
          size="xs"
          variant="ghost"
          color="error"
          aria-label="刪除"
          @click="outfits.splice(i, 1)"
        />
      </div>
      <div class="grid gap-3 sm:grid-cols-4">
        <UFormField label="衣裝 ID" :name="`${base}.${i}.outfitId`">
          <UInput v-model.number="o.outfitId" type="number" class="w-full" />
        </UFormField>
        <UFormField label="變體" :name="`${base}.${i}.variant`" help="一般為 default">
          <UInput v-model="o.variant" class="w-full" />
        </UFormField>
        <UFormField label="名稱" :name="`${base}.${i}.i18n.zh-TW.name`" required>
          <UInput v-model="o.i18n['zh-TW'].name" class="w-full" />
        </UFormField>
        <UFormField label="實裝版本" :name="`${base}.${i}.releasedIn`">
          <USelect
            :model-value="o.releasedIn ?? NONE"
            :items="versionItems"
            class="w-full"
            @update:model-value="(v) => (o.releasedIn = v === NONE ? null : String(v))"
          />
        </UFormField>
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <UFormField label="頭像" :name="`${base}.${i}.images.icon`" required>
          <UInput v-model="o.images.icon" class="w-full" />
        </UFormField>
        <UFormField label="立繪" :name="`${base}.${i}.images.gacha`" required>
          <div class="flex items-center gap-2">
            <img
              v-if="o.images.gacha"
              :src="`${storageConfig.baseUrl}/avatar-img/${o.images.gacha}.webp`"
              alt=""
              class="h-12 shrink-0"
            />
            <UInput v-model="o.images.gacha" class="w-full" />
          </div>
        </UFormField>
      </div>
      <UFormField label="說明" :name="`${base}.${i}.i18n.zh-TW.description`">
        <UTextarea
          :model-value="o.i18n['zh-TW'].description ?? ''"
          autoresize
          :rows="2"
          class="w-full"
          @update:model-value="
            (v) => (o.i18n['zh-TW'].description = String(v).trim() ? String(v) : null)
          "
        />
      </UFormField>
    </div>
    <UButton
      icon="i-lucide-plus"
      label="新增衣裝"
      variant="ghost"
      class="self-start"
      @click="add"
    />
  </div>
</template>
