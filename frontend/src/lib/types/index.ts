/**
 * Data Contracts & TypeScript Types — Sistem Asesmen ASN
 */

export type Role = "ADMIN" | "PESERTA";

export type JenjangJabatan = "PELAKSANA" | "PENGAWAS" | "ADMINISTRATOR" | "JPT";

export type KategoriKompetensi = "MANAJERIAL" | "SOSIO_KULTURAL";

export type SessionStatus = "DRAFT" | "BERJALAN" | "SELESAI";

export type TujuanAsesmen =
  | "PEMETAAN_DALAM_JABATAN"
  | "PROYEKSI_JABATAN_LEBIH_TINGGI"
  | "PENDALAMAN_SUKSESOR"
  | "KENAIKAN_KELAS_JABATAN"
  | "SELEKSI_MUTASI_ANTAR_INSTANSI"
  | string;

export const TUJUAN_ASESMEN_LABELS: Record<string, string> = {
  PEMETAAN_DALAM_JABATAN: "Pemetaan dalam jabatan",
  PROYEKSI_JABATAN_LEBIH_TINGGI: "Proyeksi pada jabatan yang lebih tinggi",
  PENDALAMAN_SUKSESOR: "Pendalaman suksesor",
  KENAIKAN_KELAS_JABATAN: "Kenaikan kelas jabatan",
  SELEKSI_MUTASI_ANTAR_INSTANSI: "Seleksi mutasi antar instansi",
};

export type JenisTes =
  | "MANAJERIAL"
  | "POTENSI"
  | "TEKNIS";

export const JENIS_TES_LABELS: Record<JenisTes, string> = {
  MANAJERIAL: "Kompetensi Manajerial & Sosial Kultural",
  POTENSI: "Tes Potensi",
  TEKNIS: "Kompetensi Teknis",
};

export interface TestModule {
  id: number;
  kode: string;
  nama: string;
  jenis_tes: JenisTes;
  target_level?: number | null;
  deskripsi?: string | null;
  durasi_menit_default: number;
  created_at?: string;
}

export interface SessionSubTest {
  id?: number;
  session_id?: number;
  test_module_id?: number | null;
  jenis_tes: JenisTes;
  urutan: number;
  durasi_menit: number;
  nama_modul?: string | null;
  kode_modul?: string | null;
  status?: "BELUM_MULAI" | "SEDANG_MENGERJAKAN" | "SELESAI";
  waktu_mulai?: string | null;
  waktu_selesai?: string | null;
}

export type ParticipantStatus = "TERDAFTAR" | "SEDANG_MENGERJAKAN" | "SELESAI";

export type KategoriKelulusan =
  | "OPTIMAL"
  | "CUKUP_OPTIMAL"
  | "KURANG_OPTIMAL"
  | "MS"
  | "MMS"
  | "KMS"
  | string;

export type ModeJpm = "PROYEKSI" | "PENGISIAN_JABATAN";

export const MODE_JPM_LABELS: Record<ModeJpm, string> = {
  PROYEKSI: "Proyeksi (Optimal / Cukup Optimal / Kurang Optimal)",
  PENGISIAN_JABATAN: "Pengisian Jabatan (MS / MMS / KMS)",
};

export interface User {
  id: number;
  nip: string;
  nama: string;
  gelar_depan?: string | null;
  gelar_belakang?: string | null;
  email: string | null;
  role: Role;
  jabatan: string;
  instansi: string;
  unit_kerja: string;
  unit_kerja_id?: string | null;
  jenjang_jabatan?: JenjangJabatan | string | null;
  jenjang_jabatan_id?: number | null;
  jenjang_jabatan_nama?: string | null;
  created_at: string;
  updated_at?: string;
}

/**
 * Format nama lengkap dengan gelar depan dan gelar belakang
 */
export function formatNamaGelar(u?: {
  nama?: string | null;
  gelar_depan?: string | null;
  gelar_belakang?: string | null;
} | null): string {
  if (!u) return "";
  const nama = (u.nama || "").trim();
  const depan = (u.gelar_depan || "").trim();
  const belakang = (u.gelar_belakang || "").trim();

  let res = nama;
  if (depan) res = `${depan} ${res}`;
  if (belakang) res = `${res}, ${belakang}`;
  return res.trim();
}

export interface UnitKerja {
  id: string;
  nama: string;
  created_at: string | null;
  updated_at: string | null;
  total_pegawai?: number;
}

export interface MasterJabatan {
  id: number;
  kode: string;
  nama: string;
  kelompok_jabatan: "JPT" | "ADMINISTRASI" | "JF_KEAHLIAN" | "JF_KETERAMPILAN" | string;
  level_standar_umum: number;
  urutan?: number;
}

export interface CompetencyIndicator {
  id: number;
  level_id: number;
  nomor_urut: number;
  indikator: string;
}

export interface CompetencyLevel {
  id: number;
  competency_id: number;
  level: number;
  deskripsi: string;
  indicators?: CompetencyIndicator[];
}

