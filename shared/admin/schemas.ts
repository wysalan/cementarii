// 後台表單的資料結構：前端的 UForm 與後端 API 共用同一份驗證
import { z } from "zod";
import {
  AbilityParametersSchema,
  CharacterStatsSchema,
  GlossarySchema,
  ImagesSchema,
  RefinementParamsSchema,
  StorySchema,
  VoiceActorsSchema,
  VoicelineSchema,
  WeaponStatsSchema,
} from "../sources/schemas";
import { ARTIFACT_SLOTS } from "../sources/artifact";

// 驗證錯誤會直接顯示在表單上，改用繁體中文的訊息
z.config(z.locales.zhTW());

/** 後台目前可編輯的語系；其他語系的資料保持不動 */
export const EDITABLE_LOCALES = ["zh-TW"] as const;

export const sourceRefsSchema = z.object({
  hoyowiki: z.string().optional(),
});

/** 遊戲版本（主鍵 version 建立後不能修改） */
export const versionDraft = z.object({
  version: z.string().regex(/^\d+\.\d+$/, "格式為「大版本.小版本」，例如 6.4"),
  releasedOn: z.iso.date("格式為 YYYY-MM-DD").nullable(),
});
export type VersionDraft = z.infer<typeof versionDraft>;

/** 素材分類（資料庫的 category 是文字欄位，後台只開放這些值） */
export const MATERIAL_CATEGORIES = {
  AVATAR_MATERIAL: "培養素材",
  EXCHANGE: "區域特產與一般素材",
  CONSUME: "消耗品與祈願道具",
  EXP_FRUIT: "角色經驗素材",
  ADSORBATE: "貨幣",
} as const;

/** 素材（主鍵 id 是遊戲內部 ID，建立後不能修改） */
export const materialDraft = z.object({
  id: z.number().int().positive(),
  releasedIn: versionDraft.shape.version.nullable().optional(),
  category: z.enum(Object.keys(MATERIAL_CATEGORIES) as [keyof typeof MATERIAL_CATEGORIES]),
  rarity: z.number().int().min(1).max(5),
  icon: z.string().trim().min(1, "必填"),
  sourceRefs: sourceRefsSchema,
  i18n: z.object({
    "zh-TW": z.object({
      name: z.string().trim().min(1, "必填"),
      typeText: z.string().nullable(),
      description: z.string().nullable(),
      sources: z.array(z.string().trim().min(1)).nullable(), // NULL：沒有資料；[]：沒有一般取得方式
    }),
  }),
});
export type MaterialDraft = z.infer<typeof materialDraft>;

const required = z.string().trim().min(1, "必填");
const version = z.string().regex(/^\d+\.\d+$/, "格式為「大版本.小版本」");
const slugRule = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "只能用小寫英文、數字與 -");

/** 陣列中以 key 判斷重複的項目，錯誤標在重複的那一項 */
const uniqueBy =
  <T>(key: (item: T) => string, message: string) =>
  (items: T[], ctx: z.RefinementCtx) => {
    const seen = new Set<string>();
    items.forEach((item, i) => {
      const k = key(item);
      if (seen.has(k)) ctx.addIssue({ code: "custom", message, path: [i] });
      seen.add(k);
    });
  };

export const ELEMENTS = ["pyro", "hydro", "anemo", "electro", "dendro", "cryo", "geo"] as const;
export const WEAPON_TYPES = ["sword", "claymore", "polearm", "bow", "catalyst"] as const;
export const BODY_TYPES = ["boy", "girl", "lady", "male", "loli"] as const;
export const ABILITY_KINDS = [
  "normal_attack",
  "elemental_skill",
  "elemental_burst",
  "alternate_sprint",
  "passive",
  "constellation",
] as const;
export const CONTENT_STATUSES = ["draft", "published"] as const;

