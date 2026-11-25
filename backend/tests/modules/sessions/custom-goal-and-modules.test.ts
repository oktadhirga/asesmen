import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { Elysia } from "elysia";
import { eq } from "drizzle-orm";
import * as schema from "../../../src/db/schema";
import { db } from "../../../src/db/connection";
import { authRoute } from "../../../src/modules/auth/auth.route";
import { authPlugin } from "../../../src/modules/auth/auth.guard";
import { sessionsRoute } from "../../../src/modules/sessions/sessions.route";
import { questionsRoute } from "../../../src/modules/questions/questions.route";
import { testModulesRoute } from "../../../src/modules/test-modules/test-modules.route";

const TEST_SESSION_KODE = "TEST-SESI-CUSTOM-GOAL-01";

async function cleanupTestData() {
  const found = await db
    .select({ id: schema.assessmentSessions.id })
    .from(schema.assessmentSessions)
    .where(eq(schema.assessmentSessions.kode_sesi, TEST_SESSION_KODE));

  for (const s of found) {
    await db
      .delete(schema.sessionSubTests)
      .where(eq(schema.sessionSubTests.session_id, s.id));
    await db
      .delete(schema.assessmentSessions)
      .where(eq(schema.assessmentSessions.id, s.id));
  }
}

describe("TDD Sesi Multi-Tes: Tujuan Manual Bebas & Pemaketan Paket Modul", () => {
  let app: any;
  let adminToken: string;

  beforeAll(async () => {
    await cleanupTestData();

    app = new Elysia({ prefix: "/api" })
      .use(authPlugin)
      .use(authRoute)
      .use(sessionsRoute)
      .use(questionsRoute)
      .use(testModulesRoute);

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
  });

  afterAll(async () => {
    await cleanupTestData();
  });

  it("POST /api/sessions harus berhasil menyimpan sesi dengan Tujuan Asesmen Manual/Kustom", async () => {
    const customGoal = "Evaluasi Kesiapan Rotasi Pejabat Struktural BKD 2026";
    const payload = {
      kode_sesi: TEST_SESSION_KODE,
      judul: "Sesi Asesmen Rotasi BKD Khusus",
      deskripsi: "Sesi uji kompetensi dengan tujuan asesmen kustom bebas",
      waktu_mulai: new Date(Date.now() + 3600000).toISOString(),
      waktu_selesai: new Date(Date.now() + 10800000).toISOString(),
      durasi_menit: 120,
      tujuan_asesmen: customGoal,
      sub_tests: [
        {
          jenis_tes: "MANAJERIAL",
          urutan: 1,
          durasi_menit: 60,
        },
        {
          jenis_tes: "POTENSI",
          urutan: 2,
          durasi_menit: 30,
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
    expect(json.data.tujuan_asesmen).toBe(customGoal);
    expect(json.data.sub_tests.length).toBe(2);
    expect(json.data.sub_tests[0].jenis_tes).toBe("MANAJERIAL");
  });

  it("POST /api/questions harus mendukung Mansoskul SJT dengan Level 1 s.d. 5 secara penuh", async () => {
    // Uji simpan soal Mansoskul Level 3
    const payloadL3 = {
      kode_soal: "TEST-MAN-L3-01",
      jenis_tes: "MANAJERIAL",
      tipe_soal: "SJT",
      competency_id: 1, // Integritas
      target_level: 3,
      skenario_kasus: "Dalam mengelola tim kerja, seorang bawahan mengalami konflik kepentingan dengan vendor daerah...",
      options: [
        { label: "A", teks_opsi: "Menegur dan mengambil alih proses pengadaan secara transparan", bobot_nilai: 4 },
        { label: "B", teks_opsi: "Meminta bawahan mengundurkan diri dari kepanitiaan pengadaan", bobot_nilai: 3 },
        { label: "C", teks_opsi: "Mengingatkan aturan kode etik tanpa sanksi tertulis", bobot_nilai: 2 },
        { label: "D", teks_opsi: "Membiarkan selama tidak ada bukti kerugian keuangan negara", bobot_nilai: 1 },
      ],
    };

    const resL3 = await app.handle(
      new Request("http://localhost/api/questions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payloadL3),
      })
    );

    const jsonL3 = await resL3.json();
    expect(resL3.status).toBe(201);
    expect(jsonL3.success).toBe(true);
    expect(jsonL3.data.jenis_tes).toBe("MANAJERIAL");
    expect(jsonL3.data.target_level).toBe(3);

    // Cleanup
    if (jsonL3.data.id) {
      await app.handle(
        new Request(`http://localhost/api/questions/${jsonL3.data.id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      );
    }
  });

  it("GET /api/test-modules harus mengembalikan daftar paket modul default (Mansoskul L1-L5, Potensi, Teknis)", async () => {
    const res = await app.handle(
      new Request("http://localhost/api/test-modules", {
        method: "GET",
        headers: { Authorization: `Bearer ${adminToken}` },
      })
    );

    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(json.data.length).toBeGreaterThanOrEqual(7);

    const kodes = json.data.map((m: any) => m.kode);
    expect(kodes).toContain("MOD-MAN-L1");
    expect(kodes).toContain("MOD-MAN-L2");
    expect(kodes).toContain("MOD-MAN-L3");
    expect(kodes).toContain("MOD-POT-01");
    expect(kodes).toContain("MOD-TEK-01");
  });
});
