<script setup lang="ts">
definePageMeta({
  layout: "detail",
});

const slug = String(useRoute().params.slug);
</script>

<template>
  <AdminPreviewBanner :to="`/dashboard/weapons/${slug}`" />
  <WeaponPage :endpoint="`/api/dashboard/preview/weapon/${slug}`" />
</template>
