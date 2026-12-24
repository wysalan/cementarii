<script setup lang="ts">
import curves from "@/data/curve.json";
const props = defineProps<{ kind: "character" | "attack" | "substat" }>();
const model = defineModel<string>();
const items = computed(() => {
  const keys =
    props.kind === "character"
      ? Object.keys(curves.characters[1])
      : Object.keys(curves.weapons[1]).filter((k) =>
          k.startsWith(props.kind === "attack" ? "GROW_CURVE_ATTACK_" : "GROW_CURVE_CRITICAL_"),
        );
  if (model.value && !keys.includes(model.value)) keys.unshift(model.value);
  return keys.map((value) => ({
    value,
    label: value
      .replace("GROW_CURVE_HP_", "生命／防禦 · ")
      .replace("GROW_CURVE_ATTACK_", "攻擊 · ")
      .replace("GROW_CURVE_CRITICAL_", "副詞條 · "),
  }));
});
</script>
<template>
  <USelect v-model="model" :items="items" class="w-full" placeholder="選擇曲線" :title="model" />
</template>
