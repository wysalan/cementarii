/** 只在目前顯示的列之間移動，篩選隱藏的語音保留原位。 */
export function moveVisible<T>(list: T[], indices: number[], from: number, to: number) {
  const start = indices.indexOf(from),
    end = indices.indexOf(to);
  if (start < 0 || end < 0 || start === end) return;
  const rows = indices.map((i) => list[i]!);
  rows.splice(end, 0, rows.splice(start, 1)[0]!);
  indices.forEach((index, i) => (list[index] = rows[i]!));
}

export function loreRowKey() {
  const keys = new WeakMap<object, number>();
  let next = 0;
  return (row: object) => {
    if (!keys.has(row)) keys.set(row, next++);
    return keys.get(row)!;
  };
}
