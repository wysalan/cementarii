import type { MaterialDraft } from "#shared/admin/schemas";

type MaterialInfo = { name: string; icon: string } | null;
type FetchResult = { ok: true; draft: Partial<MaterialDraft> } | { ok: false; error: string };

/**
 * 素材消耗用到、資料庫還沒有的素材：從 Yatta 擷取成草稿，儲存角色時一併新增。
 * 草稿放在 useState，素材消耗分頁與編輯頁共用
 */
export function useNewMaterials() {
  const { infoOf, recheck } = useMaterialInfo();
  const infoCache = useState<Record<number, MaterialInfo>>("admin-material-info", () => ({}));
  const drafts = useState<Record<number, MaterialDraft>>("admin-new-materials", () => ({}));
  const errors = useState<Record<number, string>>("admin-new-material-errors", () => ({}));
  const loading = useState<number[]>("admin-new-material-loading", () => []);
  const adminFetch = useAdminApi();

  /** 用到、資料庫沒有的素材 ID（依 ID 排序） */
  const missingOf = (ids: number[]) =>
    [...new Set(ids)].filter((id) => infoOf(id) === null).sort((a, b) => a - b);

  /** 要一併新增的素材；儲存時的錯誤路徑 related.<順序> 依這個順序 */
  const pendingOf = (ids: number[]) =>
    missingOf(ids).flatMap((id) => (drafts.value[id] ? [drafts.value[id]!] : []));

  async function load(id: number) {
    if (loading.value.includes(id)) return;
    loading.value.push(id);
    delete errors.value[id];
    try {
      const res = await adminFetch<Record<string, FetchResult>>("sources/fetch", {
        method: "POST",
        body: { entity: "materials", refs: { yatta: id } },
      });
      const r = res.yatta!;
      if (r.ok)
        // Yatta 的類型對應不到時沒有 category，要手動選
        drafts.value[id] = { sourceRefs: {}, ...r.draft } as MaterialDraft;
      else errors.value[id] = r.error;
    } catch (e) {
      errors.value[id] = apiError(e).message;
    } finally {
      loading.value = loading.value.filter((x) => x !== id);
    }
  }

  /** 儲存成功後，這些素材已經在資料庫裡 */
  function saved(materials: MaterialDraft[]) {
    for (const m of materials) {
      infoCache.value[m.id] = { name: m.i18n["zh-TW"].name, icon: m.icon };
      delete drafts.value[m.id];
    }
  }

  return { missingOf, pendingOf, drafts, errors, loading, load, saved, recheck };
}
