import { db } from "../../db/connection";
import {
  assessmentSessions,
  sessionParticipants,
  sessionSubTests,
  testModules,
  participantAnswers,
  users,
  jenjangJabatan,
} from "../../db/schema";
import { eq, and, or, like, sql, inArray, SQL, asc } from "drizzle-orm";
import { sanitizeUser } from "../auth/auth.service";

export type TujuanAsesmen =
  | "PEMETAAN_DALAM_JABATAN"
  | "PROYEKSI_JABATAN_LEBIH_TINGGI"
  | "PENDALAMAN_SUKSESOR"
  | "KENAIKAN_KELAS_JABATAN"
  | "SELEKSI_MUTASI_ANTAR_INSTANSI";

export type JenisTes =
  | "MANAJERIAL"
  | "POTENSI"
  | "TEKNIS";

export interface SubTestInput {
  test_module_id?: number;
  jenis_tes: JenisTes;
  durasi_menit: number;
  urutan?: number;
}

export interface CreateSessionData {
  judul: string;
  deskripsi?: string | null;
  kode_sesi: string;
  waktu_mulai: string | Date;
  waktu_selesai: string | Date;
  durasi_menit?: number;
  target_jenjang?: string | null;
  target_jenjang_id?: number | null;
  tujuan_asesmen?: TujuanAsesmen;
  mode_jpm?: "PROYEKSI" | "PENGISIAN_JABATAN";
  sub_tests?: SubTestInput[];
}

export interface UpdateSessionData {
  judul?: string;
  deskripsi?: string | null;
  kode_sesi?: string;
  waktu_mulai?: string | Date;
  waktu_selesai?: string | Date;
  durasi_menit?: number;
  target_jenjang?: string | null;
  target_jenjang_id?: number | null;
  tujuan_asesmen?: TujuanAsesmen;
  mode_jpm?: "PROYEKSI" | "PENGISIAN_JABATAN";
  status?: "DRAFT" | "BERJALAN" | "SELESAI";
  sub_tests?: SubTestInput[];
}

export interface ListSessionsParams {
  page?: number;
  limit?: number;
  status?: "DRAFT" | "BERJALAN" | "SELESAI";
  target_jenjang?: string;
  target_jenjang_id?: number;
  search?: string;
}

