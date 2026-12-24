import type { InjectionKey, Ref } from "vue";
import { matchItems, setPath, type FieldSuggestion, type SourceId } from "#shared/sources/suggest";
import { abilityKey } from "#shared/admin/order";
import type { CharacterDraft } from "#shared/admin/schemas";
import type { CharacterFetchPlan, CharacterFetchChoice } from "#shared/sources/characterFetch";

const key: InjectionKey<ReturnType<typeof createReview>> = Symbol("sourceReview");

export function provideSourceReview(state: Ref<object | undefined>) {
  const review = createReview(state);
  provide(key, review);
  return review;
}
export function useSourceReview() {
  const review = inject(key);
  if (!review) throw new Error("來源比對需要 AdminEditor");
  return review;
}

type ReviewTarget = { fields: FieldSuggestion[]; item?: object; label: string };

/** 保留套用前的值和所有候選。單欄重選時不重播整份擷取結果。 */
function createReview(state: Ref<object | undefined>) {
  const fields = shallowRef<FieldSuggestion[]>([]);
  const selected = shallowRef<ReviewTarget>();
  const items = shallowRef(new WeakMap<object, FieldSuggestion>());

  function clear() {
    fields.value = [];
    items.value = new WeakMap();
    selected.value = undefined;
  }
  function record(suggestions: FieldSuggestion[]) {
    clear();
    fields.value = suggestions;
  }

  // 以項目本身辨識標籤，手動移動故事或語音後仍能找到原本的差異。
  function recordCharacter(
    next: CharacterDraft,
    plan: CharacterFetchPlan,
    choice: CharacterFetchChoice,
  ) {
    record(plan.fields);
    const map = new WeakMap<object, FieldSuggestion>();
    function mark(item: object | undefined, before: unknown) {
      if (item)
        map.set(item, {
          path: "內容",
          current: structuredClone(before),
          values: { yatta: structuredClone(item) },
          pick: "yatta",
          status: before === undefined ? "fill" : "differ",
        });
    }
    for (const a of plan.abilities)
      if (choice.abilities.has(a.key))
        mark(
          next.abilities.find((x) => abilityKey(x) === a.key),
          a.current,
        );
    for (const o of plan.outfits)
      if (choice.outfits.has(o.key))
        mark(
          next.outfits.find((x) => String(x.outfitId) === o.key),
          o.current,
        );
    for (const key of ["stories", "voicelines"] as const) {
      const diff = plan[key];
      const list = next.lore["zh-TW"][key];
      const matches = matchItems<{ title: string; text: string }>(
        list,
        diff.generated,
        (x) => x.title,
        (x) => x.text,
      );
      for (const entry of diff.items) {
        if (!choice[key].has(entry.id)) continue;
        const i = Number(entry.id) - 1,
          j = matches[i],
          old = diff.match[i];
        if (j !== undefined) mark(list[j], old === undefined ? undefined : diff.current[old]);
      }
    }
    items.value = map;
  }

  function find(path: string, item?: object) {
    if (item) {
      const f = items.value.get(toRaw(item));
      return f ? [f] : [];
    }
    return fields.value.filter(
      (f) =>
        f.path === path ||
        f.path.startsWith(path + ".") ||
        (path === "birthMonth" && f.path === "birthDay"),
    );
  }

  function choose(f: FieldSuggestion, source?: SourceId) {
    if (!state.value) return;
    const value = structuredClone(source ? f.values[source] : f.current);
    const item = selected.value?.item;
    if (item) {
      if (!value || typeof value !== "object") return;
      for (const k of Object.keys(item)) if (!(k in value)) Reflect.deleteProperty(item, k);
      // 重選擷取內容時保留使用者調整過的技能順位。
      if ("sortOrder" in item && "sortOrder" in value) value.sortOrder = item.sortOrder;
      Object.assign(item, value);
      if ("outfitId" in item && "isDefault" in item && item.isDefault) {
        for (const outfit of (state.value as CharacterDraft).outfits)
          if (toRaw(outfit) !== toRaw(item)) outfit.isDefault = false;
      }
    } else setPath(state.value, f.path, value);
    selected.value = undefined;
  }
  return { selected, clear, record, recordCharacter, find, choose };
}
