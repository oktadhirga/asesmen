import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { Elysia } from "elysia";
import { authPlugin } from "../../../src/modules/auth/auth.guard";
import { authRoute } from "../../../src/modules/auth/auth.route";
import { normRoute } from "../../../src/modules/norm/norm.route";
import {
  NormService,
  DEFAULT_NORM_PARAMS,
  type LevelOffsetConfig,
} from "../../../src/modules/norm/norm.service";
import { ReportsService } from "../../../src/modules/reports/reports.service";
import { seedDatabase } from "../../../src/db/seed";
import { seedNormAndLibraries } from "../../../src/db/seed-norm";
import { db } from "../../../src/db/connection";
import {
  assessmentSessions,
  sessionParticipants,
  participantAnswers,
  questions,
  questionOptions,
  competencyIndicators,
  competencyLevels,
  jenjangJabatan,
  users,
} from "../../../src/db/schema";
import { eq, inArray } from "drizzle-orm";

describe("Modul Penormaan SJT & Engine Skoring Baru (Tahap 2)", () => {
  describe("Unit Test Rumus Penormaan SJT (NormService)", () => {
    it("harus menghitung 6 kombinasi skor Level 1 sesuai tabel SKORING Excel", () => {
      // 1. n >= 2, total >= 23 -> 1.0
      const r1 = NormService.calculateCompetencyNormScore([12, 11, 10], 1);
      expect(r1.n_memenuhi).toBe(3);
      expect(r1.tingkat_t).toBe(2);
      expect(r1.skor_level_1).toBe(1.0);
      expect(r1.skor_capaian).toBe(1.0);
      expect(r1.memenuhi).toBe(true);
      expect(r1.kb_pattern).toBe("111");

      // 2. n = 2, total >= 23 -> 1.0 (contoh: 11, 10, 5 = 26)
      const r2 = NormService.calculateCompetencyNormScore([11, 10, 5], 1);
      expect(r2.n_memenuhi).toBe(2);
      expect(r2.skor_capaian).toBe(1.0);
      expect(r2.memenuhi).toBe(true);
      expect(r2.kb_pattern).toBe("110");

      // 3. n = 1, total >= 23 (T=2) -> 0.2 + 0.2*(1+2) = 0.8 (contoh: 10, 8, 9 = 27)
      const r3 = NormService.calculateCompetencyNormScore([10, 8, 9], 1);
      expect(r3.n_memenuhi).toBe(1);
      expect(r3.tingkat_t).toBe(2);
      expect(r3.skor_capaian).toBe(0.8);
      expect(r3.memenuhi).toBe(false);
      expect(r3.kb_pattern).toBe("100");

      // 4. n = 1, total 16-22 (T=1) -> 0.2 + 0.2*(1+1) = 0.6 (contoh: 10, 6, 5 = 21)
      const r4 = NormService.calculateCompetencyNormScore([10, 6, 5], 1);
      expect(r4.n_memenuhi).toBe(1);
      expect(r4.tingkat_t).toBe(1);
      expect(r4.skor_capaian).toBe(0.6);

      // 5. n = 0, total >= 23 (T=2) -> 0.2 + 0.2*(0+2) = 0.6 (contoh: 9, 9, 9 = 27)
      const r5 = NormService.calculateCompetencyNormScore([9, 9, 9], 1);
      expect(r5.n_memenuhi).toBe(0);
      expect(r5.tingkat_t).toBe(2);
      expect(r5.skor_capaian).toBe(0.6);

      // 6. n = 0, total 16-22 (T=1) -> 0.2 + 0.2*(0+1) = 0.4 (contoh: 9, 7, 5 = 21)
      const r6 = NormService.calculateCompetencyNormScore([9, 7, 5], 1);
      expect(r6.n_memenuhi).toBe(0);
      expect(r6.tingkat_t).toBe(1);
      expect(r6.skor_capaian).toBe(0.4);

      // 7. n = 0, total < 16 (T=0) -> 0.2 + 0.2*(0+0) = 0.2 (contoh: 5, 5, 5 = 15)
      const r7 = NormService.calculateCompetencyNormScore([5, 5, 5], 1);
      expect(r7.n_memenuhi).toBe(0);
      expect(r7.tingkat_t).toBe(0);
      expect(r7.skor_capaian).toBe(0.2);
      expect(r7.kb_pattern).toBe("000");
    });

    it("harus menerapkan offset level untuk Level 2-5 (default offset = level - 1)", () => {
      const l2Pass = NormService.calculateCompetencyNormScore([11, 10, 8], 2);
      expect(l2Pass.skor_level_1).toBe(1.0);
      expect(l2Pass.skor_capaian).toBe(2.0);

      const l2Mid = NormService.calculateCompetencyNormScore([10, 8, 9], 2);
      expect(l2Mid.skor_level_1).toBe(0.8);
      expect(l2Mid.skor_capaian).toBe(1.8);

      const l3Low = NormService.calculateCompetencyNormScore([5, 5, 5], 3);
      expect(l3Low.skor_level_1).toBe(0.2);
      expect(l3Low.skor_capaian).toBe(2.2);

      // Custom offset & pengali dari Admin
      const customOffsets = new Map<number, LevelOffsetConfig>([
        [2, { level: 2, offset_dasar: 0, pengali: 2 }],
      ]);
      const l2Custom = NormService.calculateCompetencyNormScore(
        [10, 8, 9],
        2,
        DEFAULT_NORM_PARAMS,
        customOffsets
      );
      expect(l2Custom.skor_capaian).toBe(1.6);
    });

    it("harus menentukan kategori JPM sesuai mode PROYEKSI vs PENGISIAN_JABATAN", () => {
      expect(NormService.determineJpmCategory(91.11, "PROYEKSI")).toEqual({
        kode: "OPTIMAL",
        label: "Optimal",
      });
      expect(NormService.determineJpmCategory(82.22, "PROYEKSI")).toEqual({
        kode: "CUKUP_OPTIMAL",
        label: "Cukup Optimal",
      });
      expect(NormService.determineJpmCategory(77.9, "PROYEKSI")).toEqual({
        kode: "KURANG_OPTIMAL",
        label: "Kurang Optimal",
      });

      expect(NormService.determineJpmCategory(80.0, "PENGISIAN_JABATAN")).toEqual({
        kode: "MS",
        label: "Memenuhi Syarat",
      });
      expect(NormService.determineJpmCategory(75.0, "PENGISIAN_JABATAN")).toEqual({
        kode: "MMS",
        label: "Masih Memenuhi Syarat",
      });
      expect(NormService.determineJpmCategory(67.5, "PENGISIAN_JABATAN")).toEqual({
        kode: "KMS",
        label: "Kurang Memenuhi Syarat",
      });
    });
  });

  describe("API Norm & Integrasi ReportsService Berbasis Indicator", () => {
    let app: any;
    let adminToken: string;
    let testSessionId: number;
    let testParticipantId: number;
    let createdQuestionIds: number[] = [];

    beforeAll(async () => {
      await seedDatabase();
      await seedNormAndLibraries();

      app = new Elysia({ prefix: "/api" })
        .use(authPlugin)
        .use(authRoute)
        .use(normRoute);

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
      adminToken = loginJson.token;
    });

    afterAll(async () => {
      if (testParticipantId) {
        await db
          .delete(participantAnswers)
          .where(eq(participantAnswers.session_participant_id, testParticipantId));
        await db
          .delete(sessionParticipants)
          .where(eq(sessionParticipants.id, testParticipantId));
      }
      if (testSessionId) {
        await db
          .delete(assessmentSessions)
          .where(eq(assessmentSessions.id, testSessionId));
      }
      if (createdQuestionIds.length > 0) {
        await db
          .delete(questionOptions)
          .where(inArray(questionOptions.question_id, createdQuestionIds));
        await db
          .delete(questions)
          .where(inArray(questions.id, createdQuestionIds));
      }
    });

    it("GET /api/norm/config & GET /api/norm/libraries/narasi_kb harus mengembalikan data ter-seed", async () => {
      const cfgRes = await app.handle(
        new Request("http://localhost/api/norm/config", {
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      );
      expect(cfgRes.status).toBe(200);
      const cfgJson = (await cfgRes.json()) as any;
      expect(cfgJson.success).toBe(true);
      expect(cfgJson.data.params.ambang_indikator).toBe(10);
      expect(cfgJson.data.levelOffsets.length).toBe(5);

      const libRes = await app.handle(
        new Request("http://localhost/api/norm/libraries/narasi_kb?level=1", {
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      );
      expect(libRes.status).toBe(200);
      const libJson = (await libRes.json()) as any;
      expect(libJson.total).toBe(72);
    });

    it("ReportsService harus menghitung skor penormaan, JPM PROYEKSI, narasi KB, gambaran umum, dan saran pengembangan", async () => {
      const [pelaksana] = await db
        .select()
        .from(jenjangJabatan)
        .where(eq(jenjangJabatan.kode, "PELAKSANA"))
        .limit(1);

      const [peserta] = await db
        .select()
        .from(users)
        .where(eq(users.nip, "199505122020121002"))
        .limit(1);

      const now = new Date();
      const [sess] = await db.insert(assessmentSessions).values({
        judul: "Test Norm Scoring SJT L1",
        kode_sesi: "SESI-NORM-TEST-01",
        token_sesi: "NORM01",
        waktu_mulai: now,
        waktu_selesai: new Date(now.getTime() + 3600_000),
        durasi_menit: 60,
        target_jenjang_id: pelaksana!.id,
        mode_jpm: "PROYEKSI",
        status: "BERJALAN",
      });
      testSessionId = Number(sess.insertId);

      const [part] = await db.insert(sessionParticipants).values({
        session_id: testSessionId,
        user_id: peserta!.id,
        status: "SELESAI",
        waktu_submit: new Date(),
      });
      testParticipantId = Number(part.insertId);

      // Ambil 3 indikator Level 1 Integritas (comp_id = 1)
      const intIndicators = await db
        .select({
          id: competencyIndicators.id,
          nomor: competencyIndicators.nomor_indikator,
        })
        .from(competencyIndicators)
        .innerJoin(
          competencyLevels,
          eq(competencyIndicators.competency_level_id, competencyLevels.id)
        )
        .where(eq(competencyLevels.level, 1));

      // Filter hanya untuk compId=1 (3 indikator pertama: 1.1, 1.2, 1.3)
      const comp1Inds = intIndicators.slice(0, 3);
      // Buat 3 soal per indikator (skor target: KB1=12, KB2=10, KB3=8 => n=2, total=30 => skor 1.0, pattern "110")
      const weightsPerInd = [
        [4, 4, 4], // 12
        [4, 3, 3], // 10
        [3, 3, 2], // 8
      ];

      for (let i = 0; i < comp1Inds.length; i++) {
        const ind = comp1Inds[i]!;
        for (let qIdx = 0; qIdx < 3; qIdx++) {
          const [qIns] = await db.insert(questions).values({
            competency_id: 1,
            indicator_id: ind.id,
            jenis_tes: "MANAJERIAL",
            tipe_soal: "SJT",
            target_level: 1,
            skenario_kasus: `Soal Norm Test ${ind.nomor} #${qIdx + 1}`,
          });
          const qId = Number(qIns.insertId);
          createdQuestionIds.push(qId);

          const bobot = weightsPerInd[i]![qIdx]!;
          const [optIns] = await db.insert(questionOptions).values({
            question_id: qId,
            label: "A",
            teks_opsi: "Opsi terpilih",
            bobot_nilai: bobot,
          });

          await db.insert(participantAnswers).values({
            session_participant_id: testParticipantId,
            question_id: qId,
            selected_option_id: Number(optIns.insertId),
            bobot_diperoleh: bobot,
          });
        }
      }

      const report = await ReportsService.calculateParticipantReport(testParticipantId);
      expect(report.mode_jpm).toBe("PROYEKSI");

      const integritas = report.radar.find((r: any) => r.kode === "KOMP-01");
      expect(integritas).toBeDefined();
      expect(integritas?.skor).toBe(1);
      expect(integritas?.standar).toBe(1);
      expect(integritas?.kb_pattern).toBe("110");
      expect(integritas?.indicator_scores).toEqual([12, 10, 8]);
      expect(integritas?.narasi).toBeTruthy();

      expect(report.gambaran_umum.length).toBe(3);
      expect(report.gambaran_umum[0]?.klaster_kode).toBe("K1");
      expect(report.gambaran_umum[0]?.narasi).toBeTruthy();

      const intSaran = report.saran_pengembangan.find((s: any) => s.kode === "KOMP-01");
      expect(intSaran).toBeDefined();
      expect(intSaran?.memenuhi).toBe(true);
      // KB3 < 10 -> punya saran perbaikan; memenuhi=true -> punya tantangan Level 2
      expect(intSaran?.saran_organisasi.length).toBe(1);
      expect(intSaran?.tantangan_organisasi.length).toBe(3);
    });
  });
});
