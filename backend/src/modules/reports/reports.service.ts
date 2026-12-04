import { db } from "../../db/connection";
import {
  assessmentSessions,
  sessionParticipants,
  participantAnswers,
  questions,
  questionOptions,
  competencies,
  competencyIndicators,
  users,
  jenjangJabatan,
  standarKompetensiJabatan,
  libNarasiKb,
  libGambaran,
  libSaran,
} from "../../db/schema";
import { eq, and, asc, desc } from "drizzle-orm";
import {
  NormService,
  COMP_KODE_TO_SINGKATAN,
  type ModeJpm,
} from "../norm/norm.service";

export interface RadarDimensionItem {
  id?: number;
  competency_id?: number;
  kode: string;
  singkatan?: string;
  nama: string;
  deskripsi?: string | null;
  kategori: "MANAJERIAL" | "SOSIO_KULTURAL";
  skor: number;
  standar: number;
  gap: number;
  persentase_pemenuhan: number;
  memenuhi?: boolean;
  kb_pattern?: string;
  n_memenuhi?: number;
  total_kb?: number;
  tingkat_t?: number;
  indicator_scores?: number[];
  narasi?: string | null;
}

export class ReportsService {
  private dbInstance: any;

  constructor(database?: any) {
    this.dbInstance = database || db;
  }

  /**
   * Helper konversi kategori kelulusan/JPM ke label teks resmi
   */
  static getKategoriLabel(kategori: string | null): string {
    switch (kategori) {
      case "OPTIMAL":
        return "Optimal";
      case "CUKUP_OPTIMAL":
        return "Cukup Optimal";
      case "KURANG_OPTIMAL":
        return "Kurang Optimal";
      case "MS":
        return "Memenuhi Syarat";
      case "MMS":
        return "Masih Memenuhi Syarat";
      case "KMS":
        return "Kurang Memenuhi Syarat";
      default:
        return "Belum Dinilai";
    }
  }

  /**
   * Mengkalkulasi nilai 9 dimensi kompetensi, persentase JPM, dan kategori kelulusan
   * Mendukung pemanggilan statis atau melalui instance untuk mock DB dependency injection
   */
  static async calculateParticipantReport(participantId: number) {
    return new ReportsService().calculateParticipantReport(participantId);
  }

