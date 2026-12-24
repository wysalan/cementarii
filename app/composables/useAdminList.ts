import { ELEMENTS, WEAPON_TYPES, MATERIAL_CATEGORIES } from "#shared/admin/schemas";

type Entity = "characters" | "weapons" | "artifacts" | "materials" | "versions";
export type AdminFilter = { key: string; label: string; items: { label: string; value: string }[] };

export function useAdminList<T>(entity: Entity) {
  const route = useRoute();
  const router = useRouter();
  const adminFetch = useAdminApi();
  const { t, tm } = useI18n();
  const versions = ref<string[]>([]);
  const versionError = ref(false);
  const publishable = entity !== "versions" && entity !== "materials";
  if (entity !== "versions")
    onMounted(async () => {
      try {
        const res = await adminFetch<{ items: { version: string }[] }>("versions", {
          query: { pageSize: 200 },
        });
        versions.value = res.items.map((v) => v.version);
      } catch {
        versionError.value = true;
      }
    });
  const options = computed(() => {
    const fields: AdminFilter[] = [];
    function add(key: string, label: string, values: Record<string, string>) {
      fields.push({
        key,
        label,
        items: [
          { label: "全部", value: "all" },
          ...Object.entries(values).map(([value, label]) => ({ value, label })),
        ],
      });
    }
    const weapons = Object.fromEntries(WEAPON_TYPES.map((w) => [w, t("weaponType." + w)]));
    if (publishable) add("status", "發布狀態", { draft: "草稿", published: "已發布" });
    if (entity === "characters") {
      add("category", "元素", {
        ...Object.fromEntries(ELEMENTS.map((e) => [e, t("element." + e)])),
        none: "無元素",
      });
      add("weaponType", "武器類型", weapons);
    }
    if (entity === "weapons") {
      add("category", "武器類型", weapons);
      add("substat", "副詞條", {
        none: "無副詞條",
        ...Object.fromEntries(Object.keys(tm("fightProp")).map((p) => [p, t("fightProp." + p)])),
      });
    }
    if (entity === "materials") {
      add("category", "素材分類", MATERIAL_CATEGORIES);
      add("sources", "取得方式", { known: "已填寫", missing: "尚無資料", empty: "無一般取得方式" });
    }
    if (entity === "versions") add("dated", "更新日期", { yes: "已有日期", no: "尚未排定" });
    else
      add(
        "rarity",
        entity === "artifacts" ? "包含稀有度" : "稀有度",
        Object.fromEntries(
          (entity === "characters" ? [4, 5] : [1, 2, 3, 4, 5]).map((n) => [n, n + " 星"]),
        ),
      );
    if (entity !== "versions")
      add("releasedIn", "實裝版本", Object.fromEntries(versions.value.map((v) => [v, v])));
    if (entity === "characters") {
      add("bodyType", "體型", {
        boy: "少年",
        girl: "少女",
        lady: "成女",
        male: "成男",
        loli: "蘿莉",
      });
      add("enhanced", "強化狀態", { yes: "已強化", no: "未強化" });
    }
    return fields;
  });
  const keys = [
    "q",
    ...options.value.map((o) => o.key),
    ...(entity === "versions" ? ["from", "to"] : []),
  ];
  const filters = reactive<Record<string, string>>({});
  function init(reset = false) {
    for (const k of keys) {
      const value = route.query[k];
      filters[k] =
        !reset && typeof value === "string" && value
          ? value
          : ["q", "from", "to"].includes(k)
            ? ""
            : "all";
    }
  }
  init();
  const page = ref(
    entity !== "versions" &&
      Number.isSafeInteger(Number(route.query.page)) &&
      Number(route.query.page) > 0
      ? Number(route.query.page)
      : 1,
  );
  const pageSize = entity === "versions" ? undefined : 50;
  const query = computed(() =>
    Object.fromEntries(
      keys
        .filter((k) => filters[k] && (filters[k] !== "all" || k === "q"))
        .map((k) => [k, filters[k]]),
    ),
  );
  const request = shallowRef(query.value);
  const typing = ref(false);
  watch(filters, (_, __, cleanup) => {
    const next = query.value;
    function apply() {
      page.value = 1;
      request.value = next;
      typing.value = false;
    }
    if (next.q !== request.value.q) {
      typing.value = true;
      const timer = setTimeout(apply, 280);
      cleanup(() => clearTimeout(timer));
    } else apply();
  });
  watch([request, page], () =>
    router.replace({
      query: { ...request.value, page: page.value > 1 ? String(page.value) : undefined },
    }),
  );
  const { data, status, refresh } = useAsyncData(
    "admin-list-" + entity,
    () =>
      adminFetch<{ items: T[]; total: number }>(entity, {
        query: {
          ...request.value,
          page: page.value,
          pageSize,
          withCounts: entity === "versions" ? "1" : undefined,
        },
      }),
    { watch: [request, page] },
  );
  const loading = computed(
    () => typing.value || status.value === "pending" || status.value === "idle",
  );
  return {
    data,
    status,
    loading,
    refresh,
    filters,
    options,
    page,
    pageSize,
    reset: () => init(true),
    versionError,
  };
}
