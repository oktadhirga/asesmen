import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { Elysia } from "elysia";
import { getTableColumns, eq, inArray } from "drizzle-orm";
import * as schema from "../../../src/db/schema";
import { db } from "../../../src/db/connection";
import { authRoute } from "../../../src/modules/auth/auth.route";
import { authPlugin } from "../../../src/modules/auth/auth.guard";
import { sessionsRoute } from "../../../src/modules/sessions/sessions.route";
import { examsRoute } from "../../../src/modules/exams/exams.route";
import { SessionsService } from "../../../src/modules/sessions/sessions.service";
import { ExamsService } from "../../../src/modules/exams/exams.service";

const TEST_CODES = ["SESI-TDD-MULTI-01", "SESI-INVALID-TUJUAN", "SESI-TDD-SEQ-01"];

async function cleanupMultiTestSessions() {
  const foundSessions = await db
    .select({ id: schema.assessmentSessions.id })
    .from(schema.assessmentSessions)
    .where(inArray(schema.assessmentSessions.kode_sesi, TEST_CODES));

  for (const s of foundSessions) {
    const parts = await db
      .select({ id: schema.sessionParticipants.id })
      .from(schema.sessionParticipants)
      .where(eq(schema.sessionParticipants.session_id, s.id));

    for (const p of parts) {
      await db.delete(schema.participantSubTests).where(eq(schema.participantSubTests.session_participant_id, p.id));
      await db.delete(schema.participantAnswers).where(eq(schema.participantAnswers.session_participant_id, p.id));
    }

    await db.delete(schema.sessionSubTests).where(eq(schema.sessionSubTests.session_id, s.id));
    await db.delete(schema.sessionParticipants).where(eq(schema.sessionParticipants.session_id, s.id));
    await db.delete(schema.assessmentSessions).where(eq(schema.assessmentSessions.id, s.id));
  }
}

