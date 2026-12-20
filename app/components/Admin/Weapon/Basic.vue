<script setup lang="ts">
import { WEAPON_TYPES, type WeaponDraft } from "#shared/admin/schemas";
import { weaponAssets } from "#shared/sources/assets";

const props = defineProps<{ isNew: boolean; versions: string[] }>();
const state = defineModel<WeaponDraft>({ required: true });
const text = computed(() => state.value.i18n["zh-TW"]);

const { t } = useI18n();
const typeItems = WEAPON_TYPES.map((w) => ({ label: t(`weaponType.${w}`), value: w }));
const rarityItems = [1, 2, 3, 4, 5].map((n) => ({ label: "★".repeat(n), value: n }));
const versionItems = computed(() => props.versions.map((v) => ({ label: v, value: v })));
const assets = computed(() => weaponAssets(state.value.images));
</script>

<template>
  <div class="grid gap-4 sm:grid-cols-2">
    <UFormField label="slug" name="slug" help="前台網址用，建立後不能修改" required>
      <UInput v-model="state.slug" :disabled="!isNew" class="w-full" />
    </UFormField>
    <UFormField label="遊戲 ID" name="id" help="建立後不能修改" required>
      <UInput v-model.number="state.id" type="number" :disabled="!isNew" class="w-full" />
    </UFormField>
    <UFormField label="名稱" name="i18n.zh-TW.name" required>
      <UInput v-model="text.name" class="w-full" />
    </UFormField>
    <UFormField label="實裝版本" name="releasedIn" required>
      <USelect v-model="state.releasedIn" :items="versionItems" class="w-full" />
    </UFormField>
    <UFormField label="武器類型" name="weaponType" required>
      <USelect v-model="state.weaponType" :items="typeItems" class="w-full" />
    </UFormField>
    <UFormField label="稀有度" name="rarity" required>
      <USelect v-model="state.rarity" :items="rarityItems" class="w-full" />
    </UFormField>
  </div>

  <UFormField label="簡介" name="i18n.zh-TW.description" required>
    <UTextarea v-model="text.description" autoresize :rows="2" class="w-full" />
  </UFormField>

  <div class="grid gap-4 sm:grid-cols-2">
    <UFormField label="圖示" name="images.icon" required>
      <div class="flex items-center gap-2">
        <AdminAsset v-if="state.images.icon" :asset="assets[0]!" img-class="size-12" />
        <UInput v-model="state.images.icon" class="w-full" />
      </div>
    </UFormField>
    <UFormField label="立繪" name="images.gacha" required>
      <div class="flex items-center gap-2">
        <AdminAsset v-if="state.images.gacha" :asset="assets[1]!" img-class="h-12" />
        <UInput v-model="state.images.gacha" class="w-full" />
      </div>
    </UFormField>
    <UFormField label="Yatta ID" name="sourceRefs.yatta">
      <UInput
        :model-value="String(state.sourceRefs.yatta ?? '')"
        class="w-full"
        @update:model-value="
          (v) => {
            const s = String(v).trim();
            state.sourceRefs.yatta = s ? (/^\d+$/.test(s) ? Number(s) : s) : undefined;
          }
        "
      />
    </UFormField>
  </div>
</template>
