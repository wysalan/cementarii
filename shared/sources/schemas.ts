// 來源資料的驗證（與 server/db/schema/types.ts 的型別對齊）
import { z } from "zod";
import type {
  AbilityParameters,
  CharacterImages,
  CharacterStats,
  Glossary,
  RefinementParams,
  Story,
  VoiceActors,
  Voiceline,
  WeaponStats,
} from "../../server/db/schema/types";

export const nonEmpty = z.string().min(1);
export const textMap = z.record(z.string(), z.string());

export const CharacterStatsSchema = z.strictObject({
  base: z.strictObject({
    hp: z.number(),
    attack: z.number(),
    defense: z.number(),
    ascensionStat: z.number(),
    extra: z.record(z.string().startsWith("FIGHT_PROP_"), z.number()).optional(),
  }),
  curves: z.strictObject({ hp: nonEmpty, attack: nonEmpty, defense: nonEmpty }),
  ascensionStat: nonEmpty,
  promotions: z
    .array(
      z.strictObject({
        maxLevel: z.number().int(),
        hp: z.number(),
        attack: z.number(),
        defense: z.number(),
        ascensionStat: z.number(),
      }),
    )
    .length(7),
}) satisfies z.ZodType<CharacterStats>;

export const ImagesSchema = z.strictObject({
  icon: nonEmpty,
  gacha: nonEmpty,
}) satisfies z.ZodType<CharacterImages>;

export const GlossarySchema = z.strictObject({
  linkToEffect: textMap,
  linkToTalent: textMap,
  linkToPassive: textMap,
  linkToConstellation: textMap,
  relatedEffects: textMap,
}) satisfies z.ZodType<Glossary>;

export const VoiceActorsSchema = z.strictObject({
  en: z.string(),
  ja: z.string(),
  ko: z.string(),
  zhCN: z.string(),
}) satisfies z.ZodType<VoiceActors>;

export const StorySchema = z.strictObject({
  title: nonEmpty,
  text: z.string(),
  title2: nonEmpty.optional(),
  text2: nonEmpty.optional(),
  tips: nonEmpty.optional(),
}) satisfies z.ZodType<Story>;

export const VoicelineSchema = z.strictObject({
  type: z.enum(["friendship", "battle"]),
  title: nonEmpty,
  text: nonEmpty,
  tips: nonEmpty.optional(),
  tasks: z
    .array(
      z.strictObject({
        type: z.enum(["finishMainQuest", "finishSubQuest"]),
        questList: z
          .array(
            z.strictObject({
              id: z.number().int(),
              chapterId: z.number().int().optional(),
              chapterTitle: z.string().optional(),
              questTitle: z.string().optional(),
            }),
          )
          .min(1),
      }),
    )
    .min(1)
    .optional(),
}) satisfies z.ZodType<Voiceline>;

export const AbilityParametersSchema = z.record(
  z.string(),
  z.array(z.number()).length(15),
) satisfies z.ZodType<AbilityParameters>;

export const WeaponStatsSchema = z.strictObject({
  base: z.strictObject({ attack: z.number(), substat: z.number().optional() }),
  curves: z.strictObject({ attack: nonEmpty, substat: nonEmpty.optional() }),
  promotions: z.array(z.strictObject({ maxLevel: z.number().int(), attack: z.number() })).min(5),
}) satisfies z.ZodType<WeaponStats>;

// 參數可以是空字串：REFINEMENT_OVERRIDES 的 r1Missing 在 R1 為空
export const RefinementParamsSchema = z.array(
  z.array(z.string()).length(5),
) satisfies z.ZodType<RefinementParams>;

// genshin-db 的素材另外帶有 name，只取 id 與 count
export const CostSchema = z.array(
  z.object({ id: z.number().int(), count: z.number().int().positive() }),
);
