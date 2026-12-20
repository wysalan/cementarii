import { ASSET_TARGET, type ImageAsset } from "#shared/sources/assets";
import { LUNARIS_URL } from "#shared/sources/images";
import { storageConfig } from "@/site.config";

let queue = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** 轉成 webp（瀏覽器不支援輸出 webp 時回傳 undefined） */
async function toWebp(file: File): Promise<Blob | undefined> {
  if (file.type === "image/webp") return file;
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.9));
  return blob?.type === "image/webp" ? blob : undefined;
}

/**
 * 後台的圖片：確認 R2 是否已有（批次查詢）、從 lunaris 寫入、上傳。
 * R2 還沒有的顯示 lunaris 的圖；剛寫入的直接從 R2 讀，避開對外網址的快取
 */
export function useAssets() {
  const adminFetch = useAdminApi();
  const toast = useToast();
  /** true：R2 已有；false：還沒有 */
  const present = useState<Record<string, boolean>>("admin-asset-present", () => ({}));
  const written = useState<Record<string, number>>("admin-asset-written", () => ({}));
  const busy = useState<Record<string, boolean>>("admin-asset-busy", () => ({}));

  async function flush() {
    const targets = [...queue];
    queue = new Set();
    for (let i = 0; i < targets.length; i += 300) {
      const chunk = targets.slice(i, i + 300);
      const res = await adminFetch<{ missing: string[] }>("assets/status", {
        method: "POST",
        body: { targets: chunk },
      }).catch(() => undefined);
      if (!res) continue;
      for (const t of chunk) present.value[t] = !res.missing.includes(t);
    }
  }

  /** 確認還沒查過的圖片（同一輪的呼叫合併成一次請求） */
  function check(assets: ImageAsset[]) {
    for (const a of assets)
      if (ASSET_TARGET.test(a.target) && present.value[a.target] === undefined) queue.add(a.target);
    if (!queue.size) return;
    clearTimeout(timer);
    timer = setTimeout(flush, 100);
  }

  function urlOf(a: ImageAsset) {
    if (written.value[a.target])
      return `/api/dashboard/assets/${a.target}?v=${written.value[a.target]}`;
    if (present.value[a.target] === false) return `${LUNARIS_URL}/${a.source}.webp`;
    return `${storageConfig.baseUrl}/${a.target}.webp`;
  }

  async function write(target: string, body: Record<string, unknown> | FormData) {
    busy.value[target] = true;
    try {
      await adminFetch("assets", { method: "POST", body });
      present.value[target] = true;
      written.value[target] = Date.now();
      return true;
    } catch (e) {
      const err = apiError(e);
      if (err.status !== undefined && err.status !== 403)
        toast.add({ color: "error", title: `${target} 寫入失敗`, description: err.message });
      return false;
    } finally {
      busy.value[target] = false;
    }
  }

  /** 從 lunaris 寫入 R2 */
  const fromSource = (a: ImageAsset) => write(a.target, { target: a.target, source: a.source });

  /** 上傳檔案（不是 webp 的先在瀏覽器轉檔） */
  async function upload(target: string, file: File) {
    const webp = await toWebp(file).catch(() => undefined);
    if (!webp) {
      toast.add({
        color: "error",
        title: "無法轉成 webp",
        description: "這個瀏覽器不支援轉檔，請先轉成 webp 再上傳。",
      });
      return false;
    }
    const form = new FormData();
    form.append("target", target);
    form.append("file", webp, "image.webp");
    return write(target, form);
  }

  return { present, busy, check, urlOf, fromSource, upload };
}
