/** 只在目前顯示的列之間移動，篩選隱藏的語音保留原位。 */
export function moveVisible<T>(list: T[], indices: number[], from: number, to: number) {
  const start = indices.indexOf(from),
    end = indices.indexOf(to);
  if (start < 0 || end < 0 || start === end) return;
  const rows = indices.map((i) => list[i]!);
  rows.splice(end, 0, rows.splice(start, 1)[0]!);
  indices.forEach((index, i) => (list[index] = rows[i]!));
}

/** 技能依種類及順序配對原版與加強版。移動時只交換同類別已有的順位。 */
export function moveAbilityGroup(
  abilities: { kind: string; sortOrder: number }[],
  kind: string,
  from: number,
  to: number,
) {
  const group = abilities.filter((a) => a.kind === kind);
  const order = [...new Set(group.map((a) => a.sortOrder))].sort((a, b) => a - b);
  const moved = [...order];
  moveVisible(
    moved,
    order.map((_, i) => i),
    order.indexOf(from),
    order.indexOf(to),
  );
  const positions = new Map(moved.map((old, i) => [old, order[i]!]));
  for (const a of group) a.sortOrder = positions.get(a.sortOrder)!;
}

export function loreRowKey() {
  const keys = new WeakMap<object, number>();
  let next = 0;
  return (row: object) => {
    if (!keys.has(row)) keys.set(row, next++);
    return keys.get(row)!;
  };
}
