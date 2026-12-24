/**
 * 新增時從來源擷取的起點。改選另一個項目時回到第一次擷取前的表單，前一個項目的資料才不會混進來；
 * 重新擷取同一個項目則保留目前的修改
 */
export function createFetchBase<T>() {
  let before: T | undefined;
  let last: string | undefined;
  const clone = (v: T): T => JSON.parse(JSON.stringify(v));
  return {
    /** defaults 是新增表單的初始值；編輯既有資料時沒有 */
    baseOf(ref: string, state: T, defaults?: T): T {
      if (defaults === undefined) return clone(state);
      // 按過「全部還原」就等於還沒擷取
      if (JSON.stringify(state) === JSON.stringify(defaults)) last = undefined;
      if (last === undefined) before = clone(state);
      else if (ref !== last) return clone(before!);
      return clone(state);
    },
    /** 已填入表單 */
    applied(ref: string) {
      last = ref;
    },
  };
}
