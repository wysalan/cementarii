<script setup lang="ts">
definePageMeta({
  layout: "detail",
});

const { slug } = useRoute().params;
</script>

<template>
  <ArtifactPage :endpoint="`/api/artifact/${slug}`" />
</template>