describe("TDD Fitur Tujuan Asesmen & Multi-Tes Modular (Tahap Red)", () => {
  let app: any;
  let adminToken: string;
  let pesertaToken: string;
  let pesertaUser: any;

  beforeAll(async () => {
    await cleanupMultiTestSessions();

    app = new Elysia({ prefix: "/api" })
      .use(authPlugin)
      .use(authRoute)
      .use(sessionsRoute)
      .use(examsRoute);

    const adminLoginRes = await app.handle(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nip: "198501012010011001",
          password: "password123",
        }),
      })
    );
    const adminJson = (await adminLoginRes.json()) as any;
    adminToken = adminJson.token;

    // Login Peserta
    const pesertaLoginRes = await app.handle(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nip: "199505122020121002",
          password: "password123",
        }),
      })
    );
    const pesertaJson = (await pesertaLoginRes.json()) as any;
    pesertaToken = pesertaJson.token;
    pesertaUser = pesertaJson.user;
  });

  afterAll(async () => {
    await cleanupMultiTestSessions();
  });

  describe("1. Validasi Skema Database Multi-Tes", () => {
    it("tabel assessment_sessions harus memiliki kolom tujuan_asesmen", () => {
      const cols = getTableColumns(schema.assessmentSessions);
      expect(cols.tujuan_asesmen).toBeDefined();
    });

    it("tabel test_modules harus terdefinisi dengan kolom id, kode, nama, jenis_tes, durasi_menit_default", () => {
      expect((schema as any).testModules).toBeDefined();
      const cols = getTableColumns((schema as any).testModules);
      expect(cols.id).toBeDefined();
      expect(cols.kode).toBeDefined();
      expect(cols.nama).toBeDefined();
      expect(cols.jenis_tes).toBeDefined();
      expect(cols.durasi_menit_default).toBeDefined();
    });

    it("tabel session_sub_tests harus terdefinisi untuk relasi multi sub-tes dalam sesi", () => {
      expect((schema as any).sessionSubTests).toBeDefined();
      const cols = getTableColumns((schema as any).sessionSubTests);
      expect(cols.id).toBeDefined();
      expect(cols.session_id).toBeDefined();
      expect(cols.test_module_id).toBeDefined();
      expect(cols.urutan).toBeDefined();
      expect(cols.durasi_menit).toBeDefined();
    });

    it("tabel questions harus mendukung test_module_id dan tipe_soal (SJT, MULTIPLE_CHOICE, LIKERT)", () => {
      const cols = getTableColumns(schema.questions);
      expect((cols as any).test_module_id).toBeDefined();
      expect((cols as any).tipe_soal).toBeDefined();
    });

    it("tabel question_options harus mendukung kolom is_correct untuk kunci jawaban", () => {
      const cols = getTableColumns(schema.questionOptions);
      expect((cols as any).is_correct).toBeDefined();
    });

    it("tabel participant_sub_tests harus terdefinisi untuk tracking pengerjaan sekuensial dan hasil per sub-tes", () => {
      expect((schema as any).participantSubTests).toBeDefined();
      const cols = getTableColumns((schema as any).participantSubTests);
      expect(cols.id).toBeDefined();
      expect(cols.session_participant_id).toBeDefined();
      expect(cols.session_sub_test_id).toBeDefined();
      expect(cols.status).toBeDefined();
      expect(cols.skor_mentah).toBeDefined();
      expect(cols.skor_terkonversi).toBeDefined();
      expect(cols.kategori_hasil).toBeDefined();
    });
  });

  describe("2. Penormaan & Skoring Mandiri per Jenis Tes", () => {
    it("helper penormaan Potensi harus mengonversi skor mentah ke Stanine 1-9 dan kategori Rendah/Sedang/Tinggi", () => {
      // Stanine scale 1-9:
      // 1-3: Rendah, 4-6: Sedang, 7-9: Tinggi
      const normPotensi = (SessionsService as any).calculateStaninePotensi;
      expect(typeof normPotensi).toBe("function");

      const lowResult = normPotensi(25, 100); // 25% -> stanine ~ 2
      expect(lowResult.stanine).toBeLessThanOrEqual(3);
      expect(lowResult.kategori).toBe("Rendah");

      const midResult = normPotensi(55, 100); // 55% -> stanine ~ 5
      expect(midResult.stanine).toBeGreaterThanOrEqual(4);
      expect(midResult.stanine).toBeLessThanOrEqual(6);
      expect(midResult.kategori).toBe("Sedang");

      const highResult = normPotensi(88, 100); // 88% -> stanine ~ 8
      expect(highResult.stanine).toBeGreaterThanOrEqual(7);
      expect(highResult.kategori).toBe("Tinggi");
    });

    it("helper penormaan Kompetensi Teknis harus menghasilkan Kategori Predikat (Sangat Baik, Baik, Cukup, Kurang)", () => {
      const normTeknis = (SessionsService as any).calculatePredikatTeknis;
      expect(typeof normTeknis).toBe("function");

      expect(normTeknis(90, 100).predikat).toBe("Sangat Baik");
      expect(normTeknis(75, 100).predikat).toBe("Baik");
      expect(normTeknis(60, 100).predikat).toBe("Cukup");
      expect(normTeknis(40, 100).predikat).toBe("Kurang");
    });
  });

  describe("3. REST API Pembuatan Sesi dengan Tujuan Asesmen dan Multi Sub-Tes", () => {
    it("POST /api/sessions harus berhasil membuat sesi dengan tujuan_asesmen dan daftar sub_tests sekuensial", async () => {
      const payload = {
        kode_sesi: "SESI-TDD-MULTI-01",
        judul: "Asesmen Kompetensi Multi-Tes 2026",
        deskripsi: "Sesi uji dengan tujuan pemetaan dan beberapa sub-tes",
        waktu_mulai: new Date(Date.now() + 1000 * 60).toISOString(),
        waktu_selesai: new Date(Date.now() + 1000 * 60 * 180).toISOString(),
        tujuan_asesmen: "PEMETAAN_DALAM_JABATAN",
        sub_tests: [
          {
            jenis_tes: "POTENSI",
            durasi_menit: 30,
            urutan: 1,
          },
          {
            jenis_tes: "MANAJERIAL_L2",
            durasi_menit: 60,
            urutan: 2,
          },
          {
            jenis_tes: "TEKNIS",
            durasi_menit: 45,
            urutan: 3,
          },
        ],
      };

      const res = await app.handle(
        new Request("http://localhost/api/sessions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify(payload),
        })
      );

      const json = await res.json();
      expect(res.status).toBe(201);
      expect(json.success).toBe(true);
      expect(json.data.tujuan_asesmen).toBe("PEMETAAN_DALAM_JABATAN");
      expect(Array.isArray(json.data.sub_tests)).toBe(true);
      expect(json.data.sub_tests.length).toBe(3);
      expect(json.data.sub_tests[0].urutan).toBe(1);
      expect(json.data.sub_tests[0].durasi_menit).toBe(30);

      // Verifikasi GET detail sesi
      const getRes = await app.handle(
        new Request(`http://localhost/api/sessions/${json.data.id}`, {
          method: "GET",
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      );
      const getJson = await getRes.json();
      expect(getRes.status).toBe(200);
      expect(getJson.data.tujuan_asesmen).toBe("PEMETAAN_DALAM_JABATAN");
      expect(getJson.data.sub_tests.length).toBe(3);
    });

    it("harus menolak tujuan_asesmen yang kosong / tidak valid formatnya", async () => {
      const payload = {
        kode_sesi: "SESI-INVALID-TUJUAN",
        judul: "Asesmen Invalid",
        waktu_mulai: new Date().toISOString(),
        waktu_selesai: new Date(Date.now() + 3600000).toISOString(),
        tujuan_asesmen: "   ", // Blank / whitespace only
      };

      const res = await app.handle(
        new Request("http://localhost/api/sessions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify(payload),
        })
      );

      expect([400, 422]).toContain(res.status);
    });
  });

  describe("4. Alur Ujian Sekuensial Sub-Tes", () => {
    let seqSessionId: number;
    let seqToken: string;
    let participantId: number;
    let subTest1Id: number;
    let subTest2Id: number;

    beforeAll(async () => {
      // Buat sesi sekuensial dengan 2 sub-tes: Potensi (urutan 1) & Teknis (urutan 2)
      const now = new Date();
      const startTime = new Date(now.getTime() - 60000); // 1 menit lalu
      const endTime = new Date(now.getTime() + 7200000); // 2 jam lagi

      const session = await SessionsService.createSession({
        kode_sesi: "SESI-TDD-SEQ-01",
        judul: "Ujian Sekuensial Sub-Tes",
        waktu_mulai: startTime,
        waktu_selesai: endTime,
        tujuan_asesmen: "KENAIKAN_KELAS_JABATAN",
        sub_tests: [
          { jenis_tes: "POTENSI", durasi_menit: 20, urutan: 1 },
          { jenis_tes: "TEKNIS", durasi_menit: 40, urutan: 2 },
        ],
      });

      seqSessionId = session!.id;
      seqToken = session!.token_sesi!;
      subTest1Id = session!.sub_tests![0]!.id;
      subTest2Id = session!.sub_tests![1]!.id;

      // Ubah status sesi ke BERJALAN
      await SessionsService.updateSession(seqSessionId, { status: "BERJALAN" });

      // Daftarkan peserta
      const addRes = await SessionsService.addParticipants(seqSessionId, [pesertaUser.id]);
      participantId = addRes[0]!.id;
    });

    it("startExam harus menginisialisasi sub-tes sekuensial (sub-tes 1 SEDANG_MENGERJAKAN, sub-tes 2 BELUM_MULAI)", async () => {
      const res = await app.handle(
        new Request("http://localhost/api/exams/start", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${pesertaToken}`,
          },
          body: JSON.stringify({
            session_id: seqSessionId,
            token_akses: seqToken,
          }),
        })
      );

      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.sub_tests).toBeDefined();
      expect(json.data.sub_tests.length).toBe(2);
      expect(json.data.active_sub_test).toBeDefined();
      expect(json.data.active_sub_test.id).toBe(subTest1Id);
      expect(json.data.active_sub_test.status).toBe("SEDANG_MENGERJAKAN");
    });

    it("submit sub-tes 1 harus mengunci sub-tes 1 ke SELESAI dan mengaktifkan sub-tes 2 ke SEDANG_MENGERJAKAN", async () => {
      const res = await app.handle(
        new Request(`http://localhost/api/exams/${participantId}/sub-test/${subTest1Id}/submit`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${pesertaToken}`,
          },
        })
      );

      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.is_all_completed).toBe(false);
      expect(json.data.next_sub_test.id).toBe(subTest2Id);
      expect(json.data.next_sub_test.status).toBe("SEDANG_MENGERJAKAN");
    });

    it("submit sub-tes 2 (terakhir) harus menyelesaikan seluruh ujian sesi peserta", async () => {
      const res = await app.handle(
        new Request(`http://localhost/api/exams/${participantId}/sub-test/${subTest2Id}/submit`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${pesertaToken}`,
          },
        })
      );

      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.is_all_completed).toBe(true);
      expect(json.data.participant_status).toBe("SELESAI");
    });
  });
});
