<script setup lang="ts">
definePageMeta({
  layout: "detail",
});

const { slug } = useRoute().params;
</script>

<template>
  <WeaponPage :endpoint="`/api/weapon/${slug}`" />
</template>