const abilityDraft = z.object({
  kind: z.enum(ABILITY_KINDS),
  sortOrder: z.number().int().min(0),
  isEnhanced: z.boolean(),
  icon: z.string().trim().min(1).nullable(),
  parameters: AbilityParametersSchema.nullable(),
  i18n: z.object({
    "zh-TW": z.object({
      name: required,
      description: required,
      labels: z.array(required).nullable(),
      labelsByLevel: z.array(z.array(required)).nullable(),
    }),
  }),
});

const costDraft = z.object({
  kind: z.enum(["ascension", "talent"]),
  stage: z.number().int().min(1).max(9),
  materialId: z.number().int().positive(),
  count: z.number().int().positive(),
});

const outfitDraft = z.object({
  outfitId: z.number().int().positive(),
  variant: z.string().trim().min(1), // 一般為 default；旅行者為 aether、lumine
  isDefault: z.boolean(),
  images: ImagesSchema,
  releasedIn: version.nullable(),
  i18n: z.object({ "zh-TW": z.object({ name: required, description: z.string().nullable() }) }),
});

/**
 * 角色（主鍵是 slug，建立後不能修改）：主表加上多語系、故事語音、技能、素材消耗、衣裝；
 * status 只能用發布與取消發布切換，儲存時忽略
 */
export const characterDraft = z.object({
  slug: slugRule,
  gameId: z.number().int().positive(),
  status: z.enum(CONTENT_STATUSES),
  element: z.enum(ELEMENTS).nullable(),
  weaponType: z.enum(WEAPON_TYPES),
  bodyType: z.enum(BODY_TYPES),
  rarity: z.union([z.literal(4), z.literal(5)]),
  association: required,
  birthMonth: z.number().int().min(1).max(12).nullable(),
  birthDay: z.number().int().min(1).max(31).nullable(),
  stats: CharacterStatsSchema,
  images: ImagesSchema,
  releasedIn: version,
  releasedAt: z.iso.datetime({ offset: true }).nullable(),
  enhancedIn: version.nullable(),
  sourceRefs: sourceRefsSchema,
  i18n: z.object({
    "zh-TW": z.object({
      name: required,
      title: z.string().nullable(),
      description: required,
      affiliation: z.string().nullable(),
      region: z.string().nullable(),
      constellationName: z.string().nullable(),
      voiceActors: VoiceActorsSchema.nullable(),
      glossary: GlossarySchema.partial().nullable(),
    }),
  }),
  lore: z.object({
    "zh-TW": z.object({ stories: z.array(StorySchema), voicelines: z.array(VoicelineSchema) }),
  }),
  abilities: z
    .array(abilityDraft)
    .superRefine(
      uniqueBy(
        (a) => `${a.kind}:${a.sortOrder}:${a.isEnhanced}`,
        "技能的種類、順序、是否強化重複了",
      ),
    ),
  costs: z
    .array(costDraft)
    .superRefine(uniqueBy((c) => `${c.kind}:${c.stage}:${c.materialId}`, "同一階重複列了這個素材")),
  outfits: z
    .array(outfitDraft)
    .superRefine(uniqueBy((o) => String(o.outfitId), "衣裝 ID 重複了"))
    .refine((o) => !o.length || o.filter((x) => x.isDefault).length === 1, "預設衣裝要剛好一套"),
});
export type CharacterDraft = z.infer<typeof characterDraft>;

/** 說明中用到的 {0}、{1}… 都要有對應的精煉數值 */
const placeholdersCovered = (
  d: { refinementParams: string[][]; i18n: { "zh-TW": { effectDescription: string | null } } },
  ctx: z.RefinementCtx,
) => {
  const used = [...(d.i18n["zh-TW"].effectDescription ?? "").matchAll(/\{(\d+)\}/g)].map((m) =>
    Number(m[1]),
  );
  const max = used.length ? Math.max(...used) : -1;
  if (max >= d.refinementParams.length)
    ctx.addIssue({
      code: "custom",
      message: `說明用到 {${max}}，但只有 ${d.refinementParams.length} 組精煉數值`,
      path: ["i18n", "zh-TW", "effectDescription"],
    });
};

