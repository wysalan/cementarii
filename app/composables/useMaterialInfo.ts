type MaterialInfo = { name: string; icon: string } | null;

/** 素材 ID → 名稱與圖示（後台顯示用，查過的會記住；查不到為 null） */
export function useMaterialInfo() {
  const cache = useState<Record<number, MaterialInfo>>("admin-material-info", () => ({}));
  const pending = new Set<number>();
  const adminFetch = useAdminApi();

  return function infoOf(id: number): MaterialInfo | undefined {
    if (!Number.isSafeInteger(id) || id <= 0) return null;
    if (id in cache.value) return cache.value[id];
    if (!pending.has(id)) {
      pending.add(id);
      adminFetch<{ data: { icon: string; i18n: { "zh-TW": { name: string } } } }>(`materials/${id}`)
        .then((r) => (cache.value[id] = { name: r.data.i18n["zh-TW"].name, icon: r.data.icon }))
        .catch(() => (cache.value[id] = null))
        .finally(() => pending.delete(id));
    }
    return undefined;
  };
}
