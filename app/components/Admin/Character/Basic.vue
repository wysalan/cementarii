<script setup lang="ts">
import { storageConfig } from "@/site.config";
import { BODY_TYPES, ELEMENTS, WEAPON_TYPES, type CharacterDraft } from "#shared/admin/schemas";

const props = defineProps<{ isNew: boolean; versions: string[] }>();
const state = defineModel<CharacterDraft>({ required: true });
const text = computed(() => state.value.i18n["zh-TW"]);

const { t } = useI18n();
const NONE = "none";
const elementItems = [
  { label: "無元素", value: NONE },
  ...ELEMENTS.map((e) => ({ label: t(`element.${e}`), value: e })),
];
const weaponItems = WEAPON_TYPES.map((w) => ({ label: t(`weaponType.${w}`), value: w }));
const BODY_LABELS: Record<(typeof BODY_TYPES)[number], string> = {
  boy: "少年",
  girl: "少女",
  lady: "成女",
  male: "成男",
  loli: "蘿莉",
};
const bodyItems = BODY_TYPES.map((b) => ({ label: BODY_LABELS[b], value: b }));
const rarityItems = [4, 5].map((n) => ({ label: "★".repeat(n), value: n }));
const versionItems = computed(() => props.versions.map((v) => ({ label: v, value: v })));
const optionalVersionItems = computed(() => [{ label: "無", value: NONE }, ...versionItems.value]);

/** 空字串存成 NULL */
const nullable = (v: unknown) => (String(v ?? "").trim() ? String(v) : null);
const nullableNumber = (v: unknown) =>
  v === "" || v === null || v === undefined ? null : Number(v);

// 實裝時間以 UTC+8 顯示與輸入
const OFFSET = 8 * 3600e3;
const releasedAtInput = computed({
  get: () =>
    state.value.releasedAt
      ? new Date(Date.parse(state.value.releasedAt) + OFFSET).toISOString().slice(0, 16)
      : "",
  set: (v: string) => {
    state.value.releasedAt = v ? new Date(`${v}:00+08:00`).toISOString() : null;
  },
});

const VOICE_ACTORS = [
  { key: "zhCN", label: "中文" },
  { key: "ja", label: "日文" },
  { key: "en", label: "英文" },
  { key: "ko", label: "韓文" },
] as const;
</script>

