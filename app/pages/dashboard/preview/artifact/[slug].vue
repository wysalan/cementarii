<script setup lang="ts">
definePageMeta({
  layout: "detail",
});

const slug = String(useRoute().params.slug);
</script>

<template>
  <AdminPreviewBanner :to="`/dashboard/artifacts/${slug}`" />
  <ArtifactPage :endpoint="`/api/dashboard/preview/artifact/${slug}`" />
</template>
