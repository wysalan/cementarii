<script setup lang="ts">
import { siteConfig } from "@/site.config";

definePageMeta({ layout: false });
useSeoMeta({ title: `登入 | ${siteConfig.title}`, robots: "noindex" });
</script>

<template>
  <main class="login-page flex-1 flex flex-col items-center justify-center gap-6 px-4 py-10">
    <div class="gi-panel w-full max-w-sm p-8 flex flex-col items-center gap-6 text-center">
      <img src="@/assets/favicon.svg" width="64" height="64" alt="" />
      <div class="flex flex-col gap-1">
        <h1 class="text-2xl font-semibold text-highlighted">Cementarii 後台</h1>
        <p>僅限站長使用</p>
      </div>
      <!-- 登入由 Cloudflare Access 處理，要整頁載入才會經過它 -->
      <UButton
        to="/celestia/entry"
        external
        icon="i-lucide-log-in"
        label="登入"
        color="primary"
        variant="solid"
        size="xl"
        block
      />
    </div>
    <UButton to="/" icon="i-lucide-arrow-left" label="回到首頁" variant="link" />
  </main>
</template>

<style scoped>
:root:not(.dark) .login-page {
  --ui-primary: var(--color-gold-700);
}
</style>
