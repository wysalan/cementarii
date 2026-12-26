<script setup lang="ts">
import { portraitAssetsOf } from "#shared/sources/assets";
import { BODY_TYPES, ELEMENTS, WEAPON_TYPES, type CharacterDraft } from "#shared/admin/schemas";

defineProps<{
  isNew: boolean;
  versions: string[];
  associationSuggestions: string[];
  regionSuggestions: string[];
}>();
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

/** 空字串存成 NULL */
const nullable = (v: unknown) => (String(v ?? "").trim() ? String(v) : null);
const dateOptions = (n: number, unit: string) => [
  { value: 0, label: "未設定" },
  ...Array.from({ length: n }, (_, i) => ({ value: i + 1, label: i + 1 + unit })),
];
const months = dateOptions(12, "月");
const days = dateOptions(31, "日");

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
  <div class="grid gap-5 sm:grid-cols-2">
    <AdminSourceField
      label="網址代稱（slug）"
      name="slug"
      help="前台網址用，建立後不能修改"
      required
    >
      <UInput v-model="state.slug" :disabled="!isNew" class="w-full" />
    </AdminSourceField>
    <AdminSourceField label="遊戲 ID" name="gameId" required>
      <UInput v-model.number="state.gameId" type="number" class="w-full" />
    </AdminSourceField>
    <AdminSourceField label="名稱" name="i18n.zh-TW.name" required>
      <UInput v-model="text.name" class="w-full" />
    </AdminSourceField>
    <AdminSourceField label="稱號" name="i18n.zh-TW.title">
      <UInput
        :model-value="text.title ?? ''"
        class="w-full"
        @update:model-value="(v) => (text.title = nullable(v))"
      />
    </AdminSourceField>
  </div>
  <h3 class="border-t border-default pt-5 font-semibold text-highlighted">角色屬性</h3>
  <div class="grid gap-5 sm:grid-cols-2">
    <AdminSourceField label="元素" name="element">
      <USelect
        :model-value="state.element ?? NONE"
        :items="elementItems"
        class="w-full"
        @update:model-value="
          (v) => (state.element = v === NONE ? null : (v as CharacterDraft['element']))
        "
      />
    </AdminSourceField>
    <AdminSourceField label="武器" name="weaponType" required>
      <USelect v-model="state.weaponType" :items="weaponItems" class="w-full" />
    </AdminSourceField>
    <AdminSourceField label="稀有度" name="rarity" required>
      <USelect v-model="state.rarity" :items="rarityItems" class="w-full" />
    </AdminSourceField>
    <AdminSourceField label="體型" name="bodyType" required>
      <USelect v-model="state.bodyType" :items="bodyItems" class="w-full" />
    </AdminSourceField>
  </div>
  <h3 class="border-t border-default pt-5 font-semibold text-highlighted">角色資料</h3>
  <div class="grid gap-5 sm:grid-cols-2">
    <AdminSourceField label="所屬代碼" name="association" required>
      <UInputMenu
        v-model="state.association"
        mode="autocomplete"
        :items="associationSuggestions"
        open-on-focus
        placeholder="輸入所屬代碼或選用建議"
        autocomplete="off"
        :spellcheck="false"
        class="w-full"
      >
        <template #empty>沒有符合的建議，可直接輸入代碼</template>
      </UInputMenu>
    </AdminSourceField>
    <AdminSourceField label="地區" name="i18n.zh-TW.region">
      <UInputMenu
        :model-value="text.region ?? ''"
        mode="autocomplete"
        :items="regionSuggestions"
        open-on-focus
        placeholder="輸入地區或選用建議"
        autocomplete="off"
        class="w-full"
        @update:model-value="(v) => (text.region = nullable(v))"
      >
        <template #empty>沒有符合的建議，可直接輸入地區</template>
      </UInputMenu>
    </AdminSourceField>
    <AdminSourceField label="所屬" name="i18n.zh-TW.affiliation">
      <UInput
        :model-value="text.affiliation ?? ''"
        class="w-full"
        @update:model-value="(v) => (text.affiliation = nullable(v))"
      />
    </AdminSourceField>
    <AdminSourceField label="命之座" name="i18n.zh-TW.constellationName">
      <UInput
        :model-value="text.constellationName ?? ''"
        class="w-full"
        @update:model-value="(v) => (text.constellationName = nullable(v))"
      />
    </AdminSourceField>
    <AdminSourceField label="生日" name="birthMonth">
      <div class="flex items-center gap-2">
        <USelect
          :model-value="state.birthMonth ?? 0"
          :items="months"
          class="flex-1"
          aria-label="出生月份"
          @update:model-value="(v) => (state.birthMonth = v || null)"
        />
        <USelect
          :model-value="state.birthDay ?? 0"
          :items="days"
          class="flex-1"
          aria-label="出生日期"
          @update:model-value="(v) => (state.birthDay = v || null)"
        />
      </div>
    </AdminSourceField>
  </div>
  <h3 class="border-t border-default pt-5 font-semibold text-highlighted">版本與實裝時間</h3>
  <div class="grid gap-5 sm:grid-cols-2">
    <AdminSourceField label="實裝版本" name="releasedIn" required>
      <AdminVersionSelect v-model="state.releasedIn" :versions="versions" />
    </AdminSourceField>
    <AdminSourceField label="實裝時間（UTC+8）" name="releasedAt">
      <UInput v-model="releasedAtInput" type="datetime-local" class="w-full" />
    </AdminSourceField>
    <AdminSourceField label="角色加強版本" name="enhancedIn">
      <AdminVersionSelect
        :model-value="state.enhancedIn ?? NONE"
        :versions="versions"
        empty-label="無"
        @update:model-value="(v) => (state.enhancedIn = v === NONE ? null : String(v))"
      />
    </AdminSourceField>
  </div>

  <h3 class="border-t border-default pt-5 font-semibold text-highlighted">介紹與圖片</h3>
  <AdminSourceField label="簡介" name="i18n.zh-TW.description" required>
    <AdminTextarea v-model="text.description" :rows="2" class="w-full" />
  </AdminSourceField>

  <div class="grid gap-4 sm:grid-cols-2">
    <AdminSourceField label="頭像" name="images.icon" required>
      <div class="flex items-center gap-2">
        <AdminAsset
          v-if="state.images.icon"
          :asset="portraitAssetsOf(state.images)[0]!"
          img-class="size-12 rounded-full bg-elevated"
        />
        <UInput v-model="state.images.icon" class="w-full" />
      </div>
    </AdminSourceField>
    <AdminSourceField label="立繪" name="images.gacha" required>
      <div class="flex items-center gap-2">
        <AdminAsset
          v-if="state.images.gacha"
          :asset="portraitAssetsOf(state.images)[1]!"
          img-class="h-12"
        />
        <UInput v-model="state.images.gacha" class="w-full" />
      </div>
    </AdminSourceField>
  </div>

  <AdminSourceField label="聲優" name="i18n.zh-TW.voiceActors">
    <div class="flex flex-col gap-2">
      <UCheckbox
        label="沒有聲優資料"
        :model-value="text.voiceActors === null"
        @update:model-value="
          (v) => (text.voiceActors = v ? null : { en: '', ja: '', ko: '', zhCN: '' })
        "
      />
      <div v-if="text.voiceActors" class="grid gap-4 sm:grid-cols-2">
        <UFormField
          v-for="va in VOICE_ACTORS"
          :key="va.key"
          :label="va.label"
          :name="'i18n.zh-TW.voiceActors.' + va.key"
          ><UInput v-model="text.voiceActors[va.key]" class="w-full"
        /></UFormField>
      </div>
    </div>
  </AdminSourceField>

  <div class="grid gap-4 sm:grid-cols-2">
    <AdminSourceField label="HoYoWiki ID" name="sourceRefs.hoyowiki">
      <UInput
        :model-value="state.sourceRefs.hoyowiki ?? ''"
        class="w-full"
        @update:model-value="(v) => (state.sourceRefs.hoyowiki = String(v).trim() || undefined)"
      />
    </AdminSourceField>
  </div>
</template>
