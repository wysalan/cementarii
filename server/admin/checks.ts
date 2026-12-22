import type { H3Event } from "h3";
import { eq, inArray } from "drizzle-orm";
import { gameVersions, materials } from "../db/schema";
import {
  artifactCheckAssets,
  characterCheckAssets,
  checkArtifact,
  checkCharacter,
  checkWeapon,
  type CheckFacts,
  type CheckIssue,
  type CheckedAsset,
  weaponCheckAssets,
} from "#shared/admin/checks";
import type {
  ArtifactDraft,
  CharacterDraft,
  MaterialDraft,
  WeaponDraft,
} from "#shared/admin/schemas";
import { bucketOf, hasAsset } from "./assets";
import type { AnyAdminEntity } from "./entity";

type Draft = { releasedIn: string; costs?: { materialId: number }[] };
type Rules = {
  check: (draft: never, facts: CheckFacts) => CheckIssue[];
  assets: (draft: never, facts: CheckFacts) => CheckedAsset[];
};

const RULES: Record<string, Rules> = {
  characters: {
    check: (d: CharacterDraft, f) => checkCharacter(d, f),
    assets: (d: CharacterDraft, f) => characterCheckAssets(d, f),
  },
  weapons: {
    check: (d: WeaponDraft, f) => checkWeapon(d, f),
    assets: (d: WeaponDraft, f) => weaponCheckAssets(d, f),
  },
  artifacts: {
    check: (d: ArtifactDraft, f) => checkArtifact(d, f),
    assets: (d: ArtifactDraft) => artifactCheckAssets(d),
  },
};

/** 今天的日期（UTC+8） */
const todayTaipei = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

/**
 * 發布前檢查：查好 R2 圖片、版本日期、素材圖示後套用規則。
 * related 是儲存時一併新增、資料庫還沒有的素材
 */
export async function checkDraft(
  event: H3Event,
  entity: AnyAdminEntity,
  draft: unknown,
  related: MaterialDraft[] = [],
  pending: ReadonlySet<string> = new Set(),
): Promise<CheckIssue[]> {
  const rules = RULES[entity.name];
  if (!rules) return [];
  const d = draft as Draft;
  const db = useAdminDb(event);

  const materialIds = [...new Set((d.costs ?? []).map((c) => c.materialId))];
  const [version, icons] = await Promise.all([
    db
      .select({ releasedOn: gameVersions.releasedOn })
      .from(gameVersions)
      .where(eq(gameVersions.version, d.releasedIn)),
    materialIds.length
      ? db
          .select({ id: materials.id, icon: materials.icon })
          .from(materials)
          .where(inArray(materials.id, materialIds))
      : [],
  ]);
  const materialIcons = new Map([
    ...icons.map((m) => [m.id, m.icon] as const),
    ...related.map((m) => [m.id, m.icon] as const),
  ]);

  const facts: CheckFacts = {
    missingAssets: new Set(),
    materialIcons,
    releasedOn: version[0]?.releasedOn ?? null,
    today: todayTaipei(),
  };
  const bucket = bucketOf(event);
  const targets = [...new Set(rules.assets(d as never, facts).map((a) => a.asset.target))];
  const present = await Promise.all(targets.map((t) => pending.has(t) || hasAsset(bucket, t)));
  facts.missingAssets = new Set(targets.filter((_, i) => !present[i]));

  return rules.check(d as never, facts);
}

/** 檢查沒通過：有錯誤，或只有警告但還沒確認 */
export function checkFailed(issues: CheckIssue[], message: string) {
  return createError({ statusCode: 422, message, data: { issues } });
}
