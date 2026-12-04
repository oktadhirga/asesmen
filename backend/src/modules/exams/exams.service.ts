import { db } from "../../db/connection";
import {
  assessmentSessions,
  sessionParticipants,
  sessionSubTests,
  participantSubTests,
  testModules,
  testModuleQuestions,
  participantAnswers,
  questions,
  questionOptions,
  jenjangJabatan,
} from "../../db/schema";
import { eq, and, sql, inArray, asc } from "drizzle-orm";
import { ReportsService } from "../reports/reports.service";
import { SessionsService } from "../sessions/sessions.service";

export interface SaveAnswerData {
  question_id: number;
  selected_option_id: number;
  is_ragu?: boolean;
  session_sub_test_id?: number;
}

export class ExamsService {
  /**
   * Helper untuk mengacak array secara deterministik menggunakan seed (angka integer)
   */
  static seededShuffle<T>(array: T[], seed: number): T[] {
    const result = [...array];
    let m = result.length;
    let s = seed;

    while (m) {
      s = (s * 9301 + 49297) % 233280;
      const rnd = s / 233280;
      const i = Math.floor(rnd * m--);
      const t = result[m]!;
      result[m] = result[i]!;
      result[i] = t;
    }

    return result;
  }

  /**
   * Helper untuk menghitung sisa waktu pengerjaan ujian dalam detik
   */
  static calculateRemainingSeconds(session: any, participant: any): number {
    const now = Date.now();
    const sessionEnd = new Date(session.waktu_selesai).getTime();

    // Batas waktu pengerjaan individu berdasarkan waktu_login + durasi_menit
    const loginTime = participant.waktu_login
      ? new Date(participant.waktu_login).getTime()
      : now;
    const individualEnd = loginTime + sessionEnd; // fallback

    const durasiMs = (session.durasi_menit || 60) * 60 * 1000;
    const personalDeadline = loginTime + durasiMs;

    // Deadline adalah yang paling awal antara personal deadline dan akhir sesi
    const effectiveDeadline = Math.min(personalDeadline, sessionEnd);
    const diff = Math.floor((effectiveDeadline - now) / 1000);

    return Math.max(0, diff);
  }

