import { db } from "../../db/connection";
import { testModules } from "../../db/schema";
import { eq, and, sql, SQL } from "drizzle-orm";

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
}
