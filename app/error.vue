<script setup lang="ts">
import type { NuxtError } from "#app";
import { siteConfig } from "@/site.config";

const props = defineProps<{ error: NuxtError }>();

const message = computed(() =>
  props.error.status === 404
    ? { title: "找不到這個頁面", description: "網址可能有誤，或是頁面已經移除。" }
    : { title: "發生錯誤", description: "請稍後再試一次。" },
);

useSeoMeta({ title: () => `${message.value.title} | ${siteConfig.title}` });
</script>

<template>
  <UApp>
    <!-- 固定用前台版面，未登入開啟後台網址時才會和一般的 404 相同 -->
    <NuxtLayout name="default">
      <main>
        <UIErrorMessage :status="error.status ?? 500" v-bind="message" />
      </main>
    </NuxtLayout>
  </UApp>
</template>
