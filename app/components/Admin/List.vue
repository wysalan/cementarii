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

const tableColumns = computed(() =>
  props.columns.map((c) => ({ accessorKey: c.key, header: c.label })),
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- 桌機 -->
    <UTable
      class="hidden md:block"
      :data="items"
      :columns="tableColumns"
      :loading="loading"
      empty="沒有資料"
      :ui="{ tr: 'cursor-pointer' }"
      @select="(_e: Event, row: { original: T }) => navigateTo(to(row.original))"
    >
      <template v-for="c in columns" :key="c.key" #[`${c.key}-cell`]="{ row }">
        <slot :name="`cell-${c.key}`" :item="row.original as T">
          {{ row.original[c.key] ?? "—" }}
        </slot>
      </template>
    </UTable>

    <!-- 手機 -->
    <div class="flex flex-col gap-2 md:hidden">
      <p v-if="!loading && !items.length" class="text-center text-muted py-6">沒有資料</p>
      <NuxtLink
        v-for="(item, i) in items"
        :key="i"
        :to="to(item)"
        class="rounded-lg border border-default bg-elevated/50 p-3 flex flex-col gap-1 active:bg-elevated"
      >
        <div v-for="c in columns" :key="c.key" class="flex gap-3 text-sm">
          <span class="text-muted shrink-0 w-20">{{ c.label }}</span>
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
      :total="total"
      :items-per-page="pageSize"
    />
  </div>
</template>
