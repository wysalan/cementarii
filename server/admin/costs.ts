import { inArray, sql } from "drizzle-orm";
import * as t from "../db/schema";
import type { Tx } from "./entity";

/** 素材消耗用到的素材都要在資料庫裡；缺少的標在對應的欄位 */
export async function assertMaterialsExist(tx: Tx, costs: { materialId: number }[]) {
  const ids = [...new Set(costs.map((c) => c.materialId))];
  if (!ids.length) return;
  const found = await tx
    .select({ id: t.materials.id })
    .from(t.materials)
    .where(inArray(t.materials.id, ids));
  const missing = ids.filter((id) => !found.some((m) => m.id === id));
  if (missing.length)
    throw createError({
      statusCode: 400,
      message: `資料庫沒有這些素材：${missing.join("、")}`,
      data: costs.flatMap((c, i) =>
        missing.includes(c.materialId)
          ? [{ path: `costs.${i}.materialId`, message: "沒有這個素材" }]
          : [],
      ),
    });
}

/** 引用這個遊戲 ID 的祈願卡池 */
export async function bannersOf(tx: Tx, gameId: number) {
  const rows = await tx.execute(sql`
    select pool, starts_at from wish_banners
    where ${gameId} = any(five_star_ids) or ${gameId} = any(four_star_ids)
    order by starts_at`);
  return (rows.rows as { pool: string; starts_at: string }[]).map((b) => ({
    label: `祈願卡池 ${b.pool}（${String(b.starts_at).slice(0, 10)}）`,
  }));
}
