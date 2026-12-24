<script setup lang="ts">
import type { InternalApi } from "nitropack/types";
import { NuxtLink } from "#components";

const props = defineProps<{ version: string }>();
const adminFetch = useAdminApi();
type Content = InternalApi["/api/dashboard/version-content"]["get"];
const { data, status, refresh } = useAsyncData(
  () => `admin-version-content-${props.version}`,
  () => adminFetch<Content>("version-content", { query: { version: props.version } }),
);

type IconFolder = "avatar-icon" | "weapon-icon" | "relic-icon" | "item-icon";
type Entry = {
  key: string;
  name: string;
  detail: string;
  to?: string;
  image?: { folder: IconFolder; icon: string | null };
  draft?: boolean;
  rarity: number;
  minRarity?: number;
  banner?: Content["banners"][number];
};
const rarityColors: Record<number, string> = {
  1: "text-muted",
  2: "text-green-700 dark:text-green-400",
  3: "text-blue-700 dark:text-blue-400",
  4: "text-purple-700 dark:text-purple-400",
  5: "text-amber-700 dark:text-amber-400",
};
const poolNames = { character: "角色祈願", weapon: "武器祈願", chronicled: "集錄祈願" };
const sections = computed(() => {
  const content = data.value;
  if (!content) return [];
  const items = (
    rows: Content["artifacts"] | Content["weapons"] | Content["characters"],
    entity: string,
    folder: IconFolder,
  ): Entry[] =>
    rows.map((row) => ({
      key: row.slug,
      name: row.name || row.slug,
      detail: row.name ? row.slug : "",
      to: `/dashboard/${entity}/${encodeURIComponent(row.slug)}`,
      image: { folder, icon: row.icon },
      rarity: "maxRarity" in row ? row.maxRarity : row.rarity,
      minRarity: "minRarity" in row ? row.minRarity : undefined,
      draft: row.status === "draft",
    }));
  const materials: Entry[] = content.materials.map((m) => ({
    key: String(m.id),
    name: m.name || String(m.id),
    detail: String(m.id),
    rarity: m.rarity,
    to: `/dashboard/materials/${m.id}`,
    image: { folder: "item-icon", icon: m.icon },
  }));
  const outfits: Entry[] = content.outfits.map((o) => ({
    key: `${o.id}:${o.variant}`,
    name: o.name || `衣裝 #${o.id}`,
    detail: o.owner ?? o.variant,
    rarity: o.rarity,
    to: o.owner ? `/dashboard/characters/${encodeURIComponent(o.owner)}` : undefined,
    image: { folder: "avatar-icon", icon: o.icon },
  }));
  const banners: Entry[] = content.banners.map((b) => ({
    key: String(b.id),
    name: poolNames[b.pool],
    banner: b,
    rarity: 5,
    detail: `${b.startsAt.slice(0, 16)} ～ ${b.endsAt.slice(0, 16)}`,
  }));
  return [
    { title: "新角色", entries: items(content.characters, "characters", "avatar-icon") },
    { title: "新武器", entries: items(content.weapons, "weapons", "weapon-icon") },
    { title: "新聖遺物", entries: items(content.artifacts, "artifacts", "relic-icon") },
    { title: "新素材", entries: materials },
    { title: "新衣裝", entries: outfits },
    { title: "角色強化", entries: items(content.enhanced, "characters", "avatar-icon") },
    { title: "祈願卡池（亞服時間）", entries: banners },
  ].filter((section) => section.entries.length);
});
</script>

<template>
  <section class="flex flex-col gap-5 border-t border-default pt-5">
    <h2 class="text-lg font-semibold text-highlighted">版本內容</h2>
    <UAlert
      v-if="status === 'error'"
      color="error"
      title="無法載入版本內容"
      :actions="[{ label: '重新載入', onClick: () => refresh() }]"
    />
    <p v-else-if="!data || status === 'pending'" class="text-sm text-muted" role="status">
      載入中…
    </p>
    <p v-else-if="!sections.length" class="text-sm text-muted">尚無資料指定此版本。</p>
    <details
      v-for="section in sections"
      v-else
      :key="section.title"
      :open="section.entries.length <= 12"
      class="group space-y-2"
    >
      <summary class="flex cursor-pointer items-center gap-2 py-1 font-medium">
        <UIcon name="i-lucide-chevron-right" class="size-4 text-muted group-open:rotate-90" />
        {{ section.title }}
        <UBadge color="neutral" variant="subtle">{{ section.entries.length }}</UBadge>
      </summary>
      <ul class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <li
          v-for="(entry, index) in section.entries"
          :key="entry.key"
          class="min-w-0"
          :class="{
            'col-start-1':
              entry.banner && entry.banner.pool !== section.entries[index - 1]?.banner?.pool,
          }"
        >
          <component
            :is="entry.to ? NuxtLink : 'div'"
            :to="entry.to"
            class="flex h-full items-center gap-3 rounded-lg border border-default p-3"
            :class="entry.to && 'hover:border-primary hover:bg-elevated/50'"
          >
            <AdminListIcon
              v-if="entry.image"
              v-bind="entry.image"
              frame-class="size-10 shrink-0 rounded-lg bg-elevated"
            />
            <span class="flex min-w-0 flex-1 flex-col gap-1 break-words">
              <span class="flex flex-wrap items-center gap-2 text-sm font-medium">
                <span class="min-w-0">{{ entry.name }}</span>
                <UBadge
                  v-if="!entry.banner"
                  color="neutral"
                  variant="subtle"
                  size="sm"
                  class="shrink-0 tabular-nums"
                >
                  <span :class="rarityColors[entry.rarity]"
                    >{{
                      entry.minRarity && entry.minRarity !== entry.rarity
                        ? `${entry.minRarity}–`
                        : ""
                    }}{{ entry.rarity }}★</span
                  >
                </UBadge>
              </span>
              <span v-if="entry.detail" class="text-xs text-muted">{{ entry.detail }}</span>
              <span
                v-if="entry.banner"
                class="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm"
              >
                <UBadge color="neutral" variant="subtle" size="sm" class="shrink-0">
                  <span :class="rarityColors[5]">{{
                    entry.banner.pool === "chronicled" ? "可選 5★" : "5★ UP"
                  }}</span>
                </UBadge>
                <template v-for="{ id, item } in entry.banner.fiveStars" :key="id">
                  <NuxtLink
                    v-if="item"
                    :to="`/dashboard/${item.entity}/${encodeURIComponent(item.slug)}`"
                    class="text-primary underline underline-offset-4 hover:text-highlighted"
                    >{{ item.name }}</NuxtLink
                  >
                  <span v-else class="text-muted">#{{ id }}</span>
                </template>
              </span>
            </span>
            <UBadge v-if="entry.draft" color="neutral" variant="subtle" label="草稿" />
            <UIcon
              v-if="entry.to"
              name="i-lucide-chevron-right"
              class="size-4 shrink-0 text-muted"
            />
          </component>
        </li>
      </ul>
    </details>
  </section>
</template>
