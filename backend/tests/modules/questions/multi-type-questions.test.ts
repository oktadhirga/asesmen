import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { Elysia } from "elysia";
import { getTableColumns, eq, inArray } from "drizzle-orm";
import * as schema from "../../../src/db/schema";
import { db } from "../../../src/db/connection";
import { authRoute } from "../../../src/modules/auth/auth.route";
import { authPlugin } from "../../../src/modules/auth/auth.guard";
import { questionsRoute } from "../../../src/modules/questions/questions.route";
import { QuestionsService } from "../../../src/modules/questions/questions.service";

const TEST_KODE_SOAL = [
  "TEST-POT-MC-01",
  "TEST-POT-FC-01",
  "TEST-POT-LIK-01",
  "TEST-TEK-MC-01",
];

async function cleanupTestQuestions() {
  const found = await db
    .select({ id: schema.questions.id })
    .from(schema.questions)
    .where(inArray(schema.questions.kode_soal, TEST_KODE_SOAL));

  for (const q of found) {
    await db
      .delete(schema.questionOptions)
      .where(eq(schema.questionOptions.question_id, q.id));
    await db
      .delete(schema.questions)
      .where(eq(schema.questions.id, q.id));
  }
}

describe("TDD Bank Soal Multi-Tipe (Potensi MC/Likert/Forced-Choice & Teknis Rumpun)", () => {
  let app: any;
  let adminToken: string;

  beforeAll(async () => {
    await cleanupTestQuestions();

    app = new Elysia({ prefix: "/api" })
      .use(authPlugin)
      .use(authRoute)
      .use(questionsRoute);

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
    await cleanupTestQuestions();
  });

  describe("1. Validasi Aturan Soal per Tipe (validateOptions)", () => {
    it("harus memvalidasi soal SJT (tepat 4 opsi berbobot 1, 2, 3, 4)", () => {
      const validSjt = [
        { label: "A", teks_opsi: "Opsi 1", bobot_nilai: 4 },
        { label: "B", teks_opsi: "Opsi 2", bobot_nilai: 3 },
        { label: "C", teks_opsi: "Opsi 3", bobot_nilai: 2 },
        { label: "D", teks_opsi: "Opsi 4", bobot_nilai: 1 },
      ];
      expect(() => QuestionsService.validateOptions(validSjt as any, "SJT")).not.toThrow();

      const invalidSjt = [
        { label: "A", teks_opsi: "Opsi 1", bobot_nilai: 4 },
        { label: "B", teks_opsi: "Opsi 2", bobot_nilai: 4 },
      ];
      expect(() => QuestionsService.validateOptions(invalidSjt as any, "SJT")).toThrow();
    });

    it("harus memvalidasi soal MULTIPLE_CHOICE (minimal 2 opsi dan tepat 1 kunci jawaban benar)", () => {
      const validMc = [
        { label: "A", teks_opsi: "Opsi 1", is_correct: true, bobot_nilai: 1 },
        { label: "B", teks_opsi: "Opsi 2", is_correct: false, bobot_nilai: 0 },
        { label: "C", teks_opsi: "Opsi 3", is_correct: false, bobot_nilai: 0 },
        { label: "D", teks_opsi: "Opsi 4", is_correct: false, bobot_nilai: 0 },
        { label: "E", teks_opsi: "Opsi 5", is_correct: false, bobot_nilai: 0 },
      ];
      expect(() => QuestionsService.validateOptions(validMc as any, "MULTIPLE_CHOICE")).not.toThrow();

      // Tolak jika tidak ada kunci jawaban
      const noCorrect = [
        { label: "A", teks_opsi: "Opsi 1", is_correct: false },
        { label: "B", teks_opsi: "Opsi 2", is_correct: false },
      ];
      expect(() => QuestionsService.validateOptions(noCorrect as any, "MULTIPLE_CHOICE")).toThrow();

      // Tolak jika lebih dari 1 kunci jawaban
      const multiCorrect = [
        { label: "A", teks_opsi: "Opsi 1", is_correct: true },
        { label: "B", teks_opsi: "Opsi 2", is_correct: true },
      ];
      expect(() => QuestionsService.validateOptions(multiCorrect as any, "MULTIPLE_CHOICE")).toThrow();
    });

    it("harus memvalidasi soal FORCED_CHOICE (tepat 2 opsi A dan B)", () => {
      const validFc = [
        { label: "A", teks_opsi: "Saya orang yang teliti dalam bekerja", bobot_nilai: 1 },
        { label: "B", teks_opsi: "Saya cepat dalam menyelesaikan pekerjaan", bobot_nilai: 1 },
      ];
      expect(() => QuestionsService.validateOptions(validFc as any, "FORCED_CHOICE")).not.toThrow();

      const invalidFc = [
        { label: "A", teks_opsi: "Opsi 1" },
        { label: "B", teks_opsi: "Opsi 2" },
        { label: "C", teks_opsi: "Opsi 3" },
      ];
      expect(() => QuestionsService.validateOptions(invalidFc as any, "FORCED_CHOICE")).toThrow();
    });

    it("harus memvalidasi soal LIKERT (skala berbobot bertingkat)", () => {
      const validLikert = [
        { label: "A", teks_opsi: "Sangat Setuju", bobot_nilai: 5 },
        { label: "B", teks_opsi: "Setuju", bobot_nilai: 4 },
        { label: "C", teks_opsi: "Ragu-ragu", bobot_nilai: 3 },
        { label: "D", teks_opsi: "Tidak Setuju", bobot_nilai: 2 },
        { label: "E", teks_opsi: "Sangat Tidak Setuju", bobot_nilai: 1 },
      ];
      expect(() => QuestionsService.validateOptions(validLikert as any, "LIKERT")).not.toThrow();
    });
  });

  describe("2. REST API Bank Soal Multi-Tipe", () => {
    it("POST /api/questions harus berhasil menyimpan soal Potensi tipe MULTIPLE_CHOICE dengan sub-kategori Logika", async () => {
      const payload = {
        kode_soal: "TEST-POT-MC-01",
        jenis_tes: "POTENSI",
        tipe_soal: "MULTIPLE_CHOICE",
        kategori_potensi: "Logika",
        skenario_kasus: "Semua pegawai ASN disiplin. Sebagian peserta asesmen adalah pegawai ASN. Kesimpulannya adalah...",
        options: [
          { label: "A", teks_opsi: "Sebagian peserta asesmen disiplin", is_correct: true, bobot_nilai: 1 },
          { label: "B", teks_opsi: "Semua peserta asesmen disiplin", is_correct: false, bobot_nilai: 0 },
          { label: "C", teks_opsi: "Semua pegawai bukan peserta asesmen", is_correct: false, bobot_nilai: 0 },
          { label: "D", teks_opsi: "Tidak dapat disimpulkan", is_correct: false, bobot_nilai: 0 },
        ],
      };

      const res = await app.handle(
        new Request("http://localhost/api/questions", {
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
      expect(json.data.jenis_tes).toBe("POTENSI");
      expect(json.data.tipe_soal).toBe("MULTIPLE_CHOICE");
      expect(json.data.kategori_potensi).toBe("Logika");
      expect(json.data.options.length).toBe(4);
    });

    it("POST /api/questions harus berhasil menyimpan soal Potensi tipe FORCED_CHOICE (Pilihan A vs B)", async () => {
      const payload = {
        kode_soal: "TEST-POT-FC-01",
        jenis_tes: "POTENSI",
        tipe_soal: "FORCED_CHOICE",
        kategori_potensi: "Gaya Kerja",
        skenario_kasus: "Pilih salah satu pernyataan yang paling menggambarkan diri Anda:",
        options: [
          { label: "A", teks_opsi: "Saya lebih suka merencanakan pekerjaan secara detail", bobot_nilai: 1 },
          { label: "B", teks_opsi: "Saya lebih fleksibel dan spontan dalam bertindak", bobot_nilai: 1 },
        ],
      };

      const res = await app.handle(
        new Request("http://localhost/api/questions", {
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
      expect(json.data.tipe_soal).toBe("FORCED_CHOICE");
      expect(json.data.options.length).toBe(2);
    });

    it("POST /api/questions harus berhasil menyimpan soal Kompetensi Teknis dengan rumpun_teknis fleksibel", async () => {
      const payload = {
        kode_soal: "TEST-TEK-MC-01",
        jenis_tes: "TEKNIS",
        tipe_soal: "MULTIPLE_CHOICE",
        rumpun_teknis: "Teknologi Informasi",
        skenario_kasus: "Protokol keamanan jaringan manakah yang mengenkripsi komunikasi web secara default?",
        options: [
          { label: "A", teks_opsi: "HTTP", is_correct: false, bobot_nilai: 0 },
          { label: "B", teks_opsi: "HTTPS", is_correct: true, bobot_nilai: 1 },
          { label: "C", teks_opsi: "FTP", is_correct: false, bobot_nilai: 0 },
        ],
      };

      const res = await app.handle(
        new Request("http://localhost/api/questions", {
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
      expect(json.data.jenis_tes).toBe("TEKNIS");
      expect(json.data.rumpun_teknis).toBe("Teknologi Informasi");
    });

    it("GET /api/questions harus mendukung filter jenis_tes, tipe_soal, dan rumpun_teknis", async () => {
      const res = await app.handle(
        new Request("http://localhost/api/questions?jenis_tes=POTENSI&tipe_soal=FORCED_CHOICE", {
          method: "GET",
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      );

      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.length).toBeGreaterThanOrEqual(1);
      expect(json.data[0].tipe_soal).toBe("FORCED_CHOICE");
    });
  });
});
