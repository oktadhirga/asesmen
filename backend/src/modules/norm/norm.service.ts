import { db } from "../../db/connection";
import {
  normParameters,
  normLevelOffsets,
  libNarasiKb,
  libGambaran,
  libSaran,
  testModules,
  testModuleQuestions,
  questions,
  competencyLevels,
  competencyIndicators,
} from "../../db/schema";
import { eq, asc, and } from "drizzle-orm";

export type ModeJpm = "PROYEKSI" | "PENGISIAN_JABATAN";

export interface NormParamsConfig {
  ambang_indikator: number;
  ambang_total_tinggi: number;
  ambang_total_sedang: number;
  skor_dasar: number;
  kenaikan_skor: number;
  min_indikator_memenuhi: number;
  skor_maks_indikator: number;
  skor_min_indikator: number;
  jpm_proyeksi_optimal: number;
  jpm_proyeksi_cukup: number;
  jpm_pengisian_ms: number;
  jpm_pengisian_mms: number;
}

export interface LevelOffsetConfig {
  level: number;
  offset_dasar: number;
  pengali: number;
}

export const DEFAULT_NORM_PARAMS: NormParamsConfig = {
  ambang_indikator: 10,
  ambang_total_tinggi: 23,
  ambang_total_sedang: 16,
  skor_dasar: 0.2,
  kenaikan_skor: 0.2,
  min_indikator_memenuhi: 2,
  skor_maks_indikator: 12,
  skor_min_indikator: 3,
  jpm_proyeksi_optimal: 90,
  jpm_proyeksi_cukup: 78,
  jpm_pengisian_ms: 80,
  jpm_pengisian_mms: 68,
};

export const COMP_KODE_TO_SINGKATAN: Record<string, string> = {
  "KOMP-01": "INT",
  "KOMP-02": "KS",
  "KOMP-03": "KM",
  "KOMP-04": "OPH",
  "KOMP-05": "PP",
  "KOMP-06": "PDOL",
  "KOMP-07": "MP",
  "KOMP-08": "PK",
  "KOMP-09": "PB",
};

export interface CompetencyNormResult {
  indicator_scores: number[];
  n_memenuhi: number;
  total_kb: number;
  tingkat_t: number;
  skor_level_1: number;
  skor_capaian: number;
  memenuhi: boolean;
  ok_flags: number[];
  kb_pattern: string;
}

export class NormService {
  /**
   * Menghitung skor kompetensi berbasis Key Behavior (3 indikator × 3 soal SJT)
   * Rumus dasar Level 1:
   * - n >= min_indikator_memenuhi (2) => 1.0
   * - n <= 1 => skor_dasar + kenaikan_skor * (n + T)
   * Untuk Level N (1..5): offset_dasar + pengali * skor_level_1 (default offset_dasar = level - 1, pengali = 1)
   */
  static calculateCompetencyNormScore(
    indicatorScores: number[],
    level: number = 1,
    params: NormParamsConfig = DEFAULT_NORM_PARAMS,
    levelOffsets?: Map<number, LevelOffsetConfig>
  ): CompetencyNormResult {
    const okFlags = indicatorScores.map((s) =>
      s >= params.ambang_indikator ? 1 : 0
    );
    const n = okFlags.reduce<number>((acc, v) => acc + v, 0);
    const totalKb = indicatorScores.reduce((acc, v) => acc + v, 0);

    let tingkatT = 0;
    if (totalKb >= params.ambang_total_tinggi) {
      tingkatT = 2;
    } else if (totalKb >= params.ambang_total_sedang) {
      tingkatT = 1;
    }

    const memenuhi = n >= params.min_indikator_memenuhi;
    const skorLevel1 = memenuhi
      ? 1.0
      : Number(
          (
            params.skor_dasar +
            params.kenaikan_skor * (Math.min(n, 2) + tingkatT)
          ).toFixed(2)
        );

    const offsetCfg = levelOffsets?.get(level) ?? {
      level,
      offset_dasar: Math.max(0, level - 1),
      pengali: 1,
    };

    const skorCapaian = Number(
      (offsetCfg.offset_dasar + offsetCfg.pengali * skorLevel1).toFixed(2)
    );

    return {
      indicator_scores: indicatorScores,
      n_memenuhi: n,
      total_kb: totalKb,
      tingkat_t: tingkatT,
      skor_level_1: skorLevel1,
      skor_capaian: skorCapaian,
      memenuhi,
      ok_flags: okFlags,
      kb_pattern: okFlags.join(""),
    };
  }

