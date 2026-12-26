<script setup lang="ts">
/** 用同一組可見索引處理拖曳與按鈕排序，放開把手時才變動表單。 */
const emit = defineEmits<{ move: [from: number, to: number]; remove: [] }>();
const props = defineProps<{ index: number; indices: number[] }>();
const position = computed(() => props.indices.indexOf(props.index));
function move(offset: number) {
  const to = props.indices[position.value + offset];
  if (to !== undefined) emit("move", props.index, to);
}

let row: HTMLElement | undefined;
let target: HTMLElement | undefined;
let frame = 0;
let pointer: number | undefined;
let x = 0,
  y = 0;
function rowAt(x: number, y: number) {
  const next = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-lore-index]");
  return next && next.parentElement === row?.parentElement ? next : undefined;
}
function track() {
  if (!row) return;
  const next = rowAt(x, y);
  if (next !== target) {
    target?.classList.remove("ring-2", "ring-primary");
    target = next;
    if (target !== row) target?.classList.add("ring-2", "ring-primary");
  }
  const panel = row.closest<HTMLElement>("[data-lore-list]");
  let scroll = panel?.parentElement;
  while (scroll && !/(auto|scroll)/.test(getComputedStyle(scroll).overflowY))
    scroll = scroll.parentElement;
  const bounds = scroll?.getBoundingClientRect();
  const speed =
    y < (bounds?.top ?? 0) + 48
      ? -8
      : y > Math.min(bounds?.bottom ?? innerHeight, innerHeight) - 80
        ? 8
        : 0;
  if (speed) (scroll ?? window).scrollBy(0, speed);
  frame = requestAnimationFrame(track);
}
function update(e: PointerEvent) {
  if (pointer !== e.pointerId) return;
  x = e.clientX;
  y = e.clientY;
}
function start(e: PointerEvent) {
  if (e.button !== 0 || !e.isPrimary) return;
  const handle = e.currentTarget as HTMLElement;
  row = handle.closest<HTMLElement>("[data-lore-index]")!;
  handle.setPointerCapture(e.pointerId);
  pointer = e.pointerId;
  update(e);
  row.classList.add("opacity-50");
  track();
}
function cancel() {
  cancelAnimationFrame(frame);
  row?.classList.remove("opacity-50");
  target?.classList.remove("ring-2", "ring-primary");
  target = row = pointer = undefined;
}
function drop(e: PointerEvent) {
  if (e.pointerId !== pointer) return;
  const to = Number(rowAt(e.clientX, e.clientY)?.dataset.loreIndex);
  cancel();
  if (props.indices.includes(to) && to !== props.index) emit("move", props.index, to);
}
onBeforeUnmount(cancel);
</script>

<template>
  <div class="flex items-center shrink-0">
    <button
      type="button"
      class="flex size-8 touch-none select-none cursor-grab items-center justify-center text-muted active:cursor-grabbing"
      aria-label="拖曳排序"
      title="拖曳排序"
      @click.prevent.stop
      @pointerdown.prevent="start"
      @pointermove="update"
      @pointerup="drop"
      @pointercancel="cancel"
      @lostpointercapture="cancel"
      @keydown.up.prevent="move(-1)"
      @keydown.down.prevent="move(1)"
    >
      <UIcon name="i-lucide-grip-vertical" class="size-5" />
    </button>
    <UButton
      icon="i-lucide-arrow-up"
      size="xs"
      variant="ghost"
      color="neutral"
      aria-label="上移"
      :disabled="position <= 0"
      @click.prevent="move(-1)"
    />
    <UButton
      icon="i-lucide-arrow-down"
      size="xs"
      variant="ghost"
      color="neutral"
      aria-label="下移"
      :disabled="position === indices.length - 1"
      @click.prevent="move(1)"
    />
    <UButton
      icon="i-lucide-trash-2"
      size="xs"
      variant="ghost"
      color="error"
      aria-label="刪除"
      @click.prevent="emit('remove')"
    />
  </div>
</template>
