<script setup lang="ts">
import type { DiffEntry } from "#shared/admin/diff";

defineProps<{ entries: DiffEntry[]; beforeLabel?: string; afterLabel?: string }>();

const show = (v: unknown) => (v === undefined ? "（無）" : JSON.stringify(v, null, 2));
</script>

<template>
  <p v-if="!entries.length" class="text-muted text-sm">沒有差異</p>
  <div v-else class="flex flex-col gap-3">
    <div v-for="e in entries" :key="e.path" class="flex flex-col gap-1 text-sm">
      <code class="font-semibold text-highlighted">{{ e.path }}</code>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div class="rounded bg-error/10 p-2 min-w-0">
          <div class="text-xs text-muted mb-1">{{ beforeLabel ?? "修改前" }}</div>
          <pre class="whitespace-pre-wrap break-words">{{ show(e.before) }}</pre>
        </div>
        <div class="rounded bg-success/10 p-2 min-w-0">
          <div class="text-xs text-muted mb-1">{{ afterLabel ?? "修改後" }}</div>
          <pre class="whitespace-pre-wrap break-words">{{ show(e.after) }}</pre>
        </div>
      </div>
    </div>
  </div>
</template>
