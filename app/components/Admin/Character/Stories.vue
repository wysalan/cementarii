<script setup lang="ts">
import type { CharacterDraft } from "#shared/admin/schemas";

type Story = CharacterDraft["lore"]["zh-TW"]["stories"][number];
const stories = defineModel<Story[]>({ required: true });
const base = "lore.zh-TW.stories";

/** 選填欄位：空白時拿掉整個欄位 */
function setOptional(s: Story, key: "title2" | "text2" | "tips", v: unknown) {
  const text = String(v ?? "");
  if (text.trim()) s[key] = text;
  else delete s[key];
}
const add = () => stories.value.push({ title: "", text: "" });
const keyOf = loreRowKey();
const indices = computed(() => stories.value.map((_, i) => i));
</script>

<template>
  <div data-lore-list class="flex flex-col gap-2">
    <details
      :data-lore-index="i"
      v-for="(s, i) in stories"
      :key="keyOf(s)"
      class="rounded-lg border border-default"
    >
      <summary class="cursor-pointer p-2 sm:p-3 flex flex-wrap items-center gap-1 sm:gap-2">
        <span class="font-medium flex-1 min-w-16 truncate">{{ s.title || "（未命名）" }}</span>
        <AdminSourceTag name="故事" :label="s.title" :item="s" />
        <AdminMoveButtons
          :indices="indices"
          :index="i"
          @move="(from, to) => moveVisible(stories, indices, from, to)"
          @remove="stories.splice(i, 1)"
        />
      </summary>
      <div class="flex flex-col gap-3 p-3 pt-0">
        <UFormField label="標題" :name="`${base}.${i}.title`" required>
          <UInput v-model="s.title" class="w-full" />
        </UFormField>
        <UFormField label="內容" :name="`${base}.${i}.text`">
          <AdminTextarea v-model="s.text" :rows="4" :maxrows="30" class="w-full" />
        </UFormField>
        <div class="grid gap-3 sm:grid-cols-2">
          <UFormField label="第二段標題" :name="`${base}.${i}.title2`">
            <UInput
              :model-value="s.title2 ?? ''"
              class="w-full"
              @update:model-value="(v) => setOptional(s, 'title2', v)"
            />
          </UFormField>
          <UFormField label="解鎖條件" :name="`${base}.${i}.tips`">
            <UInput
              :model-value="s.tips ?? ''"
              class="w-full"
              @update:model-value="(v) => setOptional(s, 'tips', v)"
            />
          </UFormField>
        </div>
        <UFormField label="第二段內容" :name="`${base}.${i}.text2`">
          <AdminTextarea
            :model-value="s.text2 ?? ''"
            :rows="2"
            :maxrows="30"
            class="w-full"
            @update:model-value="(v) => setOptional(s, 'text2', v)"
          />
        </UFormField>
      </div>
    </details>
    <UButton
      icon="i-lucide-plus"
      label="新增故事"
      variant="ghost"
      class="self-start"
      @click="add"
    />
  </div>
</template>