<template>
  <div class="grid gap-4 sm:grid-cols-2">
    <UFormField label="slug" name="slug" help="前台網址用，建立後不能修改" required>
      <UInput v-model="state.slug" :disabled="!isNew" class="w-full" />
    </UFormField>
    <UFormField label="遊戲 ID" name="gameId" required>
      <UInput v-model.number="state.gameId" type="number" class="w-full" />
    </UFormField>
    <UFormField label="名稱" name="i18n.zh-TW.name" required>
      <UInput v-model="text.name" class="w-full" />
    </UFormField>
    <UFormField label="稱號" name="i18n.zh-TW.title">
      <UInput
        :model-value="text.title ?? ''"
        class="w-full"
        @update:model-value="(v) => (text.title = nullable(v))"
      />
    </UFormField>
    <UFormField label="元素" name="element">
      <USelect
        :model-value="state.element ?? NONE"
        :items="elementItems"
        class="w-full"
        @update:model-value="
          (v) => (state.element = v === NONE ? null : (v as CharacterDraft['element']))
        "
      />
    </UFormField>
    <UFormField label="武器" name="weaponType" required>
      <USelect v-model="state.weaponType" :items="weaponItems" class="w-full" />
    </UFormField>
    <UFormField label="稀有度" name="rarity" required>
      <USelect v-model="state.rarity" :items="rarityItems" class="w-full" />
    </UFormField>
    <UFormField label="體型" name="bodyType" required>
      <USelect v-model="state.bodyType" :items="bodyItems" class="w-full" />
    </UFormField>
    <UFormField label="所屬代碼" name="association" help="例如 ASSOC_LIYUE" required>
      <UInput v-model="state.association" class="w-full" />
    </UFormField>
    <UFormField label="地區" name="i18n.zh-TW.region">
      <UInput
        :model-value="text.region ?? ''"
        class="w-full"
        @update:model-value="(v) => (text.region = nullable(v))"
      />
    </UFormField>
    <UFormField label="所屬" name="i18n.zh-TW.affiliation">
      <UInput
        :model-value="text.affiliation ?? ''"
        class="w-full"
        @update:model-value="(v) => (text.affiliation = nullable(v))"
      />
    </UFormField>
    <UFormField label="命之座" name="i18n.zh-TW.constellationName">
      <UInput
        :model-value="text.constellationName ?? ''"
        class="w-full"
        @update:model-value="(v) => (text.constellationName = nullable(v))"
      />
    </UFormField>
    <UFormField label="生日" name="birthMonth">
      <div class="flex items-center gap-2">
        <UInput
          :model-value="String(state.birthMonth ?? '')"
          type="number"
          placeholder="月"
          class="w-20"
          @update:model-value="(v) => (state.birthMonth = nullableNumber(v))"
        />
        <span>月</span>
        <UInput
          :model-value="String(state.birthDay ?? '')"
          type="number"
          placeholder="日"
          class="w-20"
          @update:model-value="(v) => (state.birthDay = nullableNumber(v))"
        />
        <span>日</span>
      </div>
    </UFormField>
    <UFormField label="實裝版本" name="releasedIn" required>
      <USelect v-model="state.releasedIn" :items="versionItems" class="w-full" />
    </UFormField>
    <UFormField label="實裝時間（UTC+8）" name="releasedAt">
      <UInput v-model="releasedAtInput" type="datetime-local" class="w-full" />
    </UFormField>
    <UFormField label="角色加強版本" name="enhancedIn">
      <USelect
        :model-value="state.enhancedIn ?? NONE"
        :items="optionalVersionItems"
        class="w-full"
        @update:model-value="(v) => (state.enhancedIn = v === NONE ? null : String(v))"
      />
    </UFormField>
  </div>

  <UFormField label="簡介" name="i18n.zh-TW.description" required>
    <UTextarea v-model="text.description" autoresize :rows="2" class="w-full" />
  </UFormField>

  <div class="grid gap-4 sm:grid-cols-2">
    <UFormField label="頭像" name="images.icon" required>
      <div class="flex items-center gap-2">
        <img
          v-if="state.images.icon"
          :src="`${storageConfig.baseUrl}/avatar-icon/${state.images.icon}.webp`"
          alt=""
          class="size-12 shrink-0 rounded-full bg-elevated"
        />
        <UInput v-model="state.images.icon" class="w-full" />
      </div>
    </UFormField>
    <UFormField label="立繪" name="images.gacha" required>
      <div class="flex items-center gap-2">
        <img
          v-if="state.images.gacha"
          :src="`${storageConfig.baseUrl}/avatar-img/${state.images.gacha}.webp`"
          alt=""
          class="h-12 shrink-0"
        />
        <UInput v-model="state.images.gacha" class="w-full" />
      </div>
    </UFormField>
  </div>

  <UFormField label="聲優" name="i18n.zh-TW.voiceActors">
    <div class="flex flex-col gap-2">
      <UCheckbox
        label="沒有聲優資料"
        :model-value="text.voiceActors === null"
        @update:model-value="
          (v) => (text.voiceActors = v ? null : { en: '', ja: '', ko: '', zhCN: '' })
        "
      />
      <div v-if="text.voiceActors" class="grid gap-2 sm:grid-cols-2">
        <UInput
          v-for="va in VOICE_ACTORS"
          :key="va.key"
          v-model="text.voiceActors[va.key]"
          class="w-full"
        >
          <template #leading>
            <span class="text-xs text-muted">{{ va.label }}</span>
          </template>
        </UInput>
      </div>
    </div>
  </UFormField>

  <div class="grid gap-4 sm:grid-cols-2">
    <UFormField label="Yatta ID" name="sourceRefs.yatta">
      <UInput
        :model-value="String(state.sourceRefs.yatta ?? '')"
        class="w-full"
        @update:model-value="(v) => (state.sourceRefs.yatta = String(v).trim() || undefined)"
      />
    </UFormField>
    <UFormField label="HoYoWiki ID" name="sourceRefs.hoyowiki">
      <UInput
        :model-value="state.sourceRefs.hoyowiki ?? ''"
        class="w-full"
        @update:model-value="(v) => (state.sourceRefs.hoyowiki = String(v).trim() || undefined)"
      />
    </UFormField>
  </div>
</template>