  /**
   * Menentukan kategori JPM berdasarkan mode_jpm (PROYEKSI vs PENGISIAN_JABATAN)
   */
  static determineJpmCategory(
    jpmPercentage: number,
    modeJpm: ModeJpm = "PROYEKSI",
    params: NormParamsConfig = DEFAULT_NORM_PARAMS
  ): { kode: string; label: string } {
    if (modeJpm === "PENGISIAN_JABATAN") {
      if (jpmPercentage >= params.jpm_pengisian_ms) {
        return { kode: "MS", label: "Memenuhi Syarat" };
      }
      if (jpmPercentage >= params.jpm_pengisian_mms) {
        return { kode: "MMS", label: "Masih Memenuhi Syarat" };
      }
      return { kode: "KMS", label: "Kurang Memenuhi Syarat" };
    }

    // Default: PROYEKSI (Peraturan BKN No. 26 Tahun 2019)
    if (jpmPercentage >= params.jpm_proyeksi_optimal) {
      return { kode: "OPTIMAL", label: "Optimal" };
    }
    if (jpmPercentage >= params.jpm_proyeksi_cukup) {
      return { kode: "CUKUP_OPTIMAL", label: "Cukup Optimal" };
    }
    return { kode: "KURANG_OPTIMAL", label: "Kurang Optimal" };
  }

  /**
   * Ambil konfigurasi parameter penormaan & level offsets dari DB (dengan fallback default)
   */
  static async getNormConfig(): Promise<{
    params: NormParamsConfig;
    levelOffsets: LevelOffsetConfig[];
    levelOffsetsMap: Map<number, LevelOffsetConfig>;
  }> {
    let params: NormParamsConfig = { ...DEFAULT_NORM_PARAMS };
    const levelOffsetsMap = new Map<number, LevelOffsetConfig>();

    for (let lvl = 1; lvl <= 5; lvl++) {
      levelOffsetsMap.set(lvl, {
        level: lvl,
        offset_dasar: lvl - 1,
        pengali: 1,
      });
    }

    try {
      const [row] = await db
        .select()
        .from(normParameters)
        .where(eq(normParameters.kode, "DEFAULT_SJT"))
        .limit(1);

      if (row) {
        params = {
          ambang_indikator: Number(row.ambang_indikator),
          ambang_total_tinggi: Number(row.ambang_total_tinggi),
          ambang_total_sedang: Number(row.ambang_total_sedang),
          skor_dasar: Number(row.skor_dasar),
          kenaikan_skor: Number(row.kenaikan_skor),
          min_indikator_memenuhi: Number(row.min_indikator_memenuhi),
          skor_maks_indikator: Number(row.skor_maks_indikator),
          skor_min_indikator: Number(row.skor_min_indikator),
          jpm_proyeksi_optimal: Number(row.jpm_proyeksi_optimal),
          jpm_proyeksi_cukup: Number(row.jpm_proyeksi_cukup),
          jpm_pengisian_ms: Number(row.jpm_pengisian_ms),
          jpm_pengisian_mms: Number(row.jpm_pengisian_mms),
        };
      }

      const offsets = await db
        .select()
        .from(normLevelOffsets)
        .orderBy(asc(normLevelOffsets.level));

      for (const o of offsets) {
        levelOffsetsMap.set(o.level, {
          level: o.level,
          offset_dasar: Number(o.offset_dasar),
          pengali: Number(o.pengali),
        });
      }
    } catch {
      // Fallback aman bila tabel belum ter-seed atau pada mock test
    }

    return {
      params,
      levelOffsets: Array.from(levelOffsetsMap.values()).sort(
        (a, b) => a.level - b.level
      ),
      levelOffsetsMap,
    };
  }