  /**
   * 1. Mulai ujian asesmen
   */
  static async startExam(
    userId: number,
    sessionId: number,
    tokenAkses: string
  ) {
    // Cari sesi
    const [session] = await db
      .select()
      .from(assessmentSessions)
      .where(eq(assessmentSessions.id, sessionId))
      .limit(1);

    if (!session) {
      throw new Error("Sesi asesmen tidak ditemukan.");
    }

    if (session.status !== "BERJALAN") {
      throw new Error(
        `Sesi asesmen belum dapat dimulai. Status saat ini: ${session.status}`
      );
    }

    // Cari peserta
    const [participant] = await db
      .select()
      .from(sessionParticipants)
      .where(
        and(
          eq(sessionParticipants.session_id, sessionId),
          eq(sessionParticipants.user_id, userId)
        )
      )
      .limit(1);

    if (!participant) {
      throw new Error(
        "Token akses tidak valid atau Anda tidak terdaftar dalam sesi ini."
      );
    }

    // Validasi token sesi kolektif
    const inputToken = tokenAkses.trim().toUpperCase();
    const expectedSessionToken = (session.token_sesi || "").trim().toUpperCase();

    if (!expectedSessionToken || inputToken !== expectedSessionToken) {
      throw new Error(
        "Token akses tidak valid atau Anda tidak terdaftar dalam sesi ini."
      );
    }

    if (participant.status === "SELESAI") {
      throw new Error("Ujian sudah diselesaikan dan tidak dapat diakses kembali.");
    }

    // Jika status masih TERDAFTAR, ubah ke SEDANG_MENGERJAKAN dan catat waktu_login
    let updatedPart = participant;
    if (participant.status === "TERDAFTAR") {
      const loginTime = new Date();
      await db
        .update(sessionParticipants)
        .set({
          status: "SEDANG_MENGERJAKAN",
          waktu_login: loginTime,
        })
        .where(eq(sessionParticipants.id, participant.id));

      const [p] = await db
        .select()
        .from(sessionParticipants)
        .where(eq(sessionParticipants.id, participant.id))
        .limit(1);
      updatedPart = p!;
    }

    const sisaWaktu = this.calculateRemainingSeconds(session, updatedPart);

    // Ambil sub-tes sesi jika terkonfigurasi multi-tes
    const sessionSubTestRows = await db
      .select({
        id: sessionSubTests.id,
        session_id: sessionSubTests.session_id,
        test_module_id: sessionSubTests.test_module_id,
        jenis_tes: sessionSubTests.jenis_tes,
        urutan: sessionSubTests.urutan,
        durasi_menit: sessionSubTests.durasi_menit,
      })
      .from(sessionSubTests)
      .where(eq(sessionSubTests.session_id, session.id))
      .orderBy(asc(sessionSubTests.urutan));

    let subTestsResult: any[] | undefined = undefined;
    let activeSubTest: any | undefined = undefined;

    if (sessionSubTestRows.length > 0) {
      // Periksa apakah participant_sub_tests sudah dibuat
      const existingPartSubTests = await db
        .select()
        .from(participantSubTests)
        .where(eq(participantSubTests.session_participant_id, updatedPart.id));

      if (existingPartSubTests.length === 0) {
        for (let i = 0; i < sessionSubTestRows.length; i++) {
          const st = sessionSubTestRows[i]!;
          await db.insert(participantSubTests).values({
            session_participant_id: updatedPart.id,
            session_sub_test_id: st.id,
            status: i === 0 ? "SEDANG_MENGERJAKAN" : "BELUM_MULAI",
            waktu_mulai: i === 0 ? new Date() : null,
          });
        }
      }

      // Ambil data terkini status participant sub-tests
      const updatedPartSubTests = await db
        .select({
          id: sessionSubTests.id,
          participant_sub_test_id: participantSubTests.id,
          session_id: sessionSubTests.session_id,
          test_module_id: sessionSubTests.test_module_id,
          jenis_tes: sessionSubTests.jenis_tes,
          urutan: sessionSubTests.urutan,
          durasi_menit: sessionSubTests.durasi_menit,
          status: participantSubTests.status,
          waktu_mulai: participantSubTests.waktu_mulai,
          waktu_selesai: participantSubTests.waktu_selesai,
        })
        .from(sessionSubTests)
        .innerJoin(
          participantSubTests,
          and(
            eq(participantSubTests.session_sub_test_id, sessionSubTests.id),
            eq(participantSubTests.session_participant_id, updatedPart.id)
          )
        )
        .where(eq(sessionSubTests.session_id, session.id))
        .orderBy(asc(sessionSubTests.urutan));

      subTestsResult = updatedPartSubTests;
      activeSubTest =
        updatedPartSubTests.find((st) => st.status === "SEDANG_MENGERJAKAN") ||
        updatedPartSubTests.find((st) => st.status === "BELUM_MULAI") ||
        updatedPartSubTests[updatedPartSubTests.length - 1];
    }

    return {
      participant_id: updatedPart.id,
      session_participant_id: updatedPart.id,
      session_id: session.id,
      judul_sesi: session.judul,
      kode_sesi: session.kode_sesi,
      durasi_menit: session.durasi_menit,
      status: updatedPart.status,
      waktu_login: updatedPart.waktu_login,
      sisa_waktu_detik: sisaWaktu,
      tab_switch_count: updatedPart.tab_switch_count,
      sub_tests: subTestsResult,
      active_sub_test: activeSubTest,
    };
  }

