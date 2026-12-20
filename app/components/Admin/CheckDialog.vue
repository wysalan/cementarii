<script setup lang="ts">
import type { CheckIssue } from "#shared/admin/checks";

/**
 * 發布前檢查的結果：錯誤與警告分開列，點一項跳到對應的分頁。
 * - publish：有錯誤只能關閉；只有警告可以「仍要發布」
 * - save：已發布的資料有錯誤，不能儲存
 * - saved：已儲存，列出剩下的警告
 */
const props = defineProps<{
  issues: CheckIssue[];
  mode: "publish" | "save" | "saved";
  confirming?: boolean;
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ confirm: []; jump: [path: string] }>();

const errors = computed(() => props.issues.filter((i) => i.level === "error"));
const warnings = computed(() => props.issues.filter((i) => i.level === "warning"));

const title = computed(() => {
  if (props.mode === "saved") return "已儲存，還有以下警告";
  if (props.mode === "save") return "已發布的資料不能這樣儲存";
  return errors.value.length ? "還不能發布" : "確認後發布";
});
const description = computed(() => {
  if (props.mode === "saved") return "警告不影響前台顯示，可以之後再補。";
  if (errors.value.length) return "請修正以下錯誤；點一項可以跳到對應的分頁。";
  return "以下是警告，確認沒問題就可以發布。";
});

function jump(path: string) {
  emit("jump", path);
  open.value = false;
}
</script>

<template>
  <UModal v-model:open="open" :title="title" :description="description">
    <template #body>
      <div class="flex flex-col gap-4">
        <section
          v-for="group in [
            { label: '錯誤', items: errors, icon: 'i-lucide-circle-x', color: 'text-error' },
            {
              label: '警告',
              items: warnings,
              icon: 'i-lucide-triangle-alert',
              color: 'text-warning',
            },
          ].filter((g) => g.items.length)"
          :key="group.label"
          class="flex flex-col gap-1"
        >
          <h3 class="text-sm font-semibold">{{ group.label }}（{{ group.items.length }}）</h3>
          <button
            v-for="(i, n) in group.items"
            :key="n"
            type="button"
            class="flex items-start gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-elevated"
            @click="jump(i.path)"
          >
            <UIcon :name="group.icon" class="mt-0.5 shrink-0" :class="group.color" />
            <span class="break-all">{{ i.message }}</span>
          </button>
        </section>
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton label="關閉" @click="open = false" />
        <UButton
          v-if="mode === 'publish' && !errors.length"
          label="仍要發布"
          color="primary"
          variant="solid"
          :loading="confirming"
          @click="emit('confirm')"
        />
      </div>
    </template>
  </UModal>
</template>