  static async updateNormParameters(data: Partial<NormParamsConfig>) {
    const updatePayload: Record<string, any> = {};
    if (data.ambang_indikator !== undefined)
      updatePayload.ambang_indikator = Number(data.ambang_indikator);
    if (data.ambang_total_tinggi !== undefined)
      updatePayload.ambang_total_tinggi = Number(data.ambang_total_tinggi);
    if (data.ambang_total_sedang !== undefined)
      updatePayload.ambang_total_sedang = Number(data.ambang_total_sedang);
    if (data.skor_dasar !== undefined)
      updatePayload.skor_dasar = Number(data.skor_dasar).toFixed(2);
    if (data.kenaikan_skor !== undefined)
      updatePayload.kenaikan_skor = Number(data.kenaikan_skor).toFixed(2);
    if (data.min_indikator_memenuhi !== undefined)
      updatePayload.min_indikator_memenuhi = Number(data.min_indikator_memenuhi);
    if (data.skor_maks_indikator !== undefined)
      updatePayload.skor_maks_indikator = Number(data.skor_maks_indikator);
    if (data.skor_min_indikator !== undefined)
      updatePayload.skor_min_indikator = Number(data.skor_min_indikator);
    if (data.jpm_proyeksi_optimal !== undefined)
      updatePayload.jpm_proyeksi_optimal = Number(data.jpm_proyeksi_optimal).toFixed(2);
    if (data.jpm_proyeksi_cukup !== undefined)
      updatePayload.jpm_proyeksi_cukup = Number(data.jpm_proyeksi_cukup).toFixed(2);
    if (data.jpm_pengisian_ms !== undefined)
      updatePayload.jpm_pengisian_ms = Number(data.jpm_pengisian_ms).toFixed(2);
    if (data.jpm_pengisian_mms !== undefined)
      updatePayload.jpm_pengisian_mms = Number(data.jpm_pengisian_mms).toFixed(2);

    const [existing] = await db
      .select()
      .from(normParameters)
      .where(eq(normParameters.kode, "DEFAULT_SJT"))
      .limit(1);

    if (!existing) {
      await db.insert(normParameters).values({
        kode: "DEFAULT_SJT",
        ...updatePayload,
      });
    } else if (Object.keys(updatePayload).length > 0) {
      await db
        .update(normParameters)
        .set(updatePayload)
        .where(eq(normParameters.kode, "DEFAULT_SJT"));
    }

    return await this.getNormConfig();
  }

  static async updateLevelOffsets(offsets: LevelOffsetConfig[]) {
    for (const o of offsets) {
      if (o.level < 1 || o.level > 5) {
        throw new Error(`Level tidak valid: ${o.level}. Harus antara 1 dan 5.`);
      }
      const [existing] = await db
        .select()
        .from(normLevelOffsets)
        .where(eq(normLevelOffsets.level, o.level))
        .limit(1);

      if (!existing) {
        await db.insert(normLevelOffsets).values({
          level: o.level,
          offset_dasar: Number(o.offset_dasar).toFixed(2),
          pengali: Number(o.pengali).toFixed(2),
        });
      } else {
        await db
          .update(normLevelOffsets)
          .set({
            offset_dasar: Number(o.offset_dasar).toFixed(2),
            pengali: Number(o.pengali).toFixed(2),
          })
          .where(eq(normLevelOffsets.level, o.level));
      }
    }
    return await this.getNormConfig();
  }

  static async listLibraries(
    type: "narasi_kb" | "gambaran" | "saran",
    level: number = 1
  ) {
    if (type === "narasi_kb") {
      return await db
        .select()
        .from(libNarasiKb)
        .where(eq(libNarasiKb.level, level))
        .orderBy(asc(libNarasiKb.id));
    }
    if (type === "gambaran") {
      return await db
        .select()
        .from(libGambaran)
        .where(eq(libGambaran.level, level))
        .orderBy(asc(libGambaran.id));
    }
    return await db
      .select()
      .from(libSaran)
      .where(eq(libSaran.level, level))
      .orderBy(asc(libSaran.id));
  }