  /**
   * Helper untuk meresolusi data peserta (session_participants) secara aman dan toleran:
   * 1. Mencari berdasarkan ID peserta (session_participants.id) dan ID user yang sedang login.
   * 2. Fallback cerdas: Jika client mengirim sessionId alih-alih participantId, cari baris peserta milik user pada sesi tersebut.
   * 3. Jika user adalah ADMIN, izinkan akses berdasarkan ID peserta (untuk pengawasan / penutupan sesi oleh Asesor).
   */
  static async resolveParticipant(
    userId: number,
    participantOrSessionId: number,
    userRole?: string
  ) {
    if (!participantOrSessionId || isNaN(participantOrSessionId)) {
      throw new Error("Akses ditolak: Data peserta ujian tidak valid.");
    }

    // 1. Coba cari sessionParticipants dengan id = participantOrSessionId DAN user_id = userId
    let [participant] = await db
      .select()
      .from(sessionParticipants)
      .where(
        and(
          eq(sessionParticipants.id, participantOrSessionId),
          eq(sessionParticipants.user_id, userId)
        )
      )
      .limit(1);

    // 2. Fallback cerdas: jika participantOrSessionId ternyata adalah session_id di mana user ini terdaftar
    if (!participant) {
      const [bySession] = await db
        .select()
        .from(sessionParticipants)
        .where(
          and(
            eq(sessionParticipants.session_id, participantOrSessionId),
            eq(sessionParticipants.user_id, userId)
          )
        )
        .limit(1);
      if (bySession) {
        participant = bySession;
      }
    }

    // 3. Jika user adalah ADMIN, izinkan akses berdasarkan ID peserta
    if (!participant && userRole === "ADMIN") {
      const [byAdminId] = await db
        .select()
        .from(sessionParticipants)
        .where(eq(sessionParticipants.id, participantOrSessionId))
        .limit(1);
      if (byAdminId) {
        participant = byAdminId;
      }
    }

    if (!participant) {
      throw new Error("Akses ditolak: Data peserta ujian tidak valid.");
    }

    return participant;
  }

