type FetchError = Error & {
  response?: { status: number };
  data?: { message?: string; statusMessage?: string; data?: unknown };
};
const isFetchError = (e: unknown): e is FetchError => e instanceof Error && e.name === "FetchError";

type Options = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  query?: Record<string, unknown>;
  body?: Record<string, unknown> | FormData;
};

/** 欄位驗證錯誤（400 回傳的 data） */
export type FieldIssue = { path: string; message: string };

/**
 * 後台用的 $fetch：
 * - Access 登入過期時，請求會被轉到登入頁，fetch 只會拿到沒有狀態碼的錯誤；提示重新登入，不自動重新整理以免弄丟表單
 * - 409 提示資料已在別處修改
 */
export function useAdminApi() {
  const toast = useToast();

  return async function adminFetch<T>(path: string, options: Options = {}): Promise<T> {
    try {
      // 路徑是動態組出來的，不用 Nitro 的路由型別（逐一比對所有路由，型別檢查會太深）
      const fetcher = $fetch as (url: string, opts: Options) => Promise<unknown>;
      return (await fetcher(`/api/dashboard/${path}`, options)) as T;
    } catch (e) {
      if (isFetchError(e)) {
        const status = e.response?.status;
        if (status === undefined || status === 401 || status === 403)
          toast.add({
            id: "admin-session",
            color: "error",
            title: "登入可能已過期",
            description: "重新登入後再操作一次；未儲存的修改會在重新整理時遺失。",
            duration: 0,
            actions: [{ label: "重新登入", onClick: () => window.location.reload() }],
          });
        else if (status === 409 && !e.data?.data)
          toast.add({ color: "warning", title: e.data?.message ?? "資料已在別處修改" });
      }
      throw e;
    }
  };
}

/** 取出錯誤的訊息與資料 */
export function apiError(e: unknown): { status?: number; message: string; data?: unknown } {
  if (isFetchError(e))
    return {
      status: e.response?.status,
      message: e.data?.message ?? e.data?.statusMessage ?? e.message,
      data: e.data?.data,
    };
  return { message: e instanceof Error ? e.message : String(e) };
}
