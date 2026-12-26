import type { InjectionKey, Ref } from "vue";
import type { ImageAsset } from "#shared/sources/assets";
import { LUNARIS_URL } from "#shared/sources/images";
import { storageConfig } from "@/site.config";

/** 轉成 webp（瀏覽器不支援輸出 webp 時回傳 undefined） */
async function toWebp(file: File): Promise<Blob | undefined> {
  if (file.type === "image/webp") return file;
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.9));
  return blob?.type === "image/webp" ? blob : undefined;
}

type Pending = { file?: Blob; preview: string };
const key: InjectionKey<ReturnType<typeof createEditorAssets>> = Symbol("editorAssets");

export function useAssets() {
  const assets = inject(key);
  if (!assets) throw new Error("圖片元件必須在 AdminEditor 內使用");
  return assets;
}

export function provideEditorAssets(list: Ref<ImageAsset[]>) {
  const assets = createEditorAssets(list);
  provide(key, assets);
  return assets;
}

/** 暫存只屬於這次編輯。切換分頁保留，還原、移除圖片或離開編輯頁時釋放。 */
function createEditorAssets(list: Ref<ImageAsset[]>) {
  const adminFetch = useAdminApi();
  const toast = useToast();
  const present = ref<Record<string, boolean>>({});
  const written = useState<Record<string, number>>("admin-asset-written", () => ({}));
  const pending = shallowReactive(new Map<string, Pending>());
  const converting = shallowReactive(new Map<string, File>());
  const checking = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  function discard(target: string) {
    const image = pending.get(target);
    if (image?.file) URL.revokeObjectURL(image.preview);
    pending.delete(target);
    converting.delete(target);
  }
  function clear() {
    converting.clear();
    for (const target of pending.keys()) discard(target);
  }
  onScopeDispose(() => {
    clearTimeout(timer);
    clear();
  });

  async function check() {
    const targets = list.value
      .map((a) => a.target)
      .filter((t) => present.value[t] === undefined && !checking.has(t));
    for (let i = 0; i < targets.length; i += 300) {
      const chunk = targets.slice(i, i + 300);
      chunk.forEach((t) => checking.add(t));
      try {
        const res = await adminFetch<{ missing: string[] }>("assets/status", {
          method: "POST",
          body: { targets: chunk },
        });
        for (const t of chunk)
          if (present.value[t] === undefined) present.value[t] = !res.missing.includes(t);
      } catch {
        toast.add({ color: "warning", title: "無法確認圖片是否已存在" });
      } finally {
        chunk.forEach((t) => checking.delete(t));
      }
    }
  }
  watch(
    list,
    (assets) => {
      const targets = new Set(assets.map((a) => a.target));
      for (const t of [...pending.keys(), ...converting.keys()]) if (!targets.has(t)) discard(t);
      clearTimeout(timer);
      timer = setTimeout(check, 100);
    },
    { immediate: true },
  );

  const sourceUrl = (a: ImageAsset) => `${LUNARIS_URL}/${a.source}.webp`;
  function urlOf(a: ImageAsset) {
    const queued = pending.get(a.target);
    if (queued) return queued.preview;
    if (present.value[a.target] === false) return sourceUrl(a);
    const url = `${storageConfig.baseUrl}/${a.target}.webp`;
    const version = written.value[a.target];
    if (!version) return url;
    // 加上版本參數避開 CDN 的舊圖；本機開發寫入的是模擬的 R2，只能從 API 讀
    return import.meta.dev
      ? `/api/dashboard/assets/${a.target}?v=${version}`
      : `${url}?v=${version}`;
  }
  function fromSource(a: ImageAsset) {
    if (present.value[a.target] === false && !pending.has(a.target))
      pending.set(a.target, { preview: sourceUrl(a) });
  }
  async function upload(target: string, file: File) {
    converting.set(target, file);
    const webp = await toWebp(file).catch(() => undefined);
    if (converting.get(target) !== file) return false;
    converting.delete(target);
    if (!webp || webp.size > 10 * 1024 * 1024) {
      toast.add({
        color: "error",
        title: webp ? "圖片不能超過 10 MB" : "無法轉成 WebP，請先轉檔再上傳",
      });
      return false;
    }
    discard(target);
    pending.set(target, { file: webp, preview: URL.createObjectURL(webp) });
    return true;
  }
  function body(data: Record<string, unknown>) {
    if (!pending.size) return data;
    const form = new FormData();
    form.append("draft", JSON.stringify(data));
    for (const [target, image] of pending) {
      if (image.file) form.append(target, image.file, "image.webp");
      else form.append(target, "lunaris");
    }
    return form;
  }
  function saved() {
    for (const target of pending.keys()) {
      written.value[target] = Date.now();
      present.value[target] = true;
    }
    clear();
  }
  return { present, pending, converting, urlOf, upload, fromSource, discard, clear, body, saved };
}