  /**
   * 2. Mengambil daftar butir soal ujian dengan proteksi kerahasiaan bobot opsi
   */
  static async getExamQuestions(
    userId: number,
    participantId: number,
    userRole?: string,
    subTestId?: number
  ) {
    // Validasi kepemilikan participant secara aman
    const participant = await this.resolveParticipant(userId, participantId, userRole);
    const resolvedParticipantId = participant.id;

    // 1. Tentukan sub-tes yang aktif (jika ada konfigurasi sub-tes pada sesi)
    let activeSubTest: {
      id: number;
      test_module_id: number | null;
      jenis_tes: string;
      urutan: number;
      durasi_menit: number;
    } | null = null;

    if (participant.session_id) {
      if (subTestId) {
        const [foundSt] = await db
          .select({
            id: sessionSubTests.id,
            test_module_id: sessionSubTests.test_module_id,
            jenis_tes: sessionSubTests.jenis_tes,
            urutan: sessionSubTests.urutan,
            durasi_menit: sessionSubTests.durasi_menit,
          })
          .from(sessionSubTests)
          .where(
            and(
              eq(sessionSubTests.id, subTestId),
              eq(sessionSubTests.session_id, participant.session_id)
            )
          )
          .limit(1);
        if (foundSt) activeSubTest = foundSt;
      }

      if (!activeSubTest) {
        // Cari sub-tes peserta yang statusnya SEDANG_MENGERJAKAN
        const [currPartSt] = await db
          .select({
            id: sessionSubTests.id,
            test_module_id: sessionSubTests.test_module_id,
            jenis_tes: sessionSubTests.jenis_tes,
            urutan: sessionSubTests.urutan,
            durasi_menit: sessionSubTests.durasi_menit,
          })
          .from(participantSubTests)
          .innerJoin(
            sessionSubTests,
            eq(participantSubTests.session_sub_test_id, sessionSubTests.id)
          )
          .where(
            and(
              eq(participantSubTests.session_participant_id, resolvedParticipantId),
              eq(participantSubTests.status, "SEDANG_MENGERJAKAN")
            )
          )
          .limit(1);

        if (currPartSt) activeSubTest = currPartSt;
      }
    }

    // 2. Ambil butir soal dari modul sub-tes aktif ATAU target jenjang sesi
    let allQuestions: any[] = [];

    if (activeSubTest?.test_module_id) {
      // Ambil soal via pivot test_module_questions (M:N)
      const pivotQuestions = await db
        .select({
          id: questions.id,
          competency_id: questions.competency_id,
          kode_soal: questions.kode_soal,
          skenario_kasus: questions.skenario_kasus,
          target_level: questions.target_level,
          jenis_tes: questions.jenis_tes,
          tipe_soal: questions.tipe_soal,
          kategori_potensi: questions.kategori_potensi,
          rumpun_teknis: questions.rumpun_teknis,
        })
        .from(testModuleQuestions)
        .innerJoin(questions, eq(testModuleQuestions.question_id, questions.id))
        .where(eq(testModuleQuestions.test_module_id, activeSubTest.test_module_id))
        .orderBy(asc(testModuleQuestions.nomor_urut), asc(testModuleQuestions.id));

      if (pivotQuestions.length > 0) {
        allQuestions = pivotQuestions;
      } else {
        // Fallback 1: Jika pivot belum terisi tapi questions.test_module_id ada
        allQuestions = await db
          .select({
            id: questions.id,
            competency_id: questions.competency_id,
            kode_soal: questions.kode_soal,
            skenario_kasus: questions.skenario_kasus,
            target_level: questions.target_level,
            jenis_tes: questions.jenis_tes,
            tipe_soal: questions.tipe_soal,
            kategori_potensi: questions.kategori_potensi,
            rumpun_teknis: questions.rumpun_teknis,
          })
          .from(questions)
          .where(eq(questions.test_module_id, activeSubTest.test_module_id))
          .orderBy(sql`${questions.id} ASC`);
      }
    }

    // Fallback 2: Jika belum ada modul atau modul kosong, fallback ke query berdasarkan target level / jenis tes
    if (allQuestions.length === 0) {
      let sessionTargetLevel: number | null = null;
      if (participant.session_id) {
        const [sessionInfo] = await db
          .select({
            id: assessmentSessions.id,
            target_jenjang_id: assessmentSessions.target_jenjang_id,
            level_standar_umum: jenjangJabatan.level_standar_umum,
          })
          .from(assessmentSessions)
          .leftJoin(jenjangJabatan, eq(assessmentSessions.target_jenjang_id, jenjangJabatan.id))
          .where(eq(assessmentSessions.id, participant.session_id))
          .limit(1);

        if (sessionInfo?.level_standar_umum) {
          sessionTargetLevel = sessionInfo.level_standar_umum;
        }
      }

      const conditions: any[] = [];
      if (activeSubTest) {
        conditions.push(eq(questions.jenis_tes, activeSubTest.jenis_tes as any));
      }
      if (
        sessionTargetLevel !== null &&
        (!activeSubTest || activeSubTest.jenis_tes === "MANAJERIAL")
      ) {
        conditions.push(eq(questions.target_level, sessionTargetLevel));
      }

      const questionCondition = conditions.length > 0 ? and(...conditions) : undefined;

      allQuestions = await db
        .select({
          id: questions.id,
          competency_id: questions.competency_id,
          kode_soal: questions.kode_soal,
          skenario_kasus: questions.skenario_kasus,
          target_level: questions.target_level,
          jenis_tes: questions.jenis_tes,
          tipe_soal: questions.tipe_soal,
          kategori_potensi: questions.kategori_potensi,
          rumpun_teknis: questions.rumpun_teknis,
        })
        .from(questions)
        .where(questionCondition)
        .orderBy(sql`${questions.id} ASC`);
    }

    if (allQuestions.length === 0) {
      return [];
    }

    const questionIds = allQuestions.map((q) => q.id);

    // Ambil opsi TANPA menyertakan bobot_nilai ke respon
    const allOptions = await db
      .select({
        id: questionOptions.id,
        question_id: questionOptions.question_id,
        label: questionOptions.label,
        teks_opsi: questionOptions.teks_opsi,
      })
      .from(questionOptions)
      .where(inArray(questionOptions.question_id, questionIds));

    // Ambil jawaban yang telah tersimpan sebelumnya oleh peserta (filter per sub-tes jika aktif)
    const ansConditions = [eq(participantAnswers.session_participant_id, resolvedParticipantId)];
    if (activeSubTest) {
      ansConditions.push(
        sql`(${participantAnswers.session_sub_test_id} = ${activeSubTest.id} OR ${participantAnswers.session_sub_test_id} IS NULL)`
      );
    }

    const existingAnswers = await db
      .select()
      .from(participantAnswers)
      .where(and(...ansConditions));

    const answerMap = new Map<number, typeof existingAnswers[0]>();
    for (const ans of existingAnswers) {
      if (ans.question_id) {
        answerMap.set(ans.question_id, ans);
      }
    }

    // Kelompokkan opsi per question
    const optionsMap = new Map<number, typeof allOptions>();
    for (const opt of allOptions) {
      if (!opt.question_id) continue;
      if (!optionsMap.has(opt.question_id)) {
        optionsMap.set(opt.question_id, []);
      }
      optionsMap.get(opt.question_id)!.push(opt);
    }

    // Acak soal secara konsisten per peserta (menggunakan participantId sebagai seed)
    const shuffledQuestions = this.seededShuffle(allQuestions, participantId);

    const questionsWithAnswer = shuffledQuestions.map((q, idx) => {
      const rawOpts = optionsMap.get(q.id) || [];
      // Acak urutan pilihan jawaban secara deterministik per peserta dan butir soal
      const optionSeed = participantId * 10007 + q.id;
      const shuffledOpts = this.seededShuffle(rawOpts, optionSeed);
      const displayLabels = ["A", "B", "C", "D", "E"];
      const displayOpts = shuffledOpts.map((opt, optIdx) => ({
        id: opt.id,
        question_id: opt.question_id,
        label: displayLabels[optIdx] || opt.label,
        teks_opsi: opt.teks_opsi,
      }));
      const userAns = answerMap.get(q.id);

      return {
        nomor_urut: idx + 1,
        id: q.id,
        competency_id: q.competency_id,
        kode_soal: q.kode_soal,
        skenario_kasus: q.skenario_kasus,
        target_level: q.target_level,
        jenis_tes: q.jenis_tes,
        tipe_soal: q.tipe_soal,
        options: displayOpts,
        sub_test_id: activeSubTest?.id || null,
        jawaban_peserta: userAns
          ? {
              selected_option_id: userAns.selected_option_id,
              is_ragu: userAns.is_ragu,
            }
          : null,
      };
    });

    return questionsWithAnswer;
  }

