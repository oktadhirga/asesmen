import { eq, asc } from "drizzle-orm";
import { db } from "./connection";
import {
  competencies,
  competencyLevels,
  competencyIndicators,
  testModules,
  testModuleQuestions,
  questions,
  questionOptions,
} from "./schema";
import { NormService } from "../modules/norm/norm.service";

const MODULE_KODE = "MOD-SJT-L1-81";

const KONTEKS_SITUASI = [
  "Saat melaksanakan tugas harian di unit kerja, Anda menghadapi situasi berikut terkait indikator",
  "Dalam koordinasi tim kerja lintas bagian, muncul tantangan yang menguji penerapan indikator",
  "Ketika melayani pemangku kepentingan di akhir jam kerja, Anda dihadapkan pada kondisi terkait indikator",
];

export async function seedSjtLevel1Package() {
  console.log("🚀 Menyiapkan Paket Modul 81 Soal SJT Level 1...");

  // 1. Pastikan paket modul ada
  let [mod] = await db
    .select()
    .from(testModules)
    .where(eq(testModules.kode, MODULE_KODE))
    .limit(1);

  if (!mod) {
    const [ins] = await db.insert(testModules).values({
      kode: MODULE_KODE,
      nama: "Paket SJT Manajerial & Sosiokultural Level 1 (81 Soal)",
      jenis_tes: "MANAJERIAL",
      target_level: 1,
      deskripsi:
        "Paket instrumen lengkap Level 1 sesuai pedoman penormaan: 9 kompetensi × 3 Key Behavior × 3 soal SJT.",
      durasi_menit_default: 90,
    });
    const [created] = await db
      .select()
      .from(testModules)
      .where(eq(testModules.id, Number(ins.insertId)))
      .limit(1);
    mod = created!;
    console.log(`✅ Paket modul dibuat: ${mod.kode} (id=${mod.id})`);
  } else {
    console.log(`ℹ️ Paket modul ${mod.kode} sudah ada (id=${mod.id}).`);
  }

  // Cek apakah modul sudah memiliki 81 soal valid
  const checkBefore = await NormService.validateSjtModuleCompleteness(mod.id);
  if (checkBefore.valid) {
    console.log(
      `✅ Modul ${mod.kode} sudah lengkap (${checkBefore.total_questions} soal, 27 indikator × 3 soal).`
    );
    return { moduleId: mod.id, validation: checkBefore };
  }

  // 2. Ambil 27 indikator Level 1
  const l1Indicators = await db
    .select({
      indicator_id: competencyIndicators.id,
      nomor_indikator: competencyIndicators.nomor_indikator,
      deskripsi_indikator: competencyIndicators.deskripsi_indikator,
      competency_id: competencyLevels.competency_id,
      comp_kode: competencies.kode,
      comp_nama: competencies.nama,
    })
    .from(competencyIndicators)
    .innerJoin(
      competencyLevels,
      eq(competencyIndicators.competency_level_id, competencyLevels.id)
    )
    .innerJoin(competencies, eq(competencyLevels.competency_id, competencies.id))
    .where(eq(competencyLevels.level, 1))
    .orderBy(asc(competencies.kode), asc(competencyIndicators.nomor_indikator));

  if (l1Indicators.length !== 27) {
    throw new Error(
      `Diharapkan 27 indikator Level 1, ditemukan ${l1Indicators.length}. Jalankan seed.ts terlebih dahulu.`
    );
  }

  // 3. Hitung soal yang sudah ada di modul per indicator_id
  const existingPivot = await db
    .select({
      question_id: questions.id,
      indicator_id: questions.indicator_id,
    })
    .from(testModuleQuestions)
    .innerJoin(questions, eq(testModuleQuestions.question_id, questions.id))
    .where(eq(testModuleQuestions.test_module_id, mod.id));

  const countByInd = new Map<number, number>();
  for (const r of existingPivot) {
    if (r.indicator_id) {
      countByInd.set(r.indicator_id, (countByInd.get(r.indicator_id) || 0) + 1);
    }
  }

  let nomorUrut = existingPivot.length + 1;
  let insertedCount = 0;

  for (const ind of l1Indicators) {
    const existingCount = countByInd.get(ind.indicator_id) || 0;
    for (let qIdx = existingCount; qIdx < 3; qIdx++) {
      const konteks = KONTEKS_SITUASI[qIdx % KONTEKS_SITUASI.length]!;
      const kodeSoal = `SJT-L1-${ind.comp_kode.replace("KOMP-", "")}-${ind.nomor_indikator}-${qIdx + 1}`;
      const skenario = `[${ind.comp_nama} · Indikator ${ind.nomor_indikator}] ${konteks}: "${ind.deskripsi_indikator}". Langkah paling tepat yang sebaiknya Anda lakukan adalah...`;

      const [qIns] = await db.insert(questions).values({
        test_module_id: mod.id,
        competency_id: ind.competency_id,
        indicator_id: ind.indicator_id,
        jenis_tes: "MANAJERIAL",
        tipe_soal: "SJT",
        kode_soal: kodeSoal,
        skenario_kasus: skenario,
        target_level: 1,
      });
      const questionId = Number(qIns.insertId);

      await db.insert(questionOptions).values([
        {
          question_id: questionId,
          label: "A",
          teks_opsi: `Menerapkan secara konsisten dan proaktif prinsip "${ind.deskripsi_indikator}" sesuai prosedur yang berlaku.`,
          bobot_nilai: 4,
          is_correct: false,
        },
        {
          question_id: questionId,
          label: "B",
          teks_opsi:
            "Melaksanakan tugas sesuai arahan atasan langsung sambil berupaya menjaga standar kerja tim.",
          bobot_nilai: 3,
          is_correct: false,
        },
        {
          question_id: questionId,
          label: "C",
          teks_opsi:
            "Menunggu instruksi lebih lanjut dari rekan kerja agar tidak mengambil risiko keliru.",
          bobot_nilai: 2,
          is_correct: false,
        },
        {
          question_id: questionId,
          label: "D",
          teks_opsi:
            "Mengabaikan prosedur tersebut karena dianggap memperlambat penyelesaian pekerjaan.",
          bobot_nilai: 1,
          is_correct: false,
        },
      ]);

      await db.insert(testModuleQuestions).values({
        test_module_id: mod.id,
        question_id: questionId,
        nomor_urut: nomorUrut++,
      });

      insertedCount++;
    }
  }

  const validation = await NormService.validateSjtModuleCompleteness(mod.id);
  console.log(
    `✅ Berhasil menambahkan ${insertedCount} soal. Total di modul: ${validation.total_questions}/${validation.expected_questions} (valid=${validation.valid})`
  );

  return { moduleId: mod.id, validation };
}

if (import.meta.main) {
  seedSjtLevel1Package()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("❌ Gagal seeding 81 soal SJT Level 1:", err);
      process.exit(1);
    });
}
