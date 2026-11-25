import { db } from "../../db/connection";
import { questions, questionOptions, competencies } from "../../db/schema";
import { eq, or, like, sql, and, SQL, inArray } from "drizzle-orm";

export interface QuestionOptionInput {
  label: string;
  teks_opsi: string;
  bobot_nilai?: number;
  is_correct?: boolean;
}

export interface CreateQuestionData {
  test_module_id?: number | null;
  competency_id?: number | null;
  jenis_tes?: "MANAJERIAL_L1" | "MANAJERIAL_L2" | "POTENSI" | "TEKNIS";
  tipe_soal?: "SJT" | "MULTIPLE_CHOICE" | "LIKERT" | "FORCED_CHOICE";
  kategori_potensi?: string | null;
  rumpun_teknis?: string | null;
  kode_soal?: string | null;
  skenario_kasus: string;
  target_level?: number;
  options: QuestionOptionInput[];
}

export interface UpdateQuestionData {
  test_module_id?: number | null;
  competency_id?: number | null;
  jenis_tes?: "MANAJERIAL_L1" | "MANAJERIAL_L2" | "POTENSI" | "TEKNIS";
  tipe_soal?: "SJT" | "MULTIPLE_CHOICE" | "LIKERT" | "FORCED_CHOICE";
  kategori_potensi?: string | null;
  rumpun_teknis?: string | null;
  kode_soal?: string | null;
  skenario_kasus?: string;
  target_level?: number;
  options?: QuestionOptionInput[];
}

export interface ListQuestionsParams {
  page?: number;
  limit?: number;
  test_module_id?: number;
  competency_id?: number;
  jenis_tes?: string;
  tipe_soal?: string;
  kategori_potensi?: string;
  rumpun_teknis?: string;
  target_level?: number;
  search?: string;
}

export class QuestionsService {
  /**
   * Validasi aturan opsi soal berdasarkan tipe soal:
   * - SJT: tepat 4 opsi berbobot unik 1, 2, 3, dan 4.
   * - MULTIPLE_CHOICE: minimal 2 opsi, tepat 1 kunci jawaban benar (is_correct = true).
   * - FORCED_CHOICE: tepat 2 opsi (A dan B).
   * - LIKERT: minimal 2 opsi skala bertingkat.
   */
  static validateOptions(
    options: QuestionOptionInput[],
    tipeSoal: "SJT" | "MULTIPLE_CHOICE" | "LIKERT" | "FORCED_CHOICE" = "SJT"
  ) {
    if (!options || options.length === 0) {
      throw new Error("Pilihan jawaban wajib diisi.");
    }

    if (tipeSoal === "SJT") {
      if (options.length !== 4) {
        throw new Error("Setiap soal SJT harus memiliki tepat 4 opsi pilihan jawaban.");
      }

      const weights = options
        .map((o) => Number(o.bobot_nilai))
        .sort((a, b) => a - b);

      if (
        weights[0] !== 1 ||
        weights[1] !== 2 ||
        weights[2] !== 3 ||
        weights[3] !== 4
      ) {
        throw new Error(
          "Setiap soal SJT harus memiliki tepat 4 opsi dengan bobot nilai unik 1, 2, 3, dan 4"
        );
      }
    } else if (tipeSoal === "MULTIPLE_CHOICE") {
      if (options.length < 2) {
        throw new Error("Pilihan ganda harus memiliki minimal 2 opsi jawaban.");
      }

      const correctCount = options.filter((o) => o.is_correct === true).length;
      if (correctCount !== 1) {
        throw new Error(
          "Pilihan ganda harus memiliki tepat satu kunci jawaban yang benar (is_correct = true)."
        );
      }
    } else if (tipeSoal === "FORCED_CHOICE") {
      if (options.length !== 2) {
        throw new Error(
          "Soal Forced Choice harus memiliki tepat 2 opsi pilihan (A dan B)."
        );
      }
    } else if (tipeSoal === "LIKERT") {
      if (options.length < 2) {
        throw new Error("Soal Skala Likert harus memiliki minimal 2 opsi pilihan.");
      }
    }
  }