  /**
   * 3. Menyimpan jawaban per klik secara real-time (Autosave)
   */
  static async saveAnswer(
    userId: number,
    participantId: number,
    data: SaveAnswerData,
    userRole?: string
  ) {
    const participant = await this.resolveParticipant(userId, participantId, userRole);
    const resolvedParticipantId = participant.id;

    if (participant.status === "SELESAI") {
      throw new Error(
        "Ujian sudah diselesaikan dan tidak dapat menerima jawaban lagi."
      );
    }

    // Tentukan session_sub_test_id
    let targetSubTestId = data.session_sub_test_id;
    if (!targetSubTestId && participant.session_id) {
      const [curr] = await db
        .select({ session_sub_test_id: participantSubTests.session_sub_test_id })
        .from(participantSubTests)
        .where(
          and(
            eq(participantSubTests.session_participant_id, resolvedParticipantId),
            eq(participantSubTests.status, "SEDANG_MENGERJAKAN")
          )
        )
        .limit(1);
      if (curr) targetSubTestId = curr.session_sub_test_id;
    }

    // Ambil bobot opsi dari database secara aman di server
    const [matchedOption] = await db
      .select()
      .from(questionOptions)
      .where(
        and(
          eq(questionOptions.id, data.selected_option_id),
          eq(questionOptions.question_id, data.question_id)
        )
      )
      .limit(1);

    if (!matchedOption) {
      throw new Error("Opsi jawaban tidak valid untuk butir soal ini.");
    }

    const bobotDiperoleh = matchedOption.bobot_nilai;
    const isRagu = Boolean(data.is_ragu);

    // Cek apakah jawaban sudah pernah disimpan sebelumnya
    const [existingAnswer] = await db
      .select()
      .from(participantAnswers)
      .where(
        and(
          eq(participantAnswers.session_participant_id, resolvedParticipantId),
          eq(participantAnswers.question_id, data.question_id)
        )
      )
      .limit(1);

    if (existingAnswer) {
      await db
        .update(participantAnswers)
        .set({
          selected_option_id: data.selected_option_id,
          bobot_diperoleh: bobotDiperoleh,
          is_ragu: isRagu,
          session_sub_test_id: targetSubTestId || existingAnswer.session_sub_test_id,
          updated_at: new Date(),
        })
        .where(eq(participantAnswers.id, existingAnswer.id));
    } else {
      await db.insert(participantAnswers).values({
        session_participant_id: resolvedParticipantId,
        session_sub_test_id: targetSubTestId || null,
        question_id: data.question_id,
        selected_option_id: data.selected_option_id,
        bobot_diperoleh: bobotDiperoleh,
        is_ragu: isRagu,
      });
    }

    return {
      question_id: data.question_id,
      selected_option_id: data.selected_option_id,
      is_ragu: isRagu,
      session_sub_test_id: targetSubTestId || null,
    };
  }

