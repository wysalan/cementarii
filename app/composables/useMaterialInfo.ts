type MaterialInfo = { name: string; icon: string } | null;

/** 素材 ID → 名稱與圖示（後台顯示用，查過的會記住；資料庫沒有為 null，還沒有結果為 undefined） */
export function useMaterialInfo() {
  const cache = useState<Record<number, MaterialInfo>>("admin-material-info", () => ({}));
  const pending = new Set<number>();
  const adminFetch = useAdminApi();

  function load(id: number) {
    if (pending.has(id)) return;
    pending.add(id);
    adminFetch<{ data: { icon: string; i18n: { "zh-TW": { name: string } } } }>(`materials/${id}`)
      .then((r) => (cache.value[id] = { name: r.data.i18n["zh-TW"].name, icon: r.data.icon }))
      .catch((e) => {
        // 登入過期或連線失敗不代表資料庫沒有，留待之後重查
        if (apiError(e).status === 404) cache.value[id] = null;
      })
      .finally(() => pending.delete(id));
  }

  function infoOf(id: number): MaterialInfo | undefined {
    if (!Number.isSafeInteger(id) || id <= 0) return null;
    if (id in cache.value) return cache.value[id];
    load(id);
    return undefined;
  }

  /** 重查沒有結果和資料庫沒有的素材，可能已經在其他分頁重新登入或新增 */
  function recheck() {
    for (const [id, info] of Object.entries(cache.value)) if (info === null) load(Number(id));
    cache.value = { ...cache.value }; // 讓畫面重新呼叫 infoOf，補查沒有結果的
  }

  return { infoOf, recheck };
}