export interface JabatanStandard {
  id: number;
  jenjang_jabatan_id: number;
  competency_id: number;
  target_level: number;
  competency_kode?: string;
  competency_nama?: string;
  competency_kategori?: string;
}

export interface Competency {
  id: number;
  kode: string;
  nama: string;
  deskripsi: string;
  kategori: KategoriKompetensi;
  bobot_standar: string;
}

export type TipeSoal = "SJT" | "MULTIPLE_CHOICE" | "LIKERT" | "FORCED_CHOICE";

export const TIPE_SOAL_LABELS: Record<TipeSoal, string> = {
  SJT: "Situational Judgment Test (SJT)",
  MULTIPLE_CHOICE: "Pilihan Ganda (1 Kunci Benar)",
  FORCED_CHOICE: "Forced Choice (Pilihan A vs B)",
  LIKERT: "Skala Likert Bertingkat",
};

export interface QuestionOption {
  id?: number;
  question_id?: number;
  label: "A" | "B" | "C" | "D" | "E" | string;
  teks_opsi: string;
  bobot_nilai?: number; // Sesuai kolom database MySQL & response API
  bobot?: number; // Alias kompatibilitas
  is_correct?: boolean;
}

export interface Question {
  id: number;
  test_module_id?: number | null;
  competency_id?: number | null;
  indicator_id?: number | null;
  jenis_tes?: JenisTes;
  tipe_soal?: TipeSoal;
  kategori_potensi?: string | null;
  rumpun_teknis?: string | null;
  kode_soal?: string | null;
  skenario_kasus: string;
  kasus?: string; // Alias kompatibilitas
  target_level: number;
  created_at: string;
  competency?: Competency;
  options: QuestionOption[];
}

export interface AssessmentSession {
  id: number;
  kode_sesi: string;
  judul: string;
  deskripsi: string | null;
  waktu_mulai: string;
  waktu_selesai: string;
  durasi_menit: number;
  status: SessionStatus;
  token_sesi?: string | null;
  target_jenjang?: JenjangJabatan | string | null;
  target_jenjang_id?: number | null;
  target_jenjang_nama?: string | null;
  target_level?: number | null;
  tujuan_asesmen?: TujuanAsesmen;
  mode_jpm?: ModeJpm;
  sub_tests?: SessionSubTest[];
  created_at: string;
  total_peserta?: number;
  participants?: SessionParticipant[];
}

export interface SessionParticipant {
  id: number;
  session_id: number;
  user_id: number;
  status: ParticipantStatus;
  waktu_login: string | null;
  waktu_submit: string | null;
  tab_switch_count: number;
  total_score: number | null;
  jpm_percentage: string | null;
  kategori_kelulusan: KategoriKelulusan | null;
  user?: User;
}

export interface ExamStatusResponse {
  participant_id: number;
  status: ParticipantStatus;
  durasi_menit: number;
  sisa_detik: number;
  is_waktu_habis: boolean;
  total_soal: number;
  total_terjawab: number;
  total_ragu: number;
  tab_switch_count: number;
  waktu_mulai: string | null;
  waktu_selesai: string | null;
}

export interface RadarDimensionItem {
  id?: number;
  competency_id?: number;
  kode: string;
  singkatan?: string;
  nama: string;
  deskripsi?: string | null;
  kategori: KategoriKompetensi;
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

export interface GambaranUmumItem {
  klaster_kode: string;
  klaster_nama: string;
  kunci: string;
  narasi: string | null;
}

export interface SaranPengembanganItem {
  competency_id: number;
  kode: string;
  singkatan: string;
  nama: string;
  capaian: number;
  memenuhi: boolean;
  saran_organisasi: string[];
  saran_atasan: string[];
  saran_ybs: string[];
  tantangan_organisasi: string[];
  tantangan_atasan: string[];
  tantangan_ybs: string[];
}

export interface ParticipantReport {
  participant: {
    id: number;
    user_id: number;
    nip: string;
    nama: string;
    email: string | null;
    jabatan: string;
    instansi: string;
    unit_kerja: string;
    jenjang_jabatan: JenjangJabatan;
    status: ParticipantStatus;
    tab_switch_count: number;
    waktu_login: string | null;
    waktu_submit: string | null;
  };
  session: {
    id: number;
    kode_sesi: string;
    judul: string;
    durasi_menit: number;
    tujuan_asesmen?: TujuanAsesmen;
    mode_jpm?: ModeJpm;
    target_jenjang?: string;
  };
  mode_jpm?: ModeJpm;
  summary: {
    total_score: number;
    total_capaian?: number;
    total_standar?: number;
    max_possible_score: number;
    jpm_percentage: number;
    mode_jpm?: ModeJpm;
    kategori_kelulusan: KategoriKelulusan;
    kategori_label: string;
    total_answered: number;
  };
  radar_chart: RadarDimensionItem[];
  gambaran_umum?: GambaranUmumItem[];
  saran_pengembangan?: SaranPengembanganItem[];
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  token?: string;
  user?: any;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