  /**
   * Mengambil daftar soal dengan filter, pencarian, dan paginasi
   */
  static async listQuestions(params: ListQuestionsParams = {}) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(params.limit) || 10));
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [];

    if (params.test_module_id) {
      conditions.push(eq(questions.test_module_id, Number(params.test_module_id)));
    }

    if (params.competency_id) {
      conditions.push(eq(questions.competency_id, Number(params.competency_id)));
    }

    if (params.jenis_tes) {
      conditions.push(eq(questions.jenis_tes, params.jenis_tes as any));
    }

    if (params.tipe_soal) {
      conditions.push(eq(questions.tipe_soal, params.tipe_soal as any));
    }

    if (params.kategori_potensi) {
      conditions.push(eq(questions.kategori_potensi, params.kategori_potensi));
    }

    if (params.rumpun_teknis && params.rumpun_teknis.trim() !== "") {
      conditions.push(
        like(questions.rumpun_teknis, `%${params.rumpun_teknis.trim()}%`)
      );
    }

    if (params.target_level) {
      conditions.push(eq(questions.target_level, Number(params.target_level)));
    }

    if (params.search && params.search.trim() !== "") {
      const term = `%${params.search.trim()}%`;
      conditions.push(
        or(like(questions.skenario_kasus, term), like(questions.kode_soal, term))!
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // 1. Hitung total records
    const [totalResult] = await db
      .select({ count: sql<number>`count(*)` })
      .from(questions)
      .where(whereClause);

    const total = Number(totalResult?.count || 0);

    // 2. Ambil soal
    const questionRows = await db
      .select({
        id: questions.id,
        test_module_id: questions.test_module_id,
        competency_id: questions.competency_id,
        jenis_tes: questions.jenis_tes,
        tipe_soal: questions.tipe_soal,
        kategori_potensi: questions.kategori_potensi,
        rumpun_teknis: questions.rumpun_teknis,
        kode_soal: questions.kode_soal,
        skenario_kasus: questions.skenario_kasus,
        target_level: questions.target_level,
        created_at: questions.created_at,
        competency: {
          id: competencies.id,
          kode: competencies.kode,
          nama: competencies.nama,
          kategori: competencies.kategori,
        },
      })
      .from(questions)
      .leftJoin(competencies, eq(questions.competency_id, competencies.id))
      .where(whereClause)
      .limit(limit)
      .offset(offset)
      .orderBy(sql`${questions.id} DESC`);

    // 3. Ambil opsi untuk soal yang ditemukan
    if (questionRows.length === 0) {
      return {
        data: [],
        pagination: { total, page, limit, totalPages: 1 },
      };
    }

    const questionIds = questionRows.map((q) => q.id);
    const allOptions = await db
      .select()
      .from(questionOptions)
      .where(inArray(questionOptions.question_id, questionIds))
      .orderBy(sql`${questionOptions.label} ASC`);

    const optionsMap = new Map<number, typeof allOptions>();
    for (const opt of allOptions) {
      if (!opt.question_id) continue;
      if (!optionsMap.has(opt.question_id)) {
        optionsMap.set(opt.question_id, []);
      }
      optionsMap.get(opt.question_id)!.push(opt);
    }

    const dataWithOption = questionRows.map((q) => ({
      ...q,
      options: optionsMap.get(q.id) || [],
    }));

    return {
      data: dataWithOption,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Mengambil detail satu soal beserta opsi jawabannya
   */
  static async getQuestionById(id: number) {
    const questionRows = await db
      .select({
        id: questions.id,
        test_module_id: questions.test_module_id,
        competency_id: questions.competency_id,
        jenis_tes: questions.jenis_tes,
        tipe_soal: questions.tipe_soal,
        kategori_potensi: questions.kategori_potensi,
        rumpun_teknis: questions.rumpun_teknis,
        kode_soal: questions.kode_soal,
        skenario_kasus: questions.skenario_kasus,
        target_level: questions.target_level,
        created_at: questions.created_at,
        competency: {
          id: competencies.id,
          kode: competencies.kode,
          nama: competencies.nama,
          kategori: competencies.kategori,
        },
      })
      .from(questions)
      .leftJoin(competencies, eq(questions.competency_id, competencies.id))
      .where(eq(questions.id, id))
      .limit(1);

    if (questionRows.length === 0) {
      return null;
    }

    const question = questionRows[0]!;

    const options = await db
      .select()
      .from(questionOptions)
      .where(eq(questionOptions.question_id, id))
      .orderBy(sql`${questionOptions.label} ASC`);

    return {
      ...question,
      options,
    };
  }

  /**
   * Membuat soal baru beserta opsi jawaban
   */
  static async createQuestion(data: CreateQuestionData) {
    const tipeSoal = data.tipe_soal || "SJT";
    this.validateOptions(data.options, tipeSoal);

    let jenisTes = data.jenis_tes || "MANAJERIAL_L1";
    let targetLevel = data.target_level || 1;

    // Sinkronisasi 1:1 Level Kompetensi Manajerial & Soskul
    if (jenisTes === "MANAJERIAL_L1") {
      targetLevel = 1;
    } else if (jenisTes === "MANAJERIAL_L2") {
      targetLevel = 2;
    } else if (targetLevel === 2 && !data.jenis_tes) {
      jenisTes = "MANAJERIAL_L2";
    } else if (targetLevel === 1 && !data.jenis_tes) {
      jenisTes = "MANAJERIAL_L1";
    }

    const [insertResult] = await db.insert(questions).values({
      test_module_id: data.test_module_id || null,
      competency_id: data.competency_id || null,
      jenis_tes: jenisTes,
      tipe_soal: tipeSoal,
      kategori_potensi: data.kategori_potensi || null,
      rumpun_teknis: data.rumpun_teknis || null,
      kode_soal: data.kode_soal || null,
      skenario_kasus: data.skenario_kasus.trim(),
      target_level: targetLevel,
    });

    const questionId = Number(insertResult.insertId);

    // Insert opsi jawaban
    for (const opt of data.options) {
      await db.insert(questionOptions).values({
        question_id: questionId,
        label: opt.label.trim().toUpperCase(),
        teks_opsi: opt.teks_opsi.trim(),
        bobot_nilai: Number(opt.bobot_nilai || 0),
        is_correct: opt.is_correct ?? false,
      });
    }

    return await this.getQuestionById(questionId);
  }

  /**
   * Memperbarui soal dan/atau opsi jawaban
   */
  static async updateQuestion(id: number, data: UpdateQuestionData) {
    const existing = await this.getQuestionById(id);
    if (!existing) {
      return null;
    }

    const effectiveTipeSoal = data.tipe_soal || existing.tipe_soal;

    const updatePayload: Record<string, any> = {};
    if (data.test_module_id !== undefined)
      updatePayload.test_module_id = data.test_module_id;
    if (data.competency_id !== undefined)
      updatePayload.competency_id = data.competency_id;
    if (data.jenis_tes !== undefined) updatePayload.jenis_tes = data.jenis_tes;
    if (data.tipe_soal !== undefined) updatePayload.tipe_soal = data.tipe_soal;
    if (data.kategori_potensi !== undefined)
      updatePayload.kategori_potensi = data.kategori_potensi;
    if (data.rumpun_teknis !== undefined)
      updatePayload.rumpun_teknis = data.rumpun_teknis;
    if (data.kode_soal !== undefined) updatePayload.kode_soal = data.kode_soal;
    if (data.skenario_kasus !== undefined)
      updatePayload.skenario_kasus = data.skenario_kasus.trim();
    if (data.target_level !== undefined)
      updatePayload.target_level = data.target_level;

    // Sinkronisasi 1:1 Level Kompetensi Manajerial & Soskul
    if (updatePayload.jenis_tes === "MANAJERIAL_L1") {
      updatePayload.target_level = 1;
    } else if (updatePayload.jenis_tes === "MANAJERIAL_L2") {
      updatePayload.target_level = 2;
    } else if (updatePayload.target_level === 1 && (!updatePayload.jenis_tes || updatePayload.jenis_tes.startsWith("MANAJERIAL"))) {
      updatePayload.jenis_tes = "MANAJERIAL_L1";
    } else if (updatePayload.target_level === 2 && (!updatePayload.jenis_tes || updatePayload.jenis_tes.startsWith("MANAJERIAL"))) {
      updatePayload.jenis_tes = "MANAJERIAL_L2";
    }

    if (Object.keys(updatePayload).length > 0) {
      await db.update(questions).set(updatePayload).where(eq(questions.id, id));
    }

    // Jika ada pembaruan opsi
    if (data.options) {
      this.validateOptions(data.options, effectiveTipeSoal as any);

      // Hapus opsi lama dan masukkan opsi baru
      await db
        .delete(questionOptions)
        .where(eq(questionOptions.question_id, id));

      for (const opt of data.options) {
        await db.insert(questionOptions).values({
          question_id: id,
          label: opt.label.trim().toUpperCase(),
          teks_opsi: opt.teks_opsi.trim(),
          bobot_nilai: Number(opt.bobot_nilai || 0),
          is_correct: opt.is_correct ?? false,
        });
      }
    }

    return await this.getQuestionById(id);
  }

  /**
   * Menghapus soal beserta semua opsi jawabannya
   */
  static async deleteQuestion(id: number): Promise<boolean> {
    const existing = await this.getQuestionById(id);
    if (!existing) {
      return false;
    }

    await db
      .delete(questionOptions)
      .where(eq(questionOptions.question_id, id));
    await db.delete(questions).where(eq(questions.id, id));

    return true;
  }
}