  /**
   * 4. Mencatat pelanggaran perpindahan tab / aplikasi (Proctoring)
   */
  static async recordTabSwitch(
    userId: number,
    participantId: number,
    userRole?: string
  ) {
    const participant = await this.resolveParticipant(userId, participantId, userRole);
    const resolvedParticipantId = participant.id;

    if (participant.status === "SELESAI") {
      throw new Error("Ujian telah selesai.");
    }

    const newCount = participant.tab_switch_count + 1;

    await db
      .update(sessionParticipants)
      .set({ tab_switch_count: newCount })
      .where(eq(sessionParticipants.id, resolvedParticipantId));

    return {
      tab_switch_count: newCount,
      warning:
        "Peringatan: Perpindahan tab/aplikasi tercatat dalam log sistem pengawasan ujian.",
    };
  }

  /**
   * 5. Status pengerjaan & sinkronisasi timer server
   */
  static async getExamStatus(
    userId: number,
    participantId: number,
    userRole?: string
  ) {
    const participant = await this.resolveParticipant(userId, participantId, userRole);
    const resolvedParticipantId = participant.id;

    const [session] = await db
      .select()
      .from(assessmentSessions)
      .where(eq(assessmentSessions.id, participant.session_id!))
      .limit(1);

    // Hitung statistik jawaban
    const answers = await db
      .select()
      .from(participantAnswers)
      .where(eq(participantAnswers.session_participant_id, resolvedParticipantId));

    const totalAnswered = answers.length;
    const totalDoubt = answers.filter((a) => a.is_ragu).length;
    const sisaWaktu = session
      ? this.calculateRemainingSeconds(session, participant)
      : 0;

    // Ambil status multi sub-tes peserta (jika ada)
    const userSubTests = await db
      .select({
        id: sessionSubTests.id,
        participant_sub_test_id: participantSubTests.id,
        jenis_tes: sessionSubTests.jenis_tes,
        urutan: sessionSubTests.urutan,
        durasi_menit: sessionSubTests.durasi_menit,
        status: participantSubTests.status,
        waktu_mulai: participantSubTests.waktu_mulai,
        waktu_selesai: participantSubTests.waktu_selesai,
      })
      .from(sessionSubTests)
      .leftJoin(
        participantSubTests,
        and(
          eq(participantSubTests.session_sub_test_id, sessionSubTests.id),
          eq(participantSubTests.session_participant_id, resolvedParticipantId)
        )
      )
      .where(eq(sessionSubTests.session_id, participant.session_id!))
      .orderBy(asc(sessionSubTests.urutan));

    const activeSubTest = userSubTests.find(
      (st) => st.status === "SEDANG_MENGERJAKAN"
    ) || null;

    let sisaWaktuSubTest = sisaWaktu;
    if (activeSubTest?.waktu_mulai) {
      const startMs = new Date(activeSubTest.waktu_mulai).getTime();
      const durasiMs = (activeSubTest.durasi_menit || 60) * 60 * 1000;
      const endMs = startMs + durasiMs;
      sisaWaktuSubTest = Math.max(0, Math.floor((endMs - Date.now()) / 1000));
    }

    return {
      session_participant_id: resolvedParticipantId,
      status: participant.status,
      total_answered: totalAnswered,
      total_doubt: totalDoubt,
      tab_switch_count: participant.tab_switch_count,
      sisa_waktu_detik: sisaWaktu,
      sisa_waktu_sub_test_detik: sisaWaktuSubTest,
      active_sub_test: activeSubTest,
      sub_tests: userSubTests,
      waktu_login: participant.waktu_login,
      waktu_submit: participant.waktu_submit,
    };
  }

