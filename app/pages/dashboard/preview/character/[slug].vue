<script setup lang="ts">
definePageMeta({
  layout: "detail",
});

const slug = String(useRoute().params.slug);
</script>

<template>
  <AdminPreviewBanner :to="`/dashboard/characters/${slug}`" />
  <CharacterPage :endpoint="`/api/dashboard/preview/character/${slug}`" />
</template>