export class SessionsService {
  /**
   * Helper untuk meng-generate token sesi kolektif (format: 6 karakter alfanumerik kapital, e.g. TRG83K)
   */
  static generateTokenSesi(): string {
    const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    let token = "";
    for (let i = 0; i < 6; i++) {
      token += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return token;
  }

  /**
   * Helper resolusi jenjang_jabatan_id dari string kode, level 1-5, atau integer
   */
  static async resolveJenjangId(val: string | number | null | undefined): Promise<number | null> {
    if (!val && val !== 0) return null;
    if (typeof val === "number") return val;

    const str = String(val).trim().toUpperCase();

    // 1. Cek pola level 1-5 (e.g. "1".."5", "LEVEL_1".."LEVEL_5", "LEVEL 1".."LEVEL 5")
    const levelMatch = str.match(/^(?:LEVEL[_\s-]?)?([1-5])$/);
    if (levelMatch) {
      const lvl = parseInt(levelMatch[1]!, 10);
      const levelMap: Record<number, string> = {
        1: "PELAKSANA",
        2: "PENGAWAS",
        3: "ADMINISTRATOR",
        4: "JPT_PRATAMA",
        5: "JPT_UTAMA",
      };
      const kode = levelMap[lvl];
      if (kode) {
        const found = await db
          .select({ id: jenjangJabatan.id })
          .from(jenjangJabatan)
          .where(eq(jenjangJabatan.kode, kode))
          .limit(1);
        if (found[0]?.id) return found[0].id;
      }
    }

    // 2. Jika angka murni di atas 5 (ID spesifik tabel jenjang_jabatan)
    if (/^\d+$/.test(str)) return parseInt(str, 10);

    // 3. Cek kode legacy JPT -> JPT_PRATAMA
    if (str === "JPT") {
      const found = await db
        .select({ id: jenjangJabatan.id })
        .from(jenjangJabatan)
        .where(eq(jenjangJabatan.kode, "JPT_PRATAMA"))
        .limit(1);
      return found[0]?.id || null;
    }

    // 4. Cek kode jenjang_jabatan di DB
    const found = await db
      .select({ id: jenjangJabatan.id })
      .from(jenjangJabatan)
      .where(eq(jenjangJabatan.kode, str))
      .limit(1);
    return found[0]?.id || null;
  }

  /**
   * Helper penormaan Potensi (Stanine 1-9 & Kategori Rendah/Sedang/Tinggi)
   */
  static calculateStaninePotensi(rawScore: number, maxScore: number = 100) {
    if (maxScore <= 0) return { stanine: 1, percentage: 0, kategori: "Rendah" };
    const percentage = Math.max(0, Math.min(100, (rawScore / maxScore) * 100));
    const stanine = Math.min(9, Math.max(1, Math.round((percentage / 100) * 8 + 1)));
    let kategori = "Sedang";
    if (stanine <= 3) kategori = "Rendah";
    else if (stanine >= 7) kategori = "Tinggi";
    return { stanine, percentage, kategori };
  }

  /**
   * Helper penormaan Kompetensi Teknis (Kategori Predikat: Sangat Baik, Baik, Cukup, Kurang)
   */
  static calculatePredikatTeknis(rawScore: number, maxScore: number = 100) {
    if (maxScore <= 0) return { skor: 0, predikat: "Kurang" };
    const percentage = Math.max(0, Math.min(100, (rawScore / maxScore) * 100));
    let predikat = "Kurang";
    if (percentage >= 85) predikat = "Sangat Baik";
    else if (percentage >= 70) predikat = "Baik";
    else if (percentage >= 55) predikat = "Cukup";
    return { skor: percentage, predikat };
  }

  /**
   * Mengambil daftar sesi asesmen terpaginasi beserta jumlah peserta
   */
  static async listSessions(params: ListSessionsParams = {}) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(params.limit) || 10));
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [];

    if (params.status) {
      conditions.push(eq(assessmentSessions.status, params.status));
    }

    if (params.target_jenjang_id) {
      conditions.push(eq(assessmentSessions.target_jenjang_id, Number(params.target_jenjang_id)));
    } else if (params.target_jenjang) {
      const resolvedId = await this.resolveJenjangId(params.target_jenjang);
      if (resolvedId) {
        conditions.push(eq(assessmentSessions.target_jenjang_id, resolvedId));
      }
    }

    if (params.search && params.search.trim() !== "") {
      const term = `%${params.search.trim()}%`;
      conditions.push(
        or(
          like(assessmentSessions.judul, term),
          like(assessmentSessions.kode_sesi, term)
        )!
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // 1. Hitung total
    const [totalRes] = await db
      .select({ count: sql<number>`count(*)` })
      .from(assessmentSessions)
      .where(whereClause);
    const total = Number(totalRes?.count || 0);

    // 2. Ambil data sesi
    const sessionRows = await db
      .select({
        id: assessmentSessions.id,
        judul: assessmentSessions.judul,
        deskripsi: assessmentSessions.deskripsi,
        kode_sesi: assessmentSessions.kode_sesi,
        token_sesi: assessmentSessions.token_sesi,
        waktu_mulai: assessmentSessions.waktu_mulai,
        waktu_selesai: assessmentSessions.waktu_selesai,
        durasi_menit: assessmentSessions.durasi_menit,
        status: assessmentSessions.status,
        tujuan_asesmen: assessmentSessions.tujuan_asesmen,
        mode_jpm: assessmentSessions.mode_jpm,
        target_jenjang_id: assessmentSessions.target_jenjang_id,
        target_jenjang: jenjangJabatan.kode,
        target_jenjang_nama: jenjangJabatan.nama,
        target_level: jenjangJabatan.level_standar_umum,
      })
      .from(assessmentSessions)
      .leftJoin(jenjangJabatan, eq(assessmentSessions.target_jenjang_id, jenjangJabatan.id))
      .where(whereClause)
      .limit(limit)
      .offset(offset)
      .orderBy(sql`${assessmentSessions.id} desc`);

    // 3. Hitung jumlah peserta per sesi
    const sessionIds = sessionRows.map((s) => s.id);
    const participantCountMap = new Map<number, number>();

    if (sessionIds.length > 0) {
      const counts = await db
        .select({
          session_id: sessionParticipants.session_id,
          total_peserta: sql<number>`count(*)`,
        })
        .from(sessionParticipants)
        .where(inArray(sessionParticipants.session_id, sessionIds))
        .groupBy(sessionParticipants.session_id);

      for (const c of counts) {
        if (c.session_id) {
          participantCountMap.set(c.session_id, Number(c.total_peserta));
        }
      }
    }

    const data = sessionRows.map((s) => ({
      ...s,
      total_peserta: participantCountMap.get(s.id) || 0,
    }));

    return {
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Mengambil detail satu sesi beserta ringkasan peserta dan sub-tes
   */
  static async getSessionById(id: number) {
    const found = await db
      .select({
        id: assessmentSessions.id,
        judul: assessmentSessions.judul,
        deskripsi: assessmentSessions.deskripsi,
        kode_sesi: assessmentSessions.kode_sesi,
        token_sesi: assessmentSessions.token_sesi,
        waktu_mulai: assessmentSessions.waktu_mulai,
        waktu_selesai: assessmentSessions.waktu_selesai,
        durasi_menit: assessmentSessions.durasi_menit,
        status: assessmentSessions.status,
        tujuan_asesmen: assessmentSessions.tujuan_asesmen,
        mode_jpm: assessmentSessions.mode_jpm,
        target_jenjang_id: assessmentSessions.target_jenjang_id,
        target_jenjang: jenjangJabatan.kode,
        target_jenjang_nama: jenjangJabatan.nama,
        target_level: jenjangJabatan.level_standar_umum,
      })
      .from(assessmentSessions)
      .leftJoin(jenjangJabatan, eq(assessmentSessions.target_jenjang_id, jenjangJabatan.id))
      .where(eq(assessmentSessions.id, id))
      .limit(1);

    if (found.length === 0) {
      return null;
    }

    const session = found[0]!;
    const participants = await this.getParticipantsBySessionId(id);

    // Ambil sub-tes sesi
    const subTestRows = await db
      .select({
        id: sessionSubTests.id,
        session_id: sessionSubTests.session_id,
        test_module_id: sessionSubTests.test_module_id,
        jenis_tes: sessionSubTests.jenis_tes,
        urutan: sessionSubTests.urutan,
        durasi_menit: sessionSubTests.durasi_menit,
        nama_modul: testModules.nama,
        kode_modul: testModules.kode,
      })
      .from(sessionSubTests)
      .leftJoin(testModules, eq(sessionSubTests.test_module_id, testModules.id))
      .where(eq(sessionSubTests.session_id, id))
      .orderBy(asc(sessionSubTests.urutan));

    return {
      ...session,
      sub_tests: subTestRows,
      participants,
    };
  }

  /**
   * Membuat sesi asesmen baru (default status: DRAFT)
   */
  static async createSession(data: CreateSessionData) {
    // 1. Cek keunikan kode_sesi
    const existingCode = await db
      .select({ id: assessmentSessions.id })
      .from(assessmentSessions)
      .where(eq(assessmentSessions.kode_sesi, data.kode_sesi.trim().toUpperCase()))
      .limit(1);

    if (existingCode.length > 0) {
      throw new Error(`Kode sesi sudah terdaftar: ${data.kode_sesi}`);
    }

    // 2. Validasi waktu
    const startTime = new Date(data.waktu_mulai);
    const endTime = new Date(data.waktu_selesai);

    if (isNaN(startTime.getTime()) || isNaN(endTime.getTime())) {
      throw new Error("Format waktu mulai atau waktu selesai tidak valid.");
    }

    if (endTime.getTime() <= startTime.getTime()) {
      throw new Error("Waktu selesai harus setelah waktu mulai.");
    }

    if (data.tujuan_asesmen !== undefined && data.tujuan_asesmen.trim() === "") {
      throw new Error("Tujuan asesmen tidak boleh kosong.");
    }

    const jenjangId = await this.resolveJenjangId(
      data.target_jenjang_id ?? data.target_jenjang ?? "PELAKSANA"
    );

    const tokenSesi = this.generateTokenSesi();

    // Hitung total durasi jika ada sub-tes
    let totalDurasi = data.durasi_menit || 60;
    if (data.sub_tests && data.sub_tests.length > 0) {
      totalDurasi = data.sub_tests.reduce((acc, st) => acc + (st.durasi_menit || 0), 0) || totalDurasi;
    }

    // 3. Insert ke database
    const [inserted] = await db.insert(assessmentSessions).values({
      judul: data.judul.trim(),
      deskripsi: data.deskripsi?.trim() || null,
      kode_sesi: data.kode_sesi.trim().toUpperCase(),
      token_sesi: tokenSesi,
      waktu_mulai: startTime,
      waktu_selesai: endTime,
      durasi_menit: totalDurasi,
      target_jenjang_id: jenjangId,
      tujuan_asesmen: data.tujuan_asesmen || "PEMETAAN_DALAM_JABATAN",
      mode_jpm: data.mode_jpm || "PROYEKSI",
      status: "DRAFT",
    });

    const sessionId = Number(inserted.insertId);

    // 4. Insert sub-tes jika tersedia
    if (data.sub_tests && data.sub_tests.length > 0) {
      for (let i = 0; i < data.sub_tests.length; i++) {
        const st = data.sub_tests[i]!;
        await db.insert(sessionSubTests).values({
          session_id: sessionId,
          test_module_id: st.test_module_id || null,
          jenis_tes: st.jenis_tes,
          urutan: st.urutan ?? (i + 1),
          durasi_menit: st.durasi_menit || 60,
        });
      }
    }

    return await this.getSessionById(sessionId);
  }

  /**
   * Memperbarui informasi sesi asesmen dan siklus status
   */
  static async updateSession(id: number, data: UpdateSessionData) {
    const existing = await this.getSessionById(id);
    if (!existing) {
      return null;
    }

    // Cek duplikasi jika kode_sesi diubah
    if (data.kode_sesi && data.kode_sesi.trim().toUpperCase() !== existing.kode_sesi) {
      const duplicate = await db
        .select({ id: assessmentSessions.id })
        .from(assessmentSessions)
        .where(eq(assessmentSessions.kode_sesi, data.kode_sesi.trim().toUpperCase()))
        .limit(1);

      if (duplicate.length > 0) {
        throw new Error(`Kode sesi sudah terdaftar: ${data.kode_sesi}`);
      }
    }

    const updatePayload: Record<string, any> = {};

    if (data.judul !== undefined) updatePayload.judul = data.judul.trim();
    if (data.deskripsi !== undefined) updatePayload.deskripsi = data.deskripsi?.trim() || null;
    if (data.kode_sesi !== undefined) updatePayload.kode_sesi = data.kode_sesi.trim().toUpperCase();

    if (data.waktu_mulai !== undefined) {
      const start = new Date(data.waktu_mulai);
      if (isNaN(start.getTime())) throw new Error("Format waktu mulai tidak valid.");
      updatePayload.waktu_mulai = start;
    }

    if (data.waktu_selesai !== undefined) {
      const end = new Date(data.waktu_selesai);
      if (isNaN(end.getTime())) throw new Error("Format waktu selesai tidak valid.");
      updatePayload.waktu_selesai = end;
    }

    // Validasi rentang waktu jika keduanya diperbarui atau ada yang baru
    const finalStart = updatePayload.waktu_mulai || existing.waktu_mulai;
    const finalEnd = updatePayload.waktu_selesai || existing.waktu_selesai;
    if (new Date(finalEnd).getTime() <= new Date(finalStart).getTime()) {
      throw new Error("Waktu selesai harus setelah waktu mulai.");
    }

    if (data.durasi_menit !== undefined) {
      if (data.durasi_menit <= 0) throw new Error("Durasi sesi minimal 1 menit.");
      updatePayload.durasi_menit = data.durasi_menit;
    }

    if (data.target_jenjang_id !== undefined || data.target_jenjang !== undefined) {
      updatePayload.target_jenjang_id = await this.resolveJenjangId(
        data.target_jenjang_id ?? data.target_jenjang
      );
    }

    if (data.tujuan_asesmen !== undefined) {
      updatePayload.tujuan_asesmen = data.tujuan_asesmen;
    }

    if (data.mode_jpm !== undefined) {
      updatePayload.mode_jpm = data.mode_jpm;
    }

    if (data.status !== undefined) {
      updatePayload.status = data.status;
      if (data.status === "BERJALAN" && !existing.token_sesi) {
        updatePayload.token_sesi = this.generateTokenSesi();
      }
    }

    await db
      .update(assessmentSessions)
      .set(updatePayload)
      .where(eq(assessmentSessions.id, id));

    return await this.getSessionById(id);
  }

  /**
   * Me-refresh token sesi kolektif baru oleh Asesor (khususnya saat ujian berlangsung)
   */
  static async refreshSessionToken(sessionId: number): Promise<string> {
    const existing = await this.getSessionById(sessionId);
    if (!existing) {
      throw new Error("Sesi asesmen tidak ditemukan.");
    }
    const newToken = this.generateTokenSesi();
    await db
      .update(assessmentSessions)
      .set({ token_sesi: newToken })
      .where(eq(assessmentSessions.id, sessionId));
    return newToken;
  }

  /**
   * Menghapus sesi asesmen beserta seluruh data peserta terkait
   */
  static async deleteSession(id: number): Promise<boolean> {
    const existing = await this.getSessionById(id);
    if (!existing) {
      return false;
    }

    // 1. Ambil seluruh participant id
    const parts = await db
      .select({ id: sessionParticipants.id })
      .from(sessionParticipants)
      .where(eq(sessionParticipants.session_id, id));

    const partIds = parts.map((p) => p.id);
    if (partIds.length > 0) {
      await db
        .delete(participantAnswers)
        .where(inArray(participantAnswers.session_participant_id, partIds));
      await db
        .delete(sessionParticipants)
        .where(eq(sessionParticipants.session_id, id));
    }

    await db.delete(assessmentSessions).where(eq(assessmentSessions.id, id));
    return true;
  }

  /**
   * Mendaftarkan peserta (ASN) ke dalam sesi asesmen dan membuat token akses unik
   */
  static async addParticipants(sessionId: number, userIds: number[]) {
    const session = await this.getSessionById(sessionId);
    if (!session) {
      throw new Error("Sesi asesmen tidak ditemukan.");
    }

    const registeredResults = [];

    for (const userId of userIds) {
      // Cek apakah sudah terdaftar
      const existing = await db
        .select()
        .from(sessionParticipants)
        .where(
          and(
            eq(sessionParticipants.session_id, sessionId),
            eq(sessionParticipants.user_id, userId)
          )
        )
        .limit(1);

      if (existing.length > 0) {
        throw new Error(`Peserta dengan user_id ${userId} sudah terdaftar pada sesi ini.`);
      }

      const [res] = await db.insert(sessionParticipants).values({
        session_id: sessionId,
        user_id: userId,
        status: "TERDAFTAR",
      });

      registeredResults.push({
        id: Number(res.insertId),
        session_id: sessionId,
        user_id: userId,
        status: "TERDAFTAR",
      });
    }

    return registeredResults;
  }

  /**
   * Mengambil daftar peserta yang terdaftar pada suatu sesi
   */
  static async getParticipantsBySessionId(sessionId: number) {
    return await db
      .select({
        id: sessionParticipants.id,
        session_id: sessionParticipants.session_id,
        user_id: sessionParticipants.user_id,
        status: sessionParticipants.status,
        waktu_login: sessionParticipants.waktu_login,
        waktu_submit: sessionParticipants.waktu_submit,
        tab_switch_count: sessionParticipants.tab_switch_count,
        total_score: sessionParticipants.total_score,
        jpm_percentage: sessionParticipants.jpm_percentage,
        kategori_kelulusan: sessionParticipants.kategori_kelulusan,
        user: {
          id: users.id,
          nip: users.nip,
          nama: users.nama,
          gelar_depan: users.gelar_depan,
          gelar_belakang: users.gelar_belakang,
          email: users.email,
          jabatan: users.jabatan,
          instansi: users.instansi,
          unit_kerja: users.unit_kerja,
          jenjang_jabatan_id: users.jenjang_jabatan_id,
          jenjang_jabatan: jenjangJabatan.nama,
        },
      })
      .from(sessionParticipants)
      .innerJoin(users, eq(sessionParticipants.user_id, users.id))
      .leftJoin(jenjangJabatan, eq(users.jenjang_jabatan_id, jenjangJabatan.id))
      .where(eq(sessionParticipants.session_id, sessionId));
  }

  /**
   * Menghapus peserta tertentu dari suatu sesi asesmen
   */
  static async removeParticipant(sessionId: number, participantId: number): Promise<boolean> {
    const existing = await db
      .select()
      .from(sessionParticipants)
      .where(
        and(
          eq(sessionParticipants.id, participantId),
          eq(sessionParticipants.session_id, sessionId)
        )
      )
      .limit(1);

    if (existing.length === 0) {
      return false;
    }

    await db
      .delete(participantAnswers)
      .where(eq(participantAnswers.session_participant_id, participantId));

    await db
      .delete(sessionParticipants)
      .where(eq(sessionParticipants.id, participantId));

    return true;
  }

  /**
   * Verifikasi token akses peserta saat hendak memulai ujian
   */
  static async verifyToken(userId: number, kodeSesi: string, tokenAkses: string) {
    // 1. Cari sesi berdasarkan kode
    const [session] = await db
      .select()
      .from(assessmentSessions)
      .where(eq(assessmentSessions.kode_sesi, kodeSesi.trim().toUpperCase()))
      .limit(1);

    if (!session) {
      throw new Error("Kode sesi tidak ditemukan.");
    }

    if (session.status !== "BERJALAN") {
      throw new Error(`Sesi ujian tidak sedang aktif (Status: ${session.status}).`);
    }

    // 2. Cek apakah peserta terdaftar dalam sesi ini
    const [participant] = await db
      .select()
      .from(sessionParticipants)
      .where(
        and(
          eq(sessionParticipants.session_id, session.id),
          eq(sessionParticipants.user_id, userId)
        )
      )
      .limit(1);

    if (!participant) {
      throw new Error("Token akses tidak valid atau Anda tidak terdaftar pada sesi ini.");
    }

    // 3. Validasi token sesi kolektif
    const inputToken = tokenAkses.trim().toUpperCase();
    const expectedSessionToken = (session.token_sesi || "").trim().toUpperCase();

    if (!expectedSessionToken || inputToken !== expectedSessionToken) {
      throw new Error("Token akses tidak valid atau Anda tidak terdaftar pada sesi ini.");
    }

    if (participant.status === "SELESAI") {
      throw new Error("Anda telah menyelesaikan ujian pada sesi ini.");
    }

    return {
      session_participant_id: participant.id,
      session: {
        id: session.id,
        judul: session.judul,
        kode_sesi: session.kode_sesi,
        token_sesi: session.token_sesi,
        durasi_menit: session.durasi_menit,
      },
      participant: {
        id: participant.id,
        status: participant.status,
      },
    };
  }

  /**
   * Mengambil daftar seluruh sesi yang diikuti oleh pengguna (ASN) yang sedang login
   */
  static async getMySessions(userId: number) {
    const rows = await db
      .select({
        session_id: assessmentSessions.id,
        judul: assessmentSessions.judul,
        deskripsi: assessmentSessions.deskripsi,
        kode_sesi: assessmentSessions.kode_sesi,
        token_sesi: assessmentSessions.token_sesi,
        waktu_mulai: assessmentSessions.waktu_mulai,
        waktu_selesai: assessmentSessions.waktu_selesai,
        durasi_menit: assessmentSessions.durasi_menit,
        session_status: assessmentSessions.status,
        target_jenjang_id: assessmentSessions.target_jenjang_id,
        target_jenjang: jenjangJabatan.kode,
        target_jenjang_nama: jenjangJabatan.nama,
        target_level: jenjangJabatan.level_standar_umum,
        participant_id: sessionParticipants.id,
        participant_status: sessionParticipants.status,
        waktu_login: sessionParticipants.waktu_login,
        waktu_submit: sessionParticipants.waktu_submit,
        total_score: sessionParticipants.total_score,
        jpm_percentage: sessionParticipants.jpm_percentage,
        kategori_kelulusan: sessionParticipants.kategori_kelulusan,
        is_approved: sessionParticipants.is_approved,
        approved_at: sessionParticipants.approved_at,
      })
      .from(sessionParticipants)
      .innerJoin(
        assessmentSessions,
        eq(sessionParticipants.session_id, assessmentSessions.id)
      )
      .leftJoin(
        jenjangJabatan,
        eq(assessmentSessions.target_jenjang_id, jenjangJabatan.id)
      )
      .where(eq(sessionParticipants.user_id, userId))
      .orderBy(sql`${assessmentSessions.waktu_mulai} desc`);

    return rows.map((r) => ({
      participant_id: r.participant_id,
      session_id: r.session_id,
      judul: r.judul,
      deskripsi: r.deskripsi,
      kode_sesi: r.kode_sesi,
      waktu_mulai: r.waktu_mulai,
      waktu_selesai: r.waktu_selesai,
      durasi_menit: r.durasi_menit,
      status: r.session_status,
      status_sesi: r.session_status,
      target_jenjang: r.target_jenjang,
      target_jenjang_id: r.target_jenjang_id,
      target_jenjang_nama: r.target_jenjang_nama,
      target_level: r.target_level,
      participant_status: r.participant_status,
      status_peserta: r.participant_status,
      token_sesi: r.token_sesi,
      waktu_login: r.waktu_login,
      waktu_submit: r.waktu_submit,
      is_approved: Boolean(r.is_approved),
      approved_at: r.approved_at,
      total_score: r.is_approved ? Number(r.total_score || 0) : null,
      jpm_percentage: r.is_approved ? Number(r.jpm_percentage || 0) : null,
      kategori_kelulusan: r.is_approved ? r.kategori_kelulusan : null,
    }));
  }
}
