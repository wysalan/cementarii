import { and, eq, inArray } from "drizzle-orm";
import * as t from "../../db/schema";
import type { Tx } from "../../admin/entity";
import { versionDraft } from "#shared/admin/schemas";
import { loadVersionContent } from "../../admin/entities/versions";

const fiveStarOutfits = new Set([201601]); // 殷紅終夜

function outfitRarity(id: number) {
  return fiveStarOutfits.has(id) ? 5 : 4;
}

async function loadFiveStars(db: Tx, ids: number[]) {
  const items = new Map<number, { name: string; slug: string; entity: "characters" | "weapons" }>();
  if (!ids.length) return items;
  const [characters, weapons] = await Promise.all([
    db
      .select({ id: t.characters.gameId, slug: t.characters.slug, name: t.characterI18n.name })
      .from(t.characters)
      .leftJoin(
        t.characterI18n,
        and(eq(t.characterI18n.characterId, t.characters.id), eq(t.characterI18n.locale, "zh-TW")),
      )
      .where(inArray(t.characters.gameId, ids)),
    db
      .select({ id: t.weapons.id, slug: t.weapons.slug, name: t.weaponI18n.name })
      .from(t.weapons)
      .leftJoin(
        t.weaponI18n,
        and(eq(t.weaponI18n.weaponId, t.weapons.id), eq(t.weaponI18n.locale, "zh-TW")),
      )
      .where(inArray(t.weapons.id, ids)),
  ]);
  for (const c of characters)
    items.set(c.id, { name: c.name || c.slug, slug: c.slug, entity: "characters" });
  for (const w of weapons)
    items.set(w.id, { name: w.name || w.slug, slug: w.slug, entity: "weapons" });
  return items;
}

const query = versionDraft.pick({ version: true });

export default defineEventHandler(async (event) => {
  const { version } = await getValidatedQuery(event, query.parse);
  const db = useAdminDb(event);
  const { characters, weapons, artifacts, outfits, banners, materials } = await loadVersionContent(
    db,
    version,
  );
  const fiveStars = await loadFiveStars(db, [...new Set(banners.flatMap((b) => b.fiveStarIds))]);
  const newCharacters = characters.filter((c) => c.releasedIn === version);
  const outfitKey = (o: (typeof outfits)[number]) => `${o.id}:${o.variant}`;
  const uniqueOutfits = new Map(outfits.map((o) => [outfitKey(o), o]));
  return {
    characters: newCharacters,
    enhanced: characters.filter((c) => c.enhancedIn === version),
    materials,
    weapons,
    artifacts,
    outfits: [...uniqueOutfits.values()].map((o) => ({ ...o, rarity: outfitRarity(o.id) })),
    banners: banners.map(({ fiveStarIds, ...banner }) => ({
      ...banner,
      fiveStars: fiveStarIds.map((id) => ({ id, item: fiveStars.get(id) ?? null })),
    })),
  };
});
