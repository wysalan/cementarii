<script setup lang="ts" generic="T extends Record<string, unknown>">
/**
 * 後台列表：桌機是表格，手機是卡片
 * - 欄位內容用 `#cell-<key>` 自訂，桌機與手機共用
 * - 每一列都連到 `to(item)`
 */
const props = defineProps<{
  columns: { key: keyof T & string; label: string }[];
  items: T[];
  to: (item: T) => string;
  loading?: boolean;
  total?: number;
  pageSize?: number;
}>();
const page = defineModel<number>("page", { default: 1 });

const meta = computed(() =>
  props.columns.filter((c) => !["name", "icon", "status"].includes(c.key)),
);
const tableColumns = computed(() =>
  props.columns.map((c) => ({ accessorKey: c.key, header: c.label })),
);
</script>

<template>
  <div v-if="loading" role="status" class="flex flex-col items-center gap-3 py-14 text-muted">
    <UIcon name="i-lucide-loader-circle" class="size-6 animate-spin text-primary" />載入中…
  </div>
  <div
    v-else-if="!items.length"
    role="status"
    class="flex flex-col items-center gap-3 py-14 text-muted"
  >
    <UIcon name="i-lucide-search-x" class="size-7" />{{
      page > 1 ? "本頁沒有資料" : "沒有符合條件的資料"
    }}<UButton v-if="page > 1" label="回到第一頁" @click="page = 1" />
  </div>
  <div v-else class="flex flex-col gap-4 min-w-0">
    <div class="flex items-center justify-between text-sm text-muted">
      <span v-if="total !== undefined">共 {{ total }} 筆</span>
      <span v-if="pageSize && total && total > pageSize"
        >第 {{ (page - 1) * pageSize + 1 }}–{{ Math.min(page * pageSize, total) }} 筆</span
      >
    </div>
    <!-- 桌機 -->
    <UTable
      class="hidden lg:block rounded-xl border border-default bg-default"
      :data="items"
      :columns="tableColumns"
      :loading="loading"
      empty="沒有資料"
      :ui="{
        tbody: 'text-default',
        th: 'bg-elevated/60',
        td: 'py-4 text-default',
        tr: 'cursor-pointer',
      }"
      @select="(_e: Event, row: { original: T }) => navigateTo(to(row.original))"
    >
      <template v-for="c in columns" :key="c.key" #[`${c.key}-cell`]="{ row }">
        <slot :name="`cell-${c.key}`" :item="row.original as T">
          {{ row.original[c.key] ?? "—" }}
        </slot>
      </template>
    </UTable>

    <!-- 手機 -->
    <div class="grid sm:grid-cols-2 gap-4 lg:hidden">
      <NuxtLink
        v-for="(item, i) in items"
        :key="i"
        :to="to(item)"
        class="rounded-xl border border-default bg-default p-5 grid grid-cols-2 gap-x-3 gap-y-4 active:bg-elevated min-w-0"
      >
        <div
          v-if="'name' in item"
          class="col-span-2 flex items-center gap-3 min-w-0 border-b border-default pb-3"
        >
          <div class="shrink-0"><slot name="cell-icon" :item="item" /></div>
          <div class="flex-1 min-w-0 break-words font-semibold text-highlighted">
            <slot name="cell-name" :item="item">{{ item.name || "未命名" }}</slot>
          </div>
          <slot name="cell-status" :item="item" />
        </div>
        <div
          v-for="c in meta"
          :key="c.key"
          class="flex flex-col gap-1 min-w-0 text-sm"
          :class="{ 'col-span-2': c.key === 'category' || c.key === 'counts' }"
        >
          <span class="text-muted text-xs">{{ c.label }}</span>
          <span class="min-w-0 break-words">
            <slot :name="`cell-${c.key}`" :item="item">{{ item[c.key] ?? "—" }}</slot>
          </span>
        </div>
      </NuxtLink>
    </div>

    <UPagination
      v-if="total !== undefined && pageSize && total > pageSize"
      v-model:page="page"
      class="self-center"
      :sibling-count="0"
      :show-edges="false"
      size="sm"
      :total="total"
      :items-per-page="pageSize"
    />
  </div>
</template>
