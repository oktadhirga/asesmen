import { db } from "../../db/connection";
import { testModules, testModuleQuestions, questions, questionOptions } from "../../db/schema";
import { eq, and, sql, SQL, asc } from "drizzle-orm";

export interface CreateTestModuleData {
  kode: string;
  nama: string;
  jenis_tes: "MANAJERIAL" | "POTENSI" | "TEKNIS" | "MANAJERIAL_L1" | "MANAJERIAL_L2";
  target_level?: number | null;
  deskripsi?: string | null;
  durasi_menit_default?: number;
}

export interface UpdateTestModuleData {
  nama?: string;
  jenis_tes?: "MANAJERIAL" | "POTENSI" | "TEKNIS" | "MANAJERIAL_L1" | "MANAJERIAL_L2";
  target_level?: number | null;
  deskripsi?: string | null;
  durasi_menit_default?: number;
}

export class TestModulesService {
  static async listModules(params: { jenis_tes?: string; target_level?: number } = {}) {
    const conditions: SQL[] = [];

    if (params.jenis_tes) {
      conditions.push(eq(testModules.jenis_tes, params.jenis_tes as any));
    }

    if (params.target_level) {
      conditions.push(eq(testModules.target_level, Number(params.target_level)));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    return await db
      .select()
      .from(testModules)
      .where(whereClause)
      .orderBy(sql`${testModules.id} ASC`);
  }

  static async getModuleById(id: number) {
    const [found] = await db
      .select()
      .from(testModules)
      .where(eq(testModules.id, id))
      .limit(1);

    return found || null;
  }

  static async createModule(data: CreateTestModuleData) {
    const [res] = await db.insert(testModules).values({
      kode: data.kode.trim().toUpperCase(),
      nama: data.nama.trim(),
      jenis_tes: data.jenis_tes,
      target_level: data.target_level || null,
      deskripsi: data.deskripsi || null,
      durasi_menit_default: data.durasi_menit_default || 60,
    });

    return await this.getModuleById(Number(res.insertId));
  }

  static async updateModule(id: number, data: UpdateTestModuleData) {
    const existing = await this.getModuleById(id);
    if (!existing) return null;

    const payload: Record<string, any> = {};
    if (data.nama !== undefined) payload.nama = data.nama.trim();
    if (data.jenis_tes !== undefined) payload.jenis_tes = data.jenis_tes;
    if (data.target_level !== undefined) payload.target_level = data.target_level;
    if (data.deskripsi !== undefined) payload.deskripsi = data.deskripsi;
    if (data.durasi_menit_default !== undefined)
      payload.durasi_menit_default = data.durasi_menit_default;

    if (Object.keys(payload).length > 0) {
      await db.update(testModules).set(payload).where(eq(testModules.id, id));
    }

    return await this.getModuleById(id);
  }

  static async deleteModule(id: number) {
    const existing = await this.getModuleById(id);
    if (!existing) return false;

    await db.delete(testModules).where(eq(testModules.id, id));
    return true;
  }

  // --- M:N Pivot: Manajemen Soal di dalam Modul ---

  static async getModuleQuestions(moduleId: number) {
    const list = await db
      .select({
        pivot_id: testModuleQuestions.id,
        nomor_urut: testModuleQuestions.nomor_urut,
        id: questions.id,
        competency_id: questions.competency_id,
        jenis_tes: questions.jenis_tes,
        tipe_soal: questions.tipe_soal,
        kategori_potensi: questions.kategori_potensi,
        rumpun_teknis: questions.rumpun_teknis,
        kode_soal: questions.kode_soal,
        skenario_kasus: questions.skenario_kasus,
        target_level: questions.target_level,
        created_at: questions.created_at,
      })
      .from(testModuleQuestions)
      .innerJoin(questions, eq(testModuleQuestions.question_id, questions.id))
      .where(eq(testModuleQuestions.test_module_id, moduleId))
      .orderBy(asc(testModuleQuestions.nomor_urut), asc(testModuleQuestions.id));

    return list;
  }

  static async assignQuestionsToModule(moduleId: number, questionIds: number[]) {
    const existing = await this.getModuleById(moduleId);
    if (!existing) throw new Error("Modul tes tidak ditemukan");

    // Ambil max nomor_urut yang ada saat ini
    const current = await db
      .select({
        question_id: testModuleQuestions.question_id,
        nomor_urut: testModuleQuestions.nomor_urut,
      })
      .from(testModuleQuestions)
      .where(eq(testModuleQuestions.test_module_id, moduleId));

    const existingQIdSet = new Set(current.map((c) => c.question_id));
    let nextNo = current.reduce((max, c) => Math.max(max, c.nomor_urut), 0) + 1;

    for (const qId of questionIds) {
      if (!existingQIdSet.has(qId)) {
        await db.insert(testModuleQuestions).values({
          test_module_id: moduleId,
          question_id: qId,
          nomor_urut: nextNo++,
        });
        existingQIdSet.add(qId);
      }
    }

    return true;
  }

  static async removeQuestionFromModule(moduleId: number, questionId: number) {
    await db
      .delete(testModuleQuestions)
      .where(
        and(
          eq(testModuleQuestions.test_module_id, moduleId),
          eq(testModuleQuestions.question_id, questionId)
        )
      );
    return true;
  }

  static async reorderModuleQuestions(
    moduleId: number,
    orders: { question_id: number; nomor_urut: number }[]
  ) {
    for (const item of orders) {
      await db
        .update(testModuleQuestions)
        .set({ nomor_urut: item.nomor_urut })
        .where(
          and(
            eq(testModuleQuestions.test_module_id, moduleId),
            eq(testModuleQuestions.question_id, item.question_id)
          )
        );
    }
    return true;
  }
}
