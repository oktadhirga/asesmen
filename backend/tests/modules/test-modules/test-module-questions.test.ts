import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { Elysia } from "elysia";
import { testModulesRoute } from "../../../src/modules/test-modules/test-modules.route";
import { questionsRoute } from "../../../src/modules/questions/questions.route";
import { examsRoute } from "../../../src/modules/exams/exams.route";
import { sessionsRoute } from "../../../src/modules/sessions/sessions.route";
import { authRoute } from "../../../src/modules/auth/auth.route";
import { db } from "../../../src/db/connection";
import {
  testModules,
  questions,
  questionOptions,
  testModuleQuestions,
  assessmentSessions,
  sessionParticipants,
  sessionSubTests,
  participantSubTests,
  participantAnswers,
  users,
} from "../../../src/db/schema";
import { eq, and, inArray, like } from "drizzle-orm";
import { seedDatabase } from "../../../src/db/seed";

describe("TDD Modul Questions M:N Pivot (Perakitan Bank Soal ke Modul)", () => {
  let app: any;
  let adminToken: string;
  let pesertaToken: string;
  let pesertaUser: any;
  let testModId: number;
  let q1Id: number;
  let q2Id: number;
  let opt2Id: number;
  let createdSessionId: number | null = null;
  const testSessionKode = `SESI-MOD-${Date.now()}`;

  async function cleanupTestData() {
    // 1. Bersihkan session participants & answers
    const testSessions = await db
      .select({ id: assessmentSessions.id })
      .from(assessmentSessions)
      .where(like(assessmentSessions.kode_sesi, "SESI-MOD-%"));

    for (const sess of testSessions) {
      const parts = await db
        .select({ id: sessionParticipants.id })
        .from(sessionParticipants)
        .where(eq(sessionParticipants.session_id, sess.id));

      for (const p of parts) {
        await db
          .delete(participantAnswers)
          .where(eq(participantAnswers.session_participant_id, p.id));
        await db
          .delete(participantSubTests)
          .where(eq(participantSubTests.session_participant_id, p.id));
      }

      await db
        .delete(sessionParticipants)
        .where(eq(sessionParticipants.session_id, sess.id));
      await db
        .delete(sessionSubTests)
        .where(eq(sessionSubTests.session_id, sess.id));
      await db
        .delete(assessmentSessions)
        .where(eq(assessmentSessions.id, sess.id));
    }

    // 2. Bersihkan test questions & options
    const dummyQs = await db
      .select({ id: questions.id })
      .from(questions)
      .where(like(questions.kode_soal, "TDD-POOL-%"));

    for (const q of dummyQs) {
      await db
        .delete(testModuleQuestions)
        .where(eq(testModuleQuestions.question_id, q.id));
      await db
        .delete(questionOptions)
        .where(eq(questionOptions.question_id, q.id));
      await db
        .delete(questions)
        .where(eq(questions.id, q.id));
    }
  }

  beforeAll(async () => {
    await cleanupTestData();
    await seedDatabase();

    app = new Elysia({ prefix: "/api" })
      .use(authRoute)
      .use(testModulesRoute)
      .use(questionsRoute)
      .use(examsRoute)
      .use(sessionsRoute);

    // Login sebagai Admin
    const loginRes = await app.handle(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nip: "198501012010011001",
          password: "password123",
        }),
      })
    );
    const loginJson = (await loginRes.json()) as any;
    adminToken = loginJson.data?.token || loginJson.token;

    // Login sebagai Peserta
    const [pUser] = await db
      .select()
      .from(users)
      .where(eq(users.nip, "199505122020121002"))
      .limit(1);
    pesertaUser = pUser;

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
    const pLoginJson = (await pesertaLoginRes.json()) as any;
    pesertaToken = pLoginJson.data?.token || pLoginJson.token;

    // Ambil salah satu modul tes (MOD-POT-01)
    const [mod] = await db
      .select()
      .from(testModules)
      .where(eq(testModules.kode, "MOD-POT-01"))
      .limit(1);
    testModId = mod!.id;

    // Buat 2 soal uji mandiri di Bank Soal dengan 4 opsi lengkap agar memenuhi invariant
    const [resQ1] = await db.insert(questions).values({
      jenis_tes: "POTENSI",
      tipe_soal: "MULTIPLE_CHOICE",
      kode_soal: "TDD-POOL-01",
      skenario_kasus: "Studi kasus nalar logika A",
    });
    q1Id = Number(resQ1.insertId);

    for (let i = 1; i <= 4; i++) {
      await db.insert(questionOptions).values({
        question_id: q1Id,
        label: ["A", "B", "C", "D"][i - 1]!,
        teks_opsi: `Pilihan Q1 ${i}`,
        bobot_nilai: i,
        is_correct: i === 4,
      });
    }

    const [resQ2] = await db.insert(questions).values({
      jenis_tes: "POTENSI",
      tipe_soal: "FORCED_CHOICE",
      kode_soal: "TDD-POOL-02",
      skenario_kasus: "Studi kasus gaya kerja B",
    });
    q2Id = Number(resQ2.insertId);

    // Tambah 4 opsi untuk Q2
    for (let i = 1; i <= 4; i++) {
      const [resOpt] = await db.insert(questionOptions).values({
        question_id: q2Id,
        label: ["A", "B", "C", "D"][i - 1]!,
        teks_opsi: `Pilihan Q2 ${i}`,
        bobot_nilai: i,
        is_correct: i === 4,
      });
      if (i === 4) opt2Id = Number(resOpt.insertId);
    }
  });

  afterAll(async () => {
    await cleanupTestData();
  });

  it("POST /api/test-modules/:id/questions harus berhasil merangkai (assign) soal dari pool ke modul", async () => {
    const res = await app.handle(
      new Request(`http://localhost/api/test-modules/${testModId}/questions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          question_ids: [q1Id, q2Id],
        }),
      })
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as any;
    expect(json.success).toBe(true);
    expect(json.message).toContain("berhasil");

    // Verifikasi di database pivot
    const pivots = await db
      .select()
      .from(testModuleQuestions)
      .where(eq(testModuleQuestions.test_module_id, testModId));
    
    const assignedQIds = pivots.map((p) => p.question_id);
    expect(assignedQIds).toContain(q1Id);
    expect(assignedQIds).toContain(q2Id);
  });

  it("GET /api/test-modules/:id/questions harus mengembalikan daftar butir soal dalam modul", async () => {
    const res = await app.handle(
      new Request(`http://localhost/api/test-modules/${testModId}/questions`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${adminToken}`,
        },
      })
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as any;
    expect(json.success).toBe(true);
    expect(Array.isArray(json.data)).toBe(true);
    
    const foundQ1 = json.data.find((item: any) => item.id === q1Id);
    expect(foundQ1).toBeDefined();
    expect(foundQ1.kode_soal).toBe("TDD-POOL-01");
    expect(foundQ1.nomor_urut).toBeDefined();
  });

  it("DELETE /api/test-modules/:id/questions/:questionId harus melepas soal dari modul tanpa menghapus dari bank soal", async () => {
    const res = await app.handle(
      new Request(
        `http://localhost/api/test-modules/${testModId}/questions/${q1Id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${adminToken}`,
          },
        }
      )
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as any;
    expect(json.success).toBe(true);

    // Pivot harus terhapus
    const [pivot] = await db
      .select()
      .from(testModuleQuestions)
      .where(
        and(
          eq(testModuleQuestions.test_module_id, testModId),
          eq(testModuleQuestions.question_id, q1Id)
        )
      )
      .limit(1);
    expect(pivot).toBeUndefined();

    // Master soal di questions HARUS TETAP ADA (Bank Soal terlindungi)
    const [masterQ] = await db
      .select()
      .from(questions)
      .where(eq(questions.id, q1Id))
      .limit(1);
    expect(masterQ).toBeDefined();
  });

  it("Ujian Multi-SubTest: peserta menerima soal spesifik modul sub-tes aktif dan autosave mencatat session_sub_test_id", async () => {
    // 1. Buat sesi asesmen dengan sub-tes menggunakan testModId (MOD-POT-01)
    const now = new Date();
    const createSessRes = await app.handle(
      new Request("http://localhost/api/sessions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          kode_sesi: testSessionKode,
          judul: "Uji Coba Pengambilan Soal per Modul",
          waktu_mulai: now.toISOString(),
          waktu_selesai: new Date(now.getTime() + 7200000).toISOString(),
          tujuan_asesmen: "PEMETAAN_DALAM_JABATAN",
          sub_tests: [
            {
              jenis_tes: "POTENSI",
              test_module_id: testModId,
              durasi_menit: 30,
              urutan: 1,
            },
          ],
        }),
      })
    );
    expect(createSessRes.status).toBe(201);
    const createJson = (await createSessRes.json()) as any;
    const sessionId = createJson.data.id;
    createdSessionId = sessionId;
    const subTestId = createJson.data.sub_tests[0].id;

    // Aktifkan sesi dan daftarkan peserta
    await app.handle(
      new Request(`http://localhost/api/sessions/${sessionId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: "BERJALAN" }),
      })
    );

    const addPartRes = await app.handle(
      new Request(`http://localhost/api/sessions/${sessionId}/participants`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ user_ids: [pesertaUser.id] }),
      })
    );
    expect(addPartRes.status).toBe(201);
    const addPartJson = (await addPartRes.json()) as any;
    const participantId = addPartJson.data[0].id;

    // 2. Peserta mulai ujian (startExam)
    const startRes = await app.handle(
      new Request("http://localhost/api/exams/start", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pesertaToken}`,
        },
        body: JSON.stringify({
          session_id: sessionId,
          token_akses: createJson.data.token_sesi,
        }),
      })
    );
    expect(startRes.status).toBe(200);

    // 3. Peserta meminta daftar butir soal ujian
    const examQRes = await app.handle(
      new Request(`http://localhost/api/exams/${participantId}/questions`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${pesertaToken}`,
        },
      })
    );
    expect(examQRes.status).toBe(200);
    const examQJson = (await examQRes.json()) as any;
    expect(examQJson.success).toBe(true);
    // Soal yang diambil harus memuat q2Id yang terhubung ke testModId
    const foundQ2 = examQJson.data.find((item: any) => item.id === q2Id);
    expect(foundQ2).toBeDefined();
    expect(foundQ2.sub_test_id).toBe(subTestId);

    // 4. Peserta menjawab soal q2Id
    const ansRes = await app.handle(
      new Request(`http://localhost/api/exams/${participantId}/answers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pesertaToken}`,
        },
        body: JSON.stringify({
          question_id: q2Id,
          selected_option_id: opt2Id,
          is_ragu: false,
        }),
      })
    );
    expect(ansRes.status).toBe(200);

    // Verifikasi jawaban tersimpan dengan session_sub_test_id yang tepat
    const [ansRecord] = await db
      .select()
      .from(participantAnswers)
      .where(
        and(
          eq(participantAnswers.session_participant_id, participantId),
          eq(participantAnswers.question_id, q2Id)
        )
      )
      .limit(1);
    expect(ansRecord).toBeDefined();
    expect(ansRecord!.session_sub_test_id).toBe(subTestId);
  });
});
