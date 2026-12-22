<script setup lang="ts">
import type { CharacterDraft } from "#shared/admin/schemas";
type Voice = CharacterDraft["lore"]["zh-TW"]["voicelines"][number];
type Task = NonNullable<Voice["tasks"]>[number];
type Quest = Task["questList"][number];
const props = defineProps<{ voice: Voice; base: string }>();
const types = [
  { label: "完成主線任務", value: "finishMainQuest" },
  { label: "完成子任務", value: "finishSubQuest" },
];
function add() {
  (props.voice.tasks ??= []).push({ type: "finishMainQuest", questList: [{ id: Number.NaN }] });
}
function remove(i: number) {
  const tasks = props.voice.tasks!;
  tasks.splice(i, 1);
  if (!tasks.length) delete props.voice.tasks;
}
function setText<K extends "tips" | "chapterTitle" | "questTitle">(
  target: Partial<Record<K, string>>,
  key: K,
  value: string,
) {
  if (value.trim()) target[key] = value;
  else delete target[key];
}
function setChapter(q: Quest, value: string | number) {
  if (value === "") delete q.chapterId;
  else q.chapterId = Number(value);
}
</script>
<template>
  <fieldset class="min-w-0 flex flex-col gap-3 border-t border-default pt-2">
    <legend class="text-sm font-medium">解鎖條件</legend>
    <UFormField label="解鎖提示" :name="base + '.tips'">
      <UInput
        :model-value="voice.tips ?? ''"
        placeholder="例如：好感等級達到4級後開啟"
        class="w-full"
        @update:model-value="(v) => setText(voice, 'tips', String(v))"
      />
    </UFormField>
    <div
      v-for="(task, i) in voice.tasks"
      :key="i"
      class="rounded-lg border border-default p-3 flex flex-col gap-3"
    >
      <div class="flex gap-2 items-center">
        <USelect v-model="task.type" :items="types" aria-label="任務類型" class="flex-1" />
        <UButton
          icon="i-lucide-trash-2"
          aria-label="移除任務條件"
          color="error"
          variant="ghost"
          @click="remove(i)"
        />
      </div>
      <div
        v-for="(quest, j) in task.questList"
        :key="j"
        class="grid grid-cols-2 gap-2 border-t border-default pt-2"
      >
        <UFormField label="任務 ID" required :name="`${base}.tasks.${i}.questList.${j}.id`">
          <UInput
            :model-value="Number.isNaN(quest.id) ? '' : String(quest.id)"
            type="number"
            class="w-full"
            @update:model-value="(v) => (quest.id = v === '' ? Number.NaN : Number(v))"
          />
        </UFormField>
        <UFormField label="章節 ID" :name="`${base}.tasks.${i}.questList.${j}.chapterId`">
          <UInput
            :model-value="String(quest.chapterId ?? '')"
            type="number"
            class="w-full"
            @update:model-value="(v) => setChapter(quest, v)"
          />
        </UFormField>
        <UFormField
          v-for="key in ['chapterTitle', 'questTitle'] as const"
          :key="key"
          :label="key === 'chapterTitle' ? '章節名稱' : '任務名稱'"
          class="col-span-2 sm:col-span-1"
        >
          <UInput
            :model-value="quest[key] ?? ''"
            class="w-full"
            @update:model-value="(v) => setText(quest, key, String(v))"
          />
        </UFormField>
        <UButton
          v-if="task.questList.length > 1"
          label="移除任務"
          variant="ghost"
          color="error"
          class="justify-self-start"
          @click="task.questList.splice(j, 1)"
        />
      </div>
      <UButton
        label="新增任務"
        icon="i-lucide-plus"
        class="self-start"
        @click="task.questList.push({ id: Number.NaN })"
      />
    </div>
    <UButton label="新增任務條件" icon="i-lucide-plus" class="self-start" @click="add" />
  </fieldset>
</template>