/** 武器（主鍵是 slug，建立後不能修改；id 是遊戲內部 ID） */
export const weaponDraft = z
  .object({
    id: z.number().int().positive(),
    slug: slugRule,
    status: z.enum(CONTENT_STATUSES),
    weaponType: z.enum(WEAPON_TYPES),
    rarity: z.number().int().min(1).max(5),
    substatType: z.string().trim().min(1).nullable(), // 1～2 星武器沒有副詞條
    stats: WeaponStatsSchema,
    refinementParams: RefinementParamsSchema,
    images: ImagesSchema,
    releasedIn: version,
    sourceRefs: sourceRefsSchema,
    i18n: z.object({
      "zh-TW": z.object({
        name: required,
        description: required,
        effectName: z.string().nullable(),
        effectDescription: z.string().nullable(), // 精煉數值用 {0}、{1}… 表示
        story: z.string().nullable(),
      }),
    }),
    costs: z
      .array(
        z.object({
          stage: z.number().int().min(1).max(6),
          materialId: z.number().int().positive(),
          count: z.number().int().positive(),
        }),
      )
      .superRefine(uniqueBy((c) => `${c.stage}:${c.materialId}`, "同一階重複列了這個素材")),
  })
  .superRefine(placeholdersCovered);
export type WeaponDraft = z.infer<typeof weaponDraft>;

const artifactPieceDraft = z.object({
  icon: required,
  i18n: z.object({
    "zh-TW": z.object({
      name: required,
      description: z.string().nullable(),
      story: z.string().nullable(),
    }),
  }),
});

/** 聖遺物套裝（主鍵是 slug）；部件以部位為鍵，沒有的部位不填 */
export const artifactDraft = z
  .object({
    id: z.number().int().positive(),
    slug: slugRule,
    status: z.enum(CONTENT_STATUSES),
    minRarity: z.number().int().min(1).max(5),
    maxRarity: z.number().int().min(1).max(5),
    releasedIn: version,
    sourceRefs: sourceRefsSchema,
    i18n: z.object({
      "zh-TW": z.object({
        name: required,
        bonus1pc: z.string().nullable(),
        bonus2pc: z.string().nullable(),
        bonus4pc: z.string().nullable(),
      }),
    }),
    pieces: z.partialRecord(z.enum(ARTIFACT_SLOTS), artifactPieceDraft),
  })
  .refine((d) => d.maxRarity >= d.minRarity, {
    message: "最高稀有度不能低於最低稀有度",
    path: ["maxRarity"],
  })
  .refine((d) => Object.keys(d.pieces).length > 0, {
    message: "至少要有一個部件",
    path: ["pieces"],
  });
export type ArtifactDraft = z.infer<typeof artifactDraft>;

/** 列表查詢 */
export const listQuery = z.object({
  withCounts: z.literal("1").optional(),
  rarity: z.coerce.number().int().min(1).max(5).optional(),
  weaponType: z.enum(WEAPON_TYPES).optional(),
  bodyType: z.enum(BODY_TYPES).optional(),
  enhanced: z.enum(["yes", "no"]).optional(),
  releasedIn: version.optional(),
  substat: z.string().trim().optional(),
  sources: z.enum(["missing", "known", "empty"]).optional(),
  dated: z.enum(["yes", "no"]).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  q: z.string().trim().optional(),
  category: z.string().optional(),
  status: z.enum(CONTENT_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});
export type ListQuery = z.infer<typeof listQuery>;

/** 儲存與刪除的 request body；hash 是載入時的整份資料 hash，用來確認資料沒有在別處被修改 */
export const saveBody = z.object({
  data: z.unknown(),
  hash: z.string().optional(),
  restoredFrom: z.number().int().optional(), // 從修改紀錄還原時，該筆紀錄的 ID
  // 一併新增的其他資料（例如角色用到、資料庫還沒有的素材），和主資料在同一個 transaction 寫入
  related: z.array(z.object({ entity: z.string(), data: z.unknown() })).optional(),
});
export const deleteBody = z.object({ hash: z.string() });
/** 發布：只有警告時要 confirm 才會發布 */
export const publishBody = z.object({ hash: z.string(), confirm: z.boolean().optional() });
