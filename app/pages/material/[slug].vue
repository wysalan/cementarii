<script setup lang="ts">
import { siteConfig, storageConfig } from "@/site.config";
import { useUserStore } from "@/stores/User";
definePageMeta({
  layout: "detail",
});

const { locale, t } = useI18n();
const { slug } = useRoute().params;
const event = useRequestEvent();
const { data, status, error } = await useFetch(`/api/material/${slug}`, {
  query: { locale },
});

if (event && error.value?.status === 404) {
  setResponseStatus(event, 404);
}

const store = useUserStore();
const groups = computed(() =>
  [
    {
      title: "使用此素材的角色",
      path: "character",
      folder: "avatar-icon",
      items: data.value?.usedBy?.characters,
    },
    {
      title: "使用此素材的武器",
      path: "weapon",
      folder: "weapon-icon",
      items: data.value?.usedBy?.weapons,
    },
  ].filter((group) => group.items?.length),
);

useSeoMeta({
  title: () => `${data.value?.name || "找不到素材"} | ${siteConfig.title}`,
});
</script>

<template>
  <main class="container mx-auto max-lg:mb-5 mt-3" v-if="status === 'success' && data">
    <div class="flex flex-col h-fit mx-4 sm:mx-5 max-w-3xl lg:mx-auto">
      <div class="flex px-5 py-2 rounded-t-lg" :class="rarityBar(data.rarity)">
        <p class="text-xl font-semibold text-white">
          {{ data.name }}
        </p>
      </div>
      <div
        class="flex justify-center items-center h-60 md:h-50 relative shadow-md bg-linear-to-br"
        :class="rarityGradient(data.rarity)"
      >
        <NuxtImg
          :src="`${storageConfig.baseUrl}/item-icon/${data.icon}.webp`"
          class="w-45 h-45 max-md:py-5 object-contain"
        />
        <div class="absolute top-3 left-5 flex">
          <p class="select-none text-white font-semibold opacity-90 text-lg">
            {{ data.typeText }}
          </p>
        </div>
        <div class="absolute bottom-3 left-5 flex flex-row gap-1">
          <p class="select-none text-yellow-400 font-semibold text-lg" v-for="n in data.rarity">
            ★
          </p>
        </div>
      </div>
      <div
        class="flex flex-col gap-5 bg-parchment-200 p-5 rounded-b-lg h-full text-navy-800 shadow-md"
      >
        <div class="flex flex-col gap-3">
          <p
            v-html="parseStoryContent(data.description, store.name, store.playerGender)"
            class="text-lg opacity-80"
          ></p>
        </div>
        <div class="flex flex-col gap-3" v-if="data.sources?.length">
          <div class="flex flex-row justify-start items-center gap-1">
            <UIcon name="i-lucide-map-pin" />
            <p class="font-semibold">來源</p>
          </div>
          <div class="rounded-md border-2 border-parchment-300 p-3" v-for="source in data.sources">
            <p>{{ source }}</p>
          </div>
        </div>
        <section v-for="group in groups" :key="group.path">
          <h2 class="font-semibold mb-3">{{ group.title }}（{{ group.items?.length }}）</h2>
          <ul class="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <li v-for="item in group.items" :key="item.slug">
              <NuxtLink
                :to="`/${group.path}/${item.slug}`"
                class="flex items-center gap-2 rounded-lg p-2 bg-parchment-100/60 dark:bg-navy-950/60 hover:ring-1 hover:ring-gold-500"
              >
                <NuxtImg
                  :src="`${storageConfig.baseUrl}/${group.folder}/${item.icon}.webp`"
                  alt=""
                  width="40"
                  height="40"
                  loading="lazy"
                  class="shrink-0 size-10"
                />
                <span class="text-sm">{{ item.name }}</span>
              </NuxtLink>
            </li>
          </ul>
        </section>
      </div>
    </div>
  </main>
  <main v-else>
    <UIErrorMessage
      v-if="error?.status === 404"
      :status="404"
      title="找不到素材"
      description="目前無此素材資料"
    />
    <div v-else class="container mx-auto pt-5 pb-10">
      <p>{{ t("common.error.server") }}</p>
      <p>{{ t("common.error.statusCode", { code: error?.status }) }}</p>
      <p>{{ t("common.error.statusText", { message: error?.statusText }) }}</p>
    </div>
  </main>
</template>

<style scoped></style>
