import path from "node:path";
import { eq, and } from "drizzle-orm";
import { db } from "./connection";
import {
  competencies,
  competencyLevels,
  competencyIndicators,
  normParameters,
  normLevelOffsets,
  libNarasiKb,
  libGambaran,
  libSaran,
} from "./schema";
import { parseNormLibraryExcel } from "../utils/norm-excel-parser";

const SINGKATAN_TO_COMP_KODE: Record<string, string> = {
  INT: "KOMP-01",
  KS: "KOMP-02",
  KM: "KOMP-03",
  OPH: "KOMP-04",
  PP: "KOMP-05",
  PDOL: "KOMP-06",
  MP: "KOMP-07",
  PK: "KOMP-08",
  PB: "KOMP-09",
};

export async function seedNormAndLibraries() {
  const excelPath = path.resolve(
    import.meta.dir,
    "../../../PENORMAAN_DAN_LIBRARY_LAPORAN_KOMPETENSI.xlsx"
  );

  console.log("Membaca file Excel penormaan:", excelPath);
  const parsed = parseNormLibraryExcel(excelPath);
  console.log(
    `Parsed: ${parsed.narasiKbList.length} LIB_NARASI_KB, ${parsed.gambaranList.length} LIB_GAMBARAN, ${parsed.saranList.length} LIB_SARAN`
  );

  // 1. Seed norm_parameters (DEFAULT_SJT)
  const [existingParam] = await db
    .select()
    .from(normParameters)
    .where(eq(normParameters.kode, "DEFAULT_SJT"))
    .limit(1);

  if (!existingParam) {
    await db.insert(normParameters).values({
      kode: "DEFAULT_SJT",
      ambang_indikator: 10,
      ambang_total_tinggi: 23,
      ambang_total_sedang: 16,
      skor_dasar: "0.20",
      kenaikan_skor: "0.20",
      min_indikator_memenuhi: 2,
      skor_maks_indikator: 12,
      skor_min_indikator: 3,
      jpm_proyeksi_optimal: "90.00",
      jpm_proyeksi_cukup: "78.00",
      jpm_pengisian_ms: "80.00",
      jpm_pengisian_mms: "68.00",
    });
    console.log("✅ Seeded norm_parameters (DEFAULT_SJT)");
  } else {
    console.log("ℹ️ norm_parameters (DEFAULT_SJT) sudah ada, dilewati.");
  }

  // 2. Seed norm_level_offsets (Level 1 - 5: default offset_dasar = level - 1, pengali = 1.00)
  for (let level = 1; level <= 5; level++) {
    const [existingOffset] = await db
      .select()
      .from(normLevelOffsets)
      .where(eq(normLevelOffsets.level, level))
      .limit(1);

    if (!existingOffset) {
      await db.insert(normLevelOffsets).values({
        level,
        offset_dasar: (level - 1).toFixed(2),
        pengali: "1.00",
      });
    }
  }
  console.log("✅ Seeded norm_level_offsets (Level 1-5)");

  // Ambil map competencies & Level 1 indicators
  const allComps = await db.select().from(competencies);
  const compKodeToId = new Map<string, number>();
  for (const c of allComps) {
    compKodeToId.set(c.kode, c.id);
  }

  const l1Indicators = await db
    .select({
      id: competencyIndicators.id,
      compId: competencyLevels.competency_id,
      nomor: competencyIndicators.nomor_indikator,
    })
    .from(competencyIndicators)
    .innerJoin(
      competencyLevels,
      eq(competencyIndicators.competency_level_id, competencyLevels.id)
    )
    .where(eq(competencyLevels.level, 1));

  const indicatorMap = new Map<string, number>();
  for (const ind of l1Indicators) {
    indicatorMap.set(`${ind.compId}:${ind.nomor}`, ind.id);
  }

  // 3. Seed lib_narasi_kb (Level 1)
  const existingNarasi = await db
    .select({ id: libNarasiKb.id })
    .from(libNarasiKb)
    .where(eq(libNarasiKb.level, 1))
    .limit(1);

  if (existingNarasi.length === 0) {
    const narasiValues = parsed.narasiKbList
      .map((item) => {
        const compKode = SINGKATAN_TO_COMP_KODE[item.singkatan];
        const compId = compKode ? compKodeToId.get(compKode) : undefined;
        if (!compId) return null;
        return {
          level: 1,
          competency_id: compId,
          kunci: item.kunci,
          kombinasi_kb: item.kombinasi_kb,
          narasi: item.narasi,
          status_kompetensi: item.status_kompetensi,
        };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);

    if (narasiValues.length > 0) {
      await db.insert(libNarasiKb).values(narasiValues);
    }
    console.log(`✅ Seeded ${narasiValues.length} baris lib_narasi_kb (Level 1)`);
  } else {
    console.log("ℹ️ lib_narasi_kb (Level 1) sudah ada, dilewati.");
  }

  // 4. Seed lib_gambaran (Level 1)
  const existingGambaran = await db
    .select({ id: libGambaran.id })
    .from(libGambaran)
    .where(eq(libGambaran.level, 1))
    .limit(1);

  if (existingGambaran.length === 0) {
    const gambaranValues = parsed.gambaranList.map((item) => ({
      level: 1,
      klaster_kode: item.klaster_kode,
      klaster_nama: item.klaster_nama,
      kunci: item.kunci,
      kombinasi: item.kombinasi,
      narasi: item.narasi,
    }));

    if (gambaranValues.length > 0) {
      await db.insert(libGambaran).values(gambaranValues);
    }
    console.log(`✅ Seeded ${gambaranValues.length} baris lib_gambaran (Level 1)`);
  } else {
    console.log("ℹ️ lib_gambaran (Level 1) sudah ada, dilewati.");
  }

  // 5. Seed lib_saran (Level 1)
  const existingSaran = await db
    .select({ id: libSaran.id })
    .from(libSaran)
    .where(eq(libSaran.level, 1))
    .limit(1);

  if (existingSaran.length === 0) {
    const saranValues = parsed.saranList
      .map((item) => {
        const compKode = SINGKATAN_TO_COMP_KODE[item.singkatan];
        const compId = compKode ? compKodeToId.get(compKode) : undefined;
        if (!compId) return null;
        const indicatorId = indicatorMap.get(`${compId}:${item.nomor_indikator}`) ?? null;
        return {
          level: 1,
          competency_id: compId,
          indicator_id: indicatorId,
          kode_kb: item.kode_kb,
          deskripsi_kb: item.deskripsi_kb,
          saran_organisasi: item.saran_organisasi,
          saran_atasan: item.saran_atasan,
          saran_ybs: item.saran_ybs,
          tantangan_organisasi: item.tantangan_organisasi,
          tantangan_atasan: item.tantangan_atasan,
          tantangan_ybs: item.tantangan_ybs,
          jp: null,
        };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);

    if (saranValues.length > 0) {
      await db.insert(libSaran).values(saranValues);
    }
    console.log(`✅ Seeded ${saranValues.length} baris lib_saran (Level 1)`);
  } else {
    console.log("ℹ️ lib_saran (Level 1) sudah ada, dilewati.");
  }
}

if (import.meta.main) {
  seedNormAndLibraries()
    .then(() => {
      console.log("🎉 Seeding penormaan & library laporan selesai!");
      process.exit(0);
    })
    .catch((err) => {
      console.error("❌ Gagal seeding penormaan:", err);
      process.exit(1);
    });
}