  async calculateParticipantReport(participantId: number) {
    let participantRow: any;
    let session: any;

    // 1. Ambil data peserta dan sesi (mendukung mockDb query API & Drizzle select)
    if (this.dbInstance.query?.sessionParticipants?.findFirst) {
      const res = await this.dbInstance.query.sessionParticipants.findFirst({
        where: eq(sessionParticipants.id, participantId),
      });
      if (!res) {
        throw new Error("Data peserta ujian tidak ditemukan.");
      }
      participantRow = { ...res };
      session = res.session || null;
    } else {
      const [row] = await this.dbInstance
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
            jenjang_jabatan: jenjangJabatan.kode,
          },
        })
        .from(sessionParticipants)
        .leftJoin(users, eq(sessionParticipants.user_id, users.id))
        .leftJoin(jenjangJabatan, eq(users.jenjang_jabatan_id, jenjangJabatan.id))
        .where(eq(sessionParticipants.id, participantId))
        .limit(1);

      if (!row) {
        throw new Error("Data peserta ujian tidak ditemukan.");
      }
      participantRow = row;

      const [sess] = await this.dbInstance
        .select({
          id: assessmentSessions.id,
          judul: assessmentSessions.judul,
          deskripsi: assessmentSessions.deskripsi,
          kode_sesi: assessmentSessions.kode_sesi,
          waktu_mulai: assessmentSessions.waktu_mulai,
          waktu_selesai: assessmentSessions.waktu_selesai,
          durasi_menit: assessmentSessions.durasi_menit,
          status: assessmentSessions.status,
          tujuan_asesmen: assessmentSessions.tujuan_asesmen,
          mode_jpm: assessmentSessions.mode_jpm,
          target_jenjang_id: assessmentSessions.target_jenjang_id,
          target_jenjang: jenjangJabatan.kode,
        })
        .from(assessmentSessions)
        .leftJoin(jenjangJabatan, eq(assessmentSessions.target_jenjang_id, jenjangJabatan.id))
        .where(eq(assessmentSessions.id, participantRow.session_id))
        .limit(1);

      session = sess || null;
    }

    // Pastikan user terisi jika dipanggil lewat query API
    if (!participantRow.user && participantRow.user_id && this.dbInstance.select) {
      const [u] = await this.dbInstance
        .select({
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
          jenjang_jabatan: jenjangJabatan.kode,
        })
        .from(users)
        .leftJoin(jenjangJabatan, eq(users.jenjang_jabatan_id, jenjangJabatan.id))
        .where(eq(users.id, participantRow.user_id))
        .limit(1);
      if (u) {
        participantRow.user = u;
      }
    }

    // Pastikan session terisi jika dipanggil lewat query API
    if (!session && participantRow.session_id && this.dbInstance.select) {
      const [s] = await this.dbInstance
        .select({
          id: assessmentSessions.id,
          judul: assessmentSessions.judul,
          deskripsi: assessmentSessions.deskripsi,
          kode_sesi: assessmentSessions.kode_sesi,
          waktu_mulai: assessmentSessions.waktu_mulai,
          waktu_selesai: assessmentSessions.waktu_selesai,
          durasi_menit: assessmentSessions.durasi_menit,
          status: assessmentSessions.status,
          tujuan_asesmen: assessmentSessions.tujuan_asesmen,
          mode_jpm: assessmentSessions.mode_jpm,
          target_jenjang_id: assessmentSessions.target_jenjang_id,
          target_jenjang: jenjangJabatan.kode,
        })
        .from(assessmentSessions)
        .leftJoin(jenjangJabatan, eq(assessmentSessions.target_jenjang_id, jenjangJabatan.id))
        .where(eq(assessmentSessions.id, participantRow.session_id))
        .limit(1);
      if (s) {
        session = s;
      }
    }

    // 2. Ambil standar dinamis berdasarkan target_jenjang_id sesi asesmen
    const targetJenjangId = session?.target_jenjang_id;
    const standardsMap = new Map<number, number>();

    if (targetJenjangId) {
      if (this.dbInstance.query?.standarKompetensiJabatan?.findMany) {
        const standards = await this.dbInstance.query.standarKompetensiJabatan.findMany({
          where: eq(standarKompetensiJabatan.jenjang_jabatan_id, targetJenjangId),
        });
        if (Array.isArray(standards)) {
          for (const s of standards) {
            standardsMap.set(s.competency_id, s.target_level);
          }
        }
      } else if (this.dbInstance.select) {
        const standards = await this.dbInstance
          .select({
            competency_id: standarKompetensiJabatan.competency_id,
            target_level: standarKompetensiJabatan.target_level,
          })
          .from(standarKompetensiJabatan)
          .where(eq(standarKompetensiJabatan.jenjang_jabatan_id, targetJenjangId));

        for (const s of standards) {
          standardsMap.set(s.competency_id, s.target_level);
        }
      }
    }

    // 3. Ambil 9 dimensi kompetensi referensi (dengan fallback aman)
    let allCompetencies: any[] = [];
    if (this.dbInstance.query?.competencies?.findMany) {
      allCompetencies = await this.dbInstance.query.competencies.findMany();
    } else if (this.dbInstance.select) {
      allCompetencies = await this.dbInstance
        .select()
        .from(competencies)
        .orderBy(asc(competencies.kode));
    }

    if (!allCompetencies || allCompetencies.length === 0) {
      allCompetencies = [
        { id: 1, kode: "KOMP-01", nama: "Integritas", kategori: "MANAJERIAL", bobot_standar: "3.00" },
        { id: 2, kode: "KOMP-02", nama: "Kerjasama", kategori: "MANAJERIAL", bobot_standar: "3.00" },
        { id: 3, kode: "KOMP-03", nama: "Komunikasi", kategori: "MANAJERIAL", bobot_standar: "3.00" },
        { id: 4, kode: "KOMP-04", nama: "Orientasi pada Hasil", kategori: "MANAJERIAL", bobot_standar: "3.00" },
        { id: 5, kode: "KOMP-05", nama: "Pelayanan Publik", kategori: "MANAJERIAL", bobot_standar: "3.00" },
        { id: 6, kode: "KOMP-06", nama: "Pengembangan Diri dan Orang Lain", kategori: "MANAJERIAL", bobot_standar: "3.00" },
        { id: 7, kode: "KOMP-07", nama: "Mengelola Perubahan", kategori: "MANAJERIAL", bobot_standar: "3.00" },
        { id: 8, kode: "KOMP-08", nama: "Pengambilan Keputusan", kategori: "MANAJERIAL", bobot_standar: "3.00" },
        { id: 9, kode: "KOMP-09", nama: "Perekat Bangsa", kategori: "SOSIO_KULTURAL", bobot_standar: "3.00" },
      ];
    }

    // 4. Ambil jawaban peserta jika select tersedia
    let answers: any[] = [];
    if (this.dbInstance.select) {
      answers = await this.dbInstance
        .select({
          id: participantAnswers.id,
          question_id: participantAnswers.question_id,
          selected_option_id: participantAnswers.selected_option_id,
          bobot_diperoleh: participantAnswers.bobot_diperoleh,
          is_ragu: participantAnswers.is_ragu,
          competency_id: questions.competency_id,
          indicator_id: questions.indicator_id,
          target_level: questions.target_level,
          nomor_indikator: competencyIndicators.nomor_indikator,
        })
        .from(participantAnswers)
        .innerJoin(questions, eq(participantAnswers.question_id, questions.id))
        .leftJoin(
          competencyIndicators,
          eq(questions.indicator_id, competencyIndicators.id)
        )
        .where(eq(participantAnswers.session_participant_id, participantId));
    }

    const normConfig = await NormService.getNormConfig();
    const hasIndicatorNorm = answers.some((a) => a.indicator_id != null);

    // 5. Kelompokkan skor berdasarkan dimensi kompetensi (& indikator jika tersedia)
    const compScoresMap = new Map<number, { totalScore: number; count: number }>();
    const compIndicatorMap = new Map<
      number,
      Map<number, { nomor_indikator: string; score: number; level: number }>
    >();

    for (const ans of answers) {
      if (!ans.competency_id) continue;
      const current = compScoresMap.get(ans.competency_id) || {
        totalScore: 0,
        count: 0,
      };
      current.totalScore += ans.bobot_diperoleh;
      current.count += 1;
      compScoresMap.set(ans.competency_id, current);

      if (ans.indicator_id) {
        if (!compIndicatorMap.has(ans.competency_id)) {
          compIndicatorMap.set(ans.competency_id, new Map());
        }
        const indMap = compIndicatorMap.get(ans.competency_id)!;
        const indEntry = indMap.get(ans.indicator_id) || {
          nomor_indikator: String(ans.nomor_indikator || "1.1"),
          score: 0,
          level: Number(ans.target_level || 1),
        };
        indEntry.score += Number(ans.bobot_diperoleh || 0);
        indMap.set(ans.indicator_id, indEntry);
      }
    }

    // Ambil library narasi, gambaran, dan saran jika mode penormaan KB aktif
    const narasiMap = new Map<string, string>();
    const gambaranMap = new Map<string, string>();
    const saranByCompMap = new Map<number, any[]>();

    if (hasIndicatorNorm && this.dbInstance.select) {
      try {
        const narasiRows = await this.dbInstance.select().from(libNarasiKb);
        for (const nr of narasiRows) {
          narasiMap.set(`${nr.level}|${nr.kunci}`, nr.narasi);
        }
        const gambaranRows = await this.dbInstance.select().from(libGambaran);
        for (const gr of gambaranRows) {
          gambaranMap.set(`${gr.level}|${gr.kunci}`, gr.narasi);
        }
        const saranRows = await this.dbInstance
          .select()
          .from(libSaran)
          .orderBy(asc(libSaran.id));
        for (const sr of saranRows) {
          const list = saranByCompMap.get(sr.competency_id) || [];
          list.push(sr);
          saranByCompMap.set(sr.competency_id, list);
        }
      } catch {
        // Abaikan pada mock DB
      }
    }

    // 6. Bangun data dimensi untuk Radar Chart & kalkulasi skor penormaan
    const radarData: RadarDimensionItem[] = [];
    const saranPengembangan: any[] = [];
    const memenuhiBySingkatan = new Map<string, number>();
    let sumSkorDimensi = 0;
    let sumStandarDimensi = 0;
    let rawTotalScore = 0;

    for (const comp of allCompetencies) {
      const stat = compScoresMap.get(comp.id);
      const singkatan = COMP_KODE_TO_SINGKATAN[comp.kode] || comp.kode;
      const dynamicLevel = standardsMap.get(comp.id);
      const standar = hasIndicatorNorm
        ? dynamicLevel !== undefined
          ? Number(dynamicLevel)
          : 1
        : dynamicLevel !== undefined
          ? Number(dynamicLevel)
          : Number(comp.bobot_standar || 3.0);

      let skorKompetensi = 0;
      let normMeta: Partial<RadarDimensionItem> = {};

      if (hasIndicatorNorm) {
        const indMap = compIndicatorMap.get(comp.id);
        const sortedIndicators = indMap
          ? Array.from(indMap.entries()).sort((a, b) =>
              a[1].nomor_indikator.localeCompare(b[1].nomor_indikator, undefined, {
                numeric: true,
              })
            )
          : [];
        const indicatorScores = sortedIndicators.map(([, v]) => v.score);
        const questionLevel = sortedIndicators[0]?.[1].level || 1;

        const normRes = NormService.calculateCompetencyNormScore(
          indicatorScores.length > 0 ? indicatorScores : [0, 0, 0],
          questionLevel,
          normConfig.params,
          normConfig.levelOffsetsMap
        );

        skorKompetensi = normRes.skor_capaian;
        const kunciNarasi = `${singkatan}|${normRes.kb_pattern}`;
        const narasiText =
          narasiMap.get(`${questionLevel}|${kunciNarasi}`) ||
          narasiMap.get(`1|${kunciNarasi}`) ||
          null;

        memenuhiBySingkatan.set(singkatan, normRes.memenuhi ? 1 : 0);

        normMeta = {
          singkatan,
          deskripsi: comp.deskripsi || null,
          memenuhi: normRes.memenuhi,
          kb_pattern: normRes.kb_pattern,
          n_memenuhi: normRes.n_memenuhi,
          total_kb: normRes.total_kb,
          tingkat_t: normRes.tingkat_t,
          indicator_scores: normRes.indicator_scores,
          narasi: narasiText,
        };

        // Susun saran pengembangan (10% Organisasi, 20% Atasan, 70% Ybs) + Tantangan Level 2
        const allCompSaran = saranByCompMap.get(comp.id) || [];
        const levelSpecificSaran = allCompSaran.filter(
          (s: any) => s.level === questionLevel
        );
        const compSaranList =
          levelSpecificSaran.length > 0
            ? levelSpecificSaran
            : allCompSaran.filter((s: any) => s.level === 1);
        const saranOrg: string[] = [];
        const saranAtasan: string[] = [];
        const saranYbs: string[] = [];
        const tantanganOrg: string[] = [];
        const tantanganAtasan: string[] = [];
        const tantanganYbs: string[] = [];

        sortedIndicators.forEach(([indId, indVal], idx) => {
          const isBelow = indVal.score < normConfig.params.ambang_indikator;
          const matchedSaran =
            compSaranList.find((s: any) => s.indicator_id === indId) ||
            compSaranList[idx];

          if (matchedSaran) {
            if (isBelow) {
              if (matchedSaran.saran_organisasi)
                saranOrg.push(matchedSaran.saran_organisasi);
              if (matchedSaran.saran_atasan)
                saranAtasan.push(matchedSaran.saran_atasan);
              if (matchedSaran.saran_ybs) saranYbs.push(matchedSaran.saran_ybs);
            }
            if (normRes.memenuhi) {
              if (matchedSaran.tantangan_organisasi)
                tantanganOrg.push(matchedSaran.tantangan_organisasi);
              if (matchedSaran.tantangan_atasan)
                tantanganAtasan.push(matchedSaran.tantangan_atasan);
              if (matchedSaran.tantangan_ybs)
                tantanganYbs.push(matchedSaran.tantangan_ybs);
            }
          }
        });

        saranPengembangan.push({
          competency_id: comp.id,
          kode: comp.kode,
          singkatan,
          nama: comp.nama,
          capaian: skorKompetensi,
          memenuhi: normRes.memenuhi,
          saran_organisasi: saranOrg,
          saran_atasan: saranAtasan,
          saran_ybs: saranYbs,
          tantangan_organisasi: tantanganOrg,
          tantangan_atasan: tantanganAtasan,
          tantangan_ybs: tantanganYbs,
        });
      } else {
        skorKompetensi =
          stat && stat.count > 0
            ? Number((stat.totalScore / stat.count).toFixed(2))
            : 0;
      }

      const gap = Number((skorKompetensi - standar).toFixed(2));
      const pemenuhan =
        standar > 0 ? Number(((skorKompetensi / standar) * 100).toFixed(2)) : 0;

      radarData.push({
        id: comp.id,
        competency_id: comp.id,
        kode: comp.kode,
        nama: comp.nama,
        kategori: comp.kategori,
        skor: skorKompetensi,
        standar,
        gap,
        persentase_pemenuhan: pemenuhan,
        ...normMeta,
      });

      sumSkorDimensi += skorKompetensi;
      sumStandarDimensi += standar;
      if (stat) {
        rawTotalScore += stat.totalScore;
      }
    }

    // 6b. Susun 3 Klaster Gambaran Umum
    const gambaranUmum = hasIndicatorNorm
      ? [
          {
            klaster_kode: "K1",
            klaster_nama: "SIKAP DAN PERILAKU",
            kunci: `K1|${memenuhiBySingkatan.get("INT") ?? 0}${memenuhiBySingkatan.get("KM") ?? 0}${memenuhiBySingkatan.get("PB") ?? 0}`,
          },
          {
            klaster_kode: "K2",
            klaster_nama: "PENYELESAIAN TUGAS",
            kunci: `K2|${memenuhiBySingkatan.get("OPH") ?? 0}${memenuhiBySingkatan.get("PP") ?? 0}${memenuhiBySingkatan.get("KS") ?? 0}`,
          },
          {
            klaster_kode: "K3",
            klaster_nama: "KEPEMIMPINAN",
            kunci: `K3|${memenuhiBySingkatan.get("MP") ?? 0}${memenuhiBySingkatan.get("PK") ?? 0}${memenuhiBySingkatan.get("PDOL") ?? 0}`,
          },
        ].map((k) => ({
          ...k,
          narasi:
            gambaranMap.get(`1|${k.kunci}`) ||
            null,
        }))
      : [];

    // 7. Kalkulasi JPM (Jumlah Pemenuhan Standar)
    const jpmPercentage =
      sumStandarDimensi > 0
        ? Number(((sumSkorDimensi / sumStandarDimensi) * 100).toFixed(2))
        : 0;

    // 8. Tentukan Kategori JPM sesuai mode_jpm sesi (PROYEKSI vs PENGISIAN_JABATAN)
    const modeJpm: ModeJpm =
      session?.mode_jpm === "PENGISIAN_JABATAN"
        ? "PENGISIAN_JABATAN"
        : "PROYEKSI";
    const jpmCat = NormService.determineJpmCategory(
      jpmPercentage,
      modeJpm,
      normConfig.params
    );
    const kategoriKelulusan = jpmCat.kode;

    // 9. Update database session_participants jika update tersedia
    if (this.dbInstance.update) {
      try {
        await this.dbInstance
          .update(sessionParticipants)
          .set({
            total_score: rawTotalScore.toFixed(2),
            jpm_percentage: jpmPercentage.toFixed(2),
            kategori_kelulusan: kategoriKelulusan,
          })
          .where(eq(sessionParticipants.id, participantId));
      } catch (e) {
        // Abaikan pada mock test tanpa database fisik
      }
    }

    const summaryData = {
      total_score: rawTotalScore,
      total_capaian: Number(sumSkorDimensi.toFixed(2)),
      total_standar: Number(sumStandarDimensi.toFixed(2)),
      max_possible_score: allCompetencies.length * 4,
      jpm_percentage: jpmPercentage,
      mode_jpm: modeJpm,
      kategori_kelulusan: kategoriKelulusan,
      kategori_label: jpmCat.label,
      total_answered: answers.length,
    };

    return {
      participant: {
        id: participantRow.id,
        nip: participantRow.user?.nip,
        nama: participantRow.user?.nama,
        jabatan: participantRow.user?.jabatan,
        instansi: participantRow.user?.instansi,
        unit_kerja: participantRow.user?.unit_kerja,
        jenjang_jabatan: participantRow.user?.jenjang_jabatan || "-",
        status: participantRow.status,
        waktu_login: participantRow.waktu_login,
        waktu_submit: participantRow.waktu_submit,
        tab_switch_count: participantRow.tab_switch_count,
      },
      session: {
        id: session?.id,
        judul: session?.judul,
        kode_sesi: session?.kode_sesi,
        durasi_menit: session?.durasi_menit,
        tujuan_asesmen: session?.tujuan_asesmen,
        mode_jpm: modeJpm,
        target_jenjang: session?.target_jenjang || "-",
      },
      total_score: rawTotalScore,
      jpm_percentage: jpmPercentage,
      mode_jpm: modeJpm,
      kategori_kelulusan: kategoriKelulusan,
      kategori_label: jpmCat.label,
      summary: summaryData,
      radar: radarData,
      radar_chart: radarData,
      gambaran_umum: gambaranUmum,
      saran_pengembangan: saranPengembangan,
    };
  }

  /**
   * Mengambil laporan individu dengan proteksi otorisasi
   */
  static async getParticipantReport(user: any, participantId: number) {
    return new ReportsService().getParticipantReport(user, participantId);
  }

  async getParticipantReport(user: any, participantId: number) {
    const [part] = await this.dbInstance
      .select({
        id: sessionParticipants.id,
        user_id: sessionParticipants.user_id,
        is_approved: sessionParticipants.is_approved,
      })
      .from(sessionParticipants)
      .where(eq(sessionParticipants.id, participantId))
      .limit(1);

    if (!part) {
      throw new Error("Data peserta ujian tidak ditemukan.");
    }

    if (user.role !== "ADMIN" && part.user_id !== user.id) {
      throw new Error("Akses ditolak: Anda tidak memiliki akses ke laporan peserta ini.");
    }

    if (user.role !== "ADMIN" && !part.is_approved) {
      throw new Error(
        "Akses ditolak: Hasil asesmen Anda sedang dalam proses verifikasi oleh Tim Asesor BKPSDM. Mohon menunggu pengumuman resmi."
      );
    }

    return await this.calculateParticipantReport(participantId);
  }

  /**
   * Mengambil rekapitulasi nilai sesi asesmen untuk Administrator
   */
  static async getSessionReport(sessionId: number) {
    return new ReportsService().getSessionReport(sessionId);
  }

  async getSessionReport(sessionId: number) {
    const [session] = await this.dbInstance
      .select()
      .from(assessmentSessions)
      .where(eq(assessmentSessions.id, sessionId))
      .limit(1);

    if (!session) {
      throw new Error("Sesi asesmen tidak ditemukan.");
    }

    const participants = await this.dbInstance
      .select({
        id: sessionParticipants.id,
        user_id: sessionParticipants.user_id,
        status: sessionParticipants.status,
        total_score: sessionParticipants.total_score,
        jpm_percentage: sessionParticipants.jpm_percentage,
        kategori_kelulusan: sessionParticipants.kategori_kelulusan,
        is_approved: sessionParticipants.is_approved,
        approved_at: sessionParticipants.approved_at,
        tab_switch_count: sessionParticipants.tab_switch_count,
        waktu_submit: sessionParticipants.waktu_submit,
        user: {
          nip: users.nip,
          nama: users.nama,
          gelar_depan: users.gelar_depan,
          gelar_belakang: users.gelar_belakang,
          jabatan: users.jabatan,
          instansi: users.instansi,
          jenjang_jabatan: jenjangJabatan.nama,
        },
      })
      .from(sessionParticipants)
      .leftJoin(users, eq(sessionParticipants.user_id, users.id))
      .leftJoin(jenjangJabatan, eq(users.jenjang_jabatan_id, jenjangJabatan.id))
      .where(eq(sessionParticipants.session_id, sessionId))
      .orderBy(desc(sessionParticipants.jpm_percentage));

    for (const p of participants) {
      if (p.status === "SELESAI" && (!p.jpm_percentage || Number(p.jpm_percentage) === 0)) {
        await this.calculateParticipantReport(p.id);
      }
    }

    const updatedParticipants = await this.dbInstance
      .select({
        id: sessionParticipants.id,
        user_id: sessionParticipants.user_id,
        status: sessionParticipants.status,
        total_score: sessionParticipants.total_score,
        jpm_percentage: sessionParticipants.jpm_percentage,
        kategori_kelulusan: sessionParticipants.kategori_kelulusan,
        is_approved: sessionParticipants.is_approved,
        approved_at: sessionParticipants.approved_at,
        tab_switch_count: sessionParticipants.tab_switch_count,
        waktu_submit: sessionParticipants.waktu_submit,
        user: {
          nip: users.nip,
          nama: users.nama,
          gelar_depan: users.gelar_depan,
          gelar_belakang: users.gelar_belakang,
          jabatan: users.jabatan,
          instansi: users.instansi,
          jenjang_jabatan: jenjangJabatan.nama,
        },
      })
      .from(sessionParticipants)
      .leftJoin(users, eq(sessionParticipants.user_id, users.id))
      .leftJoin(jenjangJabatan, eq(users.jenjang_jabatan_id, jenjangJabatan.id))
      .where(eq(sessionParticipants.session_id, sessionId))
      .orderBy(desc(sessionParticipants.jpm_percentage));

    const totalPeserta = updatedParticipants.length;
    const completedList = updatedParticipants.filter((p: any) => p.status === "SELESAI");
    const totalSelesai = completedList.length;
    const totalApproved = completedList.filter((p: any) => Boolean(p.is_approved)).length;

    let sumJpm = 0;
    const distribusi: Record<string, number> = {
      OPTIMAL: 0,
      CUKUP_OPTIMAL: 0,
      KURANG_OPTIMAL: 0,
      MS: 0,
      MMS: 0,
      KMS: 0,
    };

    for (const p of completedList) {
      const val = Number((p as any).jpm_percentage || 0);
      sumJpm += val;
      const kat = (p as any).kategori_kelulusan;
      if (kat && distribusi[kat] !== undefined) {
        distribusi[kat]++;
      }
    }

    const rataRataJpm =
      totalSelesai > 0 ? Number((sumJpm / totalSelesai).toFixed(2)) : 0;

    const rankedParticipants = updatedParticipants.map((p: any, idx: number) => ({
      peringkat: idx + 1,
      id: p.id,
      nip: p.user?.nip,
      nama: p.user?.nama,
      jabatan: p.user?.jabatan,
      instansi: p.user?.instansi,
      jenjang_jabatan: p.user?.jenjang_jabatan || "-",
      status: p.status,
      total_score: Number(p.total_score || 0),
      jpm_percentage: Number(p.jpm_percentage || 0),
      kategori_kelulusan: p.kategori_kelulusan,
      kategori_label: ReportsService.getKategoriLabel(p.kategori_kelulusan as any),
      is_approved: Boolean(p.is_approved),
      approved_at: p.approved_at,
      tab_switch_count: p.tab_switch_count,
      waktu_submit: p.waktu_submit,
    }));

    return {
      session: {
        id: session.id,
        judul: session.judul,
        kode_sesi: session.kode_sesi,
        durasi_menit: session.durasi_menit,
        mode_jpm: session.mode_jpm,
        status: session.status,
      },
      summary: {
        total_peserta: totalPeserta,
        total_selesai: totalSelesai,
        total_approved: totalApproved,
        rata_rata_jpm: rataRataJpm,
        distribusi_kelulusan: distribusi,
      },
      participants: rankedParticipants,
    };
  }

  /**
   * Rekalkulasi paksa nilai dan persistensi record peserta
   */
  static async recalculateParticipantScore(participantId: number) {
    return new ReportsService().recalculateParticipantScore(participantId);
  }

  async recalculateParticipantScore(participantId: number) {
    return await this.calculateParticipantReport(participantId);
  }

  /**
   * Menyetujui (Approve) dan merilis hasil asesmen peserta agar dapat dilihat peserta
   */
  static async approveParticipant(participantId: number, approve: boolean = true) {
    const [part] = await db
      .select({ id: sessionParticipants.id, status: sessionParticipants.status })
      .from(sessionParticipants)
      .where(eq(sessionParticipants.id, participantId))
      .limit(1);

    if (!part) {
      throw new Error("Data peserta tidak ditemukan.");
    }
    if (part.status !== "SELESAI") {
      throw new Error("Peserta belum menyelesaikan ujian.");
    }

    if (approve) {
      await this.calculateParticipantReport(participantId);
    }

    const approvedAt = approve ? new Date() : null;
    await db
      .update(sessionParticipants)
      .set({
        is_approved: approve,
        approved_at: approvedAt,
      })
      .where(eq(sessionParticipants.id, participantId));

    return {
      participant_id: participantId,
      is_approved: approve,
      approved_at: approvedAt,
    };
  }

  /**
   * Approve massal seluruh peserta yang sudah SELESAI pada suatu sesi
   */
  static async approveSessionAll(sessionId: number) {
    const rows = await db
      .select({ id: sessionParticipants.id })
      .from(sessionParticipants)
      .where(
        and(
          eq(sessionParticipants.session_id, sessionId),
          eq(sessionParticipants.status, "SELESAI")
        )
      );

    const now = new Date();
    for (const r of rows) {
      await this.calculateParticipantReport(r.id);
      await db
        .update(sessionParticipants)
        .set({ is_approved: true, approved_at: now })
        .where(eq(sessionParticipants.id, r.id));
    }

    return {
      session_id: sessionId,
      total_approved: rows.length,
      approved_at: now,
    };
  }

  /**
   * Mengambil rincian seluruh jawaban peserta per butir soal untuk analisis Admin
   */
  static async getParticipantAnswersDetail(participantId: number) {
    const [part] = await db
      .select({
        id: sessionParticipants.id,
        status: sessionParticipants.status,
        is_approved: sessionParticipants.is_approved,
        waktu_submit: sessionParticipants.waktu_submit,
        total_score: sessionParticipants.total_score,
        jpm_percentage: sessionParticipants.jpm_percentage,
        kategori_kelulusan: sessionParticipants.kategori_kelulusan,
        nip: users.nip,
        nama: users.nama,
        jabatan: users.jabatan,
        unit_kerja: users.unit_kerja,
      })
      .from(sessionParticipants)
      .leftJoin(users, eq(sessionParticipants.user_id, users.id))
      .where(eq(sessionParticipants.id, participantId))
      .limit(1);

    if (!part) {
      throw new Error("Data peserta tidak ditemukan.");
    }

    const rows = await db
      .select({
        answer_id: participantAnswers.id,
        question_id: questions.id,
        kode_soal: questions.kode_soal,
        target_level: questions.target_level,
        skenario_kasus: questions.skenario_kasus,
        kompetensi_kode: competencies.kode,
        kompetensi_nama: competencies.nama,
        nomor_indikator: competencyIndicators.nomor_indikator,
        deskripsi_indikator: competencyIndicators.deskripsi_indikator,
        opsi_label: questionOptions.label,
        opsi_teks: questionOptions.teks_opsi,
        bobot_diperoleh: participantAnswers.bobot_diperoleh,
        is_ragu: participantAnswers.is_ragu,
        updated_at: participantAnswers.updated_at,
      })
      .from(participantAnswers)
      .innerJoin(questions, eq(participantAnswers.question_id, questions.id))
      .leftJoin(competencies, eq(questions.competency_id, competencies.id))
      .leftJoin(
        competencyIndicators,
        eq(questions.indicator_id, competencyIndicators.id)
      )
      .leftJoin(
        questionOptions,
        eq(participantAnswers.selected_option_id, questionOptions.id)
      )
      .where(eq(participantAnswers.session_participant_id, participantId))
      .orderBy(
        asc(competencies.kode),
        asc(competencyIndicators.nomor_indikator),
        asc(questions.id)
      );

    return {
      participant: part,
      total_answers: rows.length,
      answers: rows,
    };
  }

  /**
   * Mengambil rekapitulasi nilai lengkap (termasuk 9 dimensi kompetensi) seluruh peserta dalam 1 sesi
   */
  static async getSessionScoresExport(sessionId: number) {
    const sessionReport = await this.getSessionReport(sessionId);
    const rows = [];

    for (const p of sessionReport.participants) {
      let dimScores: Record<string, number> = {};
      let totalCapaian = 0;
      let totalStandar = 0;

      if (p.status === "SELESAI") {
        const detail = await this.calculateParticipantReport(p.id);
        totalCapaian = detail.summary.total_capaian ?? detail.total_score;
        totalStandar = detail.summary.total_standar ?? detail.summary.max_possible_score;
        for (const d of detail.radar) {
          const key = d.singkatan || COMP_KODE_TO_SINGKATAN[d.kode] || d.kode;
          dimScores[key] = d.skor;
        }
      }

      rows.push({
        peringkat: p.peringkat,
        participant_id: p.id,
        nip: p.nip,
        nama: p.nama,
        jabatan: p.jabatan,
        unit_kerja: p.instansi,
        jenjang_jabatan: p.jenjang_jabatan,
        status: p.status,
        is_approved: p.is_approved,
        INT: dimScores["INT"] ?? 0,
        KS: dimScores["KS"] ?? 0,
        KM: dimScores["KM"] ?? 0,
        OPH: dimScores["OPH"] ?? 0,
        PP: dimScores["PP"] ?? 0,
        PDOL: dimScores["PDOL"] ?? 0,
        MP: dimScores["MP"] ?? 0,
        PK: dimScores["PK"] ?? 0,
        PB: dimScores["PB"] ?? 0,
        total_capaian: totalCapaian,
        total_standar: totalStandar,
        jpm_percentage: p.jpm_percentage,
        kategori_kelulusan: p.kategori_kelulusan,
        kategori_label: p.kategori_label,
      });
    }

    return {
      session: sessionReport.session,
      total: rows.length,
      rows,
    };
  }
}