  /**
   * 6. Submit final dan kunci lembar jawaban ujian
   */
  static async submitExam(
    userId: number,
    participantId: number,
    userRole?: string
  ) {
    const participant = await this.resolveParticipant(userId, participantId, userRole);
    const resolvedParticipantId = participant.id;

    if (participant.status === "SELESAI") {
      throw new Error("Ujian sudah diselesaikan sebelumnya.");
    }

    // Hitung total nilai perolehan sementara dari seluruh jawaban
    const answers = await db
      .select()
      .from(participantAnswers)
      .where(eq(participantAnswers.session_participant_id, resolvedParticipantId));

    const totalScore = answers.reduce((sum, a) => sum + (a.bobot_diperoleh || 0), 0);
    const submitTime = new Date();

    await db
      .update(sessionParticipants)
      .set({
        status: "SELESAI",
        waktu_submit: submitTime,
        total_score: totalScore.toFixed(2),
      })
      .where(eq(sessionParticipants.id, resolvedParticipantId));

    // Hitung dan simpan nilai JPM serta kategori kelulusan di DB untuk ditinjau Admin
    const reportData = await ReportsService.calculateParticipantReport(resolvedParticipantId);
    const isAdmin = userRole === "ADMIN";

    return {
      participant_id: resolvedParticipantId,
      session_participant_id: resolvedParticipantId,
      status: "SELESAI",
      waktu_submit: submitTime,
      total_answered: answers.length,
      is_approved: Boolean(participant.is_approved),
      total_score: isAdmin ? reportData.total_score : null,
      jpm_percentage: isAdmin ? reportData.jpm_percentage : null,
      kategori_kelulusan: isAdmin ? reportData.kategori_kelulusan : null,
    };
  }

  /**
   * 7. Submit Sub-Tes Tertentu dalam Sesi Sekuensial
   */
  static async submitSubTest(
    userId: number,
    participantId: number,
    subTestId: number,
    userRole?: string
  ) {
    const participant = await this.resolveParticipant(userId, participantId, userRole);
    const resolvedParticipantId = participant.id;

    // 1. Ambil data sub-tes saat ini
    const [currentSubTest] = await db
      .select()
      .from(sessionSubTests)
      .where(eq(sessionSubTests.id, subTestId))
      .limit(1);

    if (!currentSubTest) {
      throw new Error("Sub-tes asesmen tidak ditemukan.");
    }

    const now = new Date();

    // 2. Kunci status sub-tes ini ke SELESAI
    await db
      .update(participantSubTests)
      .set({
        status: "SELESAI",
        waktu_selesai: now,
      })
      .where(
        and(
          eq(participantSubTests.session_participant_id, resolvedParticipantId),
          eq(participantSubTests.session_sub_test_id, subTestId)
        )
      );

    // 3. Ambil seluruh sub-tes sesi diurutkan berdasarkan urutan
    const allSubTests = await db
      .select()
      .from(sessionSubTests)
      .where(eq(sessionSubTests.session_id, currentSubTest.session_id))
      .orderBy(asc(sessionSubTests.urutan));

    // Cari sub-tes berikutnya yang urutannya lebih besar
    const nextSubTest = allSubTests.find((st) => st.urutan > currentSubTest.urutan);

    if (nextSubTest) {
      // Aktifkan sub-tes berikutnya
      await db
        .update(participantSubTests)
        .set({
          status: "SEDANG_MENGERJAKAN",
          waktu_mulai: now,
        })
        .where(
          and(
            eq(participantSubTests.session_participant_id, resolvedParticipantId),
            eq(participantSubTests.session_sub_test_id, nextSubTest.id)
          )
        );

      return {
        is_all_completed: false,
        completed_sub_test_id: subTestId,
        next_sub_test: {
          id: nextSubTest.id,
          jenis_tes: nextSubTest.jenis_tes,
          urutan: nextSubTest.urutan,
          durasi_menit: nextSubTest.durasi_menit,
          status: "SEDANG_MENGERJAKAN",
        },
      };
    } else {
      // Tidak ada sub-tes lagi, selesaikan seluruh sesi ujian
      await this.submitExam(userId, resolvedParticipantId, userRole);

      return {
        is_all_completed: true,
        completed_sub_test_id: subTestId,
        participant_status: "SELESAI",
      };
    }
  }
}