  static async updateLibraryItem(
    type: "narasi_kb" | "gambaran" | "saran",
    id: number,
    data: Record<string, any>
  ) {
    if (type === "narasi_kb") {
      await db
        .update(libNarasiKb)
        .set({
          narasi: data.narasi,
          ...(data.status_kompetensi ? { status_kompetensi: data.status_kompetensi } : {}),
        })
        .where(eq(libNarasiKb.id, id));
      const [row] = await db.select().from(libNarasiKb).where(eq(libNarasiKb.id, id)).limit(1);
      return row;
    }
    if (type === "gambaran") {
      await db
        .update(libGambaran)
        .set({ narasi: data.narasi })
        .where(eq(libGambaran.id, id));
      const [row] = await db.select().from(libGambaran).where(eq(libGambaran.id, id)).limit(1);
      return row;
    }
    await db
      .update(libSaran)
      .set({
        ...(data.saran_organisasi !== undefined ? { saran_organisasi: data.saran_organisasi } : {}),
        ...(data.saran_atasan !== undefined ? { saran_atasan: data.saran_atasan } : {}),
        ...(data.saran_ybs !== undefined ? { saran_ybs: data.saran_ybs } : {}),
        ...(data.tantangan_organisasi !== undefined ? { tantangan_organisasi: data.tantangan_organisasi } : {}),
        ...(data.tantangan_atasan !== undefined ? { tantangan_atasan: data.tantangan_atasan } : {}),
        ...(data.tantangan_ybs !== undefined ? { tantangan_ybs: data.tantangan_ybs } : {}),
        ...(data.jp !== undefined ? { jp: data.jp } : {}),
      })
      .where(eq(libSaran.id, id));
    const [row] = await db.select().from(libSaran).where(eq(libSaran.id, id)).limit(1);
    return row;
  }

  /**
   * Validasi ketat modul SJT:
   * - Semua soal bertipe SJT di modul harus memiliki indicator_id
   * - Untuk target_level modul, seluruh 27 indikator (9 kompetensi × 3 KB) harus memiliki tepat 3 soal (total 81 soal)
   */
  static async validateSjtModuleCompleteness(moduleId: number) {
    const [mod] = await db
      .select()
      .from(testModules)
      .where(eq(testModules.id, moduleId))
      .limit(1);

    if (!mod) {
      throw new Error("Paket modul tidak ditemukan.");
    }

    const targetLevel = mod.target_level || 1;

    // Ambil soal yang terhubung via test_module_questions atau test_module_id
    const pivotRows = await db
      .select({
        question_id: questions.id,
        indicator_id: questions.indicator_id,
        tipe_soal: questions.tipe_soal,
      })
      .from(testModuleQuestions)
      .innerJoin(questions, eq(testModuleQuestions.question_id, questions.id))
      .where(eq(testModuleQuestions.test_module_id, moduleId));

    const directRows = await db
      .select({
        question_id: questions.id,
        indicator_id: questions.indicator_id,
        tipe_soal: questions.tipe_soal,
      })
      .from(questions)
      .where(eq(questions.test_module_id, moduleId));

    const uniqueMap = new Map<number, { question_id: number; indicator_id: number | null; tipe_soal: string }>();
    for (const r of [...pivotRows, ...directRows]) {
      uniqueMap.set(r.question_id, r);
    }
    const moduleQuestions = Array.from(uniqueMap.values());

    const missingIndicatorQuestionIds = moduleQuestions
      .filter((q) => !q.indicator_id)
      .map((q) => q.question_id);

    const expectedIndicators = await db
      .select({
        id: competencyIndicators.id,
        nomor_indikator: competencyIndicators.nomor_indikator,
        competency_id: competencyLevels.competency_id,
      })
      .from(competencyIndicators)
      .innerJoin(
        competencyLevels,
        eq(competencyIndicators.competency_level_id, competencyLevels.id)
      )
      .where(eq(competencyLevels.level, targetLevel));

    const countByIndicator = new Map<number, number>();
    for (const q of moduleQuestions) {
      if (q.indicator_id) {
        countByIndicator.set(q.indicator_id, (countByIndicator.get(q.indicator_id) || 0) + 1);
      }
    }

    const invalidIndicators = expectedIndicators
      .map((ind) => ({
        indicator_id: ind.id,
        competency_id: ind.competency_id,
        nomor_indikator: ind.nomor_indikator,
        jumlah_soal: countByIndicator.get(ind.id) || 0,
      }))
      .filter((item) => item.jumlah_soal !== 3);

    const valid =
      missingIndicatorQuestionIds.length === 0 &&
      invalidIndicators.length === 0 &&
      moduleQuestions.length === expectedIndicators.length * 3;

    return {
      valid,
      module_id: moduleId,
      target_level: targetLevel,
      total_questions: moduleQuestions.length,
      expected_questions: expectedIndicators.length * 3,
      missing_indicator_question_ids: missingIndicatorQuestionIds,
      invalid_indicators: invalidIndicators,
    };
  }
}
