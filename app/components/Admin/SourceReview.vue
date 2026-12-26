<script setup lang="ts">
import { diffDetailed } from "#shared/admin/diff";
import type { SourceId } from "#shared/sources/suggest";

const review = useSourceReview();
const { selected } = review;
const labels: Partial<Record<SourceId, string>> = { yatta: "Yatta", hoyowiki: "HoYoWiki" };
const wide = ref(true);
onMounted(() => {
  const query = window.matchMedia("(min-width: 768px)");
  const update = () => (wide.value = query.matches);
  update();
  query.addEventListener("change", update);
  onScopeDispose(() => query.removeEventListener("change", update));
});
</script>

<template>
  <USlideover
    :open="!!selected"
    :side="wide ? 'right' : 'bottom'"
    :title="selected?.label || '擷取結果'"
    description="可重新選擇來源，關閉則保留表單目前的內容。"
    :ui="{ content: wide ? 'max-w-2xl' : 'max-h-[85vh]' }"
    @update:open="
      (v) => {
        if (!v) selected = undefined;
      }
    "
  >
    <template #body>
      <section v-for="f in selected?.fields" :key="f.path" class="mb-6 flex flex-col gap-3">
        <h3 v-if="(selected?.fields.length ?? 0) > 1" class="font-medium break-all">
          {{ f.path }}
        </h3>
        <div v-for="(value, source) in f.values" :key="source" class="flex flex-col gap-2">
          <AdminDiffList
            :entries="diffDetailed(f.current, value, f.path)"
            before-label="擷取前"
            :after-label="labels[source]"
          />
          <UButton
            class="self-start"
            color="primary"
            variant="solid"
            :label="`採用 ${labels[source] ?? source}`"
            @click="review.choose(f, source)"
          />
        </div>
        <UButton
          v-if="f.current !== undefined"
          class="self-start"
          label="還原擷取前的值"
          @click="review.choose(f)"
        />
      </section>
    </template>
  </USlideover>
</template>
