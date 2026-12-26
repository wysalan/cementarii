<script setup lang="ts">
import { versionDraft, type VersionDraft } from "#shared/admin/schemas";

const props = defineProps<{ versions: string[]; emptyLabel?: string }>();
const model = defineModel<string>({ required: true });
const items = computed(() => [
  { label: "新增版本…", value: "create", icon: "i-lucide-plus" },
  ...(props.emptyLabel ? [{ label: props.emptyLabel, value: "none" }] : []),
  ...props.versions.map((value) => ({ label: value, value })),
]);
const open = ref(false);
const saving = ref(false);
const draft = reactive<VersionDraft>({ version: "", releasedOn: null });
const adminFetch = useAdminApi();
const error = ref("");

function select(value: string) {
  if (value !== "create") {
    model.value = value;
    return;
  }
  draft.version = "";
  draft.releasedOn = null;
  error.value = "";
  open.value = true;
}

async function createVersion() {
  if (saving.value) return;
  saving.value = true;
  error.value = "";
  try {
    const { data } = await adminFetch<{ data: VersionDraft }>("versions", {
      method: "POST",
      body: { data: draft },
    });
    await refreshNuxtData("admin-versions");
    model.value = data.version;
    open.value = false;
  } catch (e) {
    error.value = apiError(e).message;
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <USelect
    :model-value="model"
    :items="items"
    class="w-full"
    placeholder="選擇版本"
    @update:model-value="select"
  />
  <UModal
    v-model:open="open"
    title="新增遊戲版本"
    description="版本會立即建立並選取，角色仍需另外儲存。"
    :dismissible="!saving"
    :close="!saving"
  >
    <template #body>
      <UForm
        :schema="versionDraft"
        :state="draft"
        class="flex flex-col gap-4"
        @submit="createVersion"
      >
        <AdminVersionFields :state="draft" is-new />
        <UAlert v-if="error" color="error" :title="error" />
        <div class="flex justify-end gap-2">
          <UButton label="取消" :disabled="saving" @click="open = false" />
          <UButton
            type="submit"
            label="新增並選取"
            color="primary"
            variant="solid"
            :loading="saving"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
