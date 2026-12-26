<script setup lang="ts">
definePageMeta({
  layout: "detail",
});

const { slug } = useRoute().params;
</script>

<template>
  <CharacterPage :endpoint="`/api/character/${slug}`" />
</template>
