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

/** 瀏覽器以 opaqueredirect 表示跨網域轉址，也可能收到 HTTP 200 登入頁。 */
export function isAdminLoginResponse(res: Response & { _data?: unknown }) {
  return (
    res.type === "opaqueredirect" ||
    res.redirected ||
    (res.status >= 300 && res.status < 400 && res.status !== 304) ||
    /^(text\/html|application\/xhtml\+xml)\b/i.test(res.headers.get("content-type") ?? "") ||
    (typeof res._data === "string" && /^\s*<(?:!doctype\s+html|html)\b/i.test(res._data))
  );
}

/** 欄位驗證錯誤（400 回傳的 data） */
export type FieldIssue = { path: string; message: string };

/**
 * 後台用的 $fetch：
 * - Access 登入過期時另開分頁重新登入，保留原表單
 * - 409 提示資料已在別處修改
 */
export function useAdminApi() {
  const toast = useToast();

  function sessionExpired() {
    toast.add({
      id: "admin-session",
      color: "error",
      title: "登入可能已過期",
      description: "請在新分頁重新登入，再回到這裡重試。未儲存的修改會保留在這個分頁。",
      duration: 0,
      actions: [
        {
          label: "重新登入",
          onClick: () => {
            window.open("/dashboard", "_blank", "noopener");
          },
        },
      ],
    });
  }

  return async function adminFetch<T>(path: string, options: Options = {}): Promise<T> {
    try {
      const fetcher = $fetch.raw as (
        url: string,
        opts: Options & { redirect: "manual" },
      ) => Promise<Response & { _data?: T }>;
      const res = await fetcher(`/api/dashboard/${path}`, { ...options, redirect: "manual" });
      if (isAdminLoginResponse(res)) {
        sessionExpired();
        throw new Error("登入已過期，請重新登入");
      }
      return res._data as T;
    } catch (e) {
      if (isFetchError(e)) {
        const status = e.response?.status;
        if (status === undefined || status === 401 || status === 403) sessionExpired();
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
