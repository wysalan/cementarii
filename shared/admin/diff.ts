export type DiffEntry = { path: string; before: unknown; after: unknown };

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * 列出兩份資料不同的欄位：物件逐層比對，陣列與其他值整個比較
 * @example diffValues({ a: 1, b: { c: 2 } }, { a: 1, b: { c: 3 } }) // → [{ path: "b.c", before: 2, after: 3 }]
 */
export function diffValues(before: unknown, after: unknown, path = ""): DiffEntry[] {
  if (isPlainObject(before) && isPlainObject(after)) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
    return keys.flatMap((k) => diffValues(before[k], after[k], path ? `${path}.${k}` : k));
  }
  return JSON.stringify(before) === JSON.stringify(after) ? [] : [{ path, before, after }];
}

/** 整份資料的 hash，用來確認資料沒有在別處被修改（前後端都用 Web Crypto） */
export async function snapshotHash(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** 顯示用的差異：和 diffValues 相同，但長度相同的陣列也逐項展開，只列出真的不同的位置 */
export function diffDetailed(before: unknown, after: unknown, path = ""): DiffEntry[] {
  const join = (k: string | number) => (path ? `${path}.${k}` : String(k));
  if (isPlainObject(before) && isPlainObject(after)) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
    return keys.flatMap((k) => diffDetailed(before[k], after[k], join(k)));
  }
  if (Array.isArray(before) && Array.isArray(after) && before.length === after.length)
    return before.flatMap((b, i) => diffDetailed(b, after[i], join(i)));
  return JSON.stringify(before) === JSON.stringify(after) ? [] : [{ path, before, after }];
}
