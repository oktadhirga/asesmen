import {
  mysqlTable,
  int,
  varchar,
  text,
  mysqlEnum,
  timestamp,
  decimal,
  boolean,
  foreignKey,
  index,
} from "drizzle-orm/mysql-core";
import { relations } from "drizzle-orm";

// 1. Jenjang Jabatan (14 Tingkatan Jabatan ASN berdasarkan PermenPANRB No. 38 Tahun 2017)
export const jenjangJabatan = mysqlTable("jenjang_jabatan", {
  id: int("id").primaryKey().autoincrement(),
  kode: varchar("kode", { length: 50 }).notNull().unique(), // e.g. "JF_AHLI_UTAMA", "JPT_MADYA"
  nama: varchar("nama", { length: 255 }).notNull(),
  kelompok_jabatan: varchar("kelompok_jabatan", { length: 100 }).notNull(), // e.g. "JPT", "JA", "JF"
  level_standar_umum: int("level_standar_umum").notNull(), // 1 - 5
  urutan: int("urutan").default(0),
  created_at: timestamp("created_at").defaultNow(),
});

// 1b. Unit Kerja (Organisasi / Perangkat Daerah dari SIMPEG)
export const unitKerja = mysqlTable("unit_kerja", {
  id: varchar("id", { length: 50 }).primaryKey(), // e.g. "0100000000", "1000000000"
  nama: varchar("nama", { length: 255 }).notNull(),
  created_at: timestamp("created_at").defaultNow(),
  updated_at: timestamp("updated_at").defaultNow().onUpdateNow(),
});

// 2. Users (ASN & Admin/Asesor)
export const users = mysqlTable(
  "users",
  {
    id: int("id").primaryKey().autoincrement(),
    nip: varchar("nip", { length: 50 }).notNull().unique(),
    nama: varchar("nama", { length: 255 }).notNull(),
    gelar_depan: varchar("gelar_depan", { length: 50 }),
    gelar_belakang: varchar("gelar_belakang", { length: 50 }),
    email: varchar("email", { length: 255 }),
    password_hash: varchar("password_hash", { length: 255 }).notNull(),
    role: mysqlEnum("role", ["ADMIN", "PESERTA"]).default("PESERTA").notNull(),
    jabatan: varchar("jabatan", { length: 255 }),
    instansi: varchar("instansi", { length: 255 }),
    unit_kerja: varchar("unit_kerja", { length: 255 }),
    unit_kerja_id: varchar("unit_kerja_id", { length: 50 }),
    jenjang_jabatan_id: int("jenjang_jabatan_id"),
    tempat_lahir: varchar("tempat_lahir", { length: 100 }),
    tanggal_lahir: varchar("tanggal_lahir", { length: 20 }),
    jenis_kelamin: varchar("jenis_kelamin", { length: 10 }),
    pangkat: varchar("pangkat", { length: 100 }),
    golongan: varchar("golongan", { length: 50 }),
    tmt_golongan: varchar("tmt_golongan", { length: 20 }),
    tmt_jabatan: varchar("tmt_jabatan", { length: 20 }),
    rumpun: varchar("rumpun", { length: 100 }),
    tingkat_pendidikan: varchar("tingkat_pendidikan", { length: 50 }),
    pendidikan: varchar("pendidikan", { length: 255 }),
    masa_kerja: varchar("masa_kerja", { length: 100 }),
    created_at: timestamp("created_at").defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "fk_users_jenjang",
      columns: [table.jenjang_jabatan_id],
      foreignColumns: [jenjangJabatan.id],
    }),
    foreignKey({
      name: "fk_users_unit_kerja",
      columns: [table.unit_kerja_id],
      foreignColumns: [unitKerja.id],
    }),
    index("idx_users_email").on(table.email),
  ]
);

// 3. Competencies (PermenPANRB 38/2017: 8 Manajerial + 1 Sosio Kultural)
export const competencies = mysqlTable("competencies", {
  id: int("id").primaryKey().autoincrement(),
  kode: varchar("kode", { length: 50 }).notNull().unique(),
  nama: varchar("nama", { length: 255 }).notNull(),
  kategori: mysqlEnum("kategori", ["MANAJERIAL", "SOSIO_KULTURAL"]).notNull(),
  deskripsi: text("deskripsi"),
  bobot_standar: decimal("bobot_standar", { precision: 4, scale: 2 }).default("3.00"),
});

// 4. Standar Kompetensi Jabatan (Matriks Target Level per Jenjang Jabatan & Kompetensi)
export const standarKompetensiJabatan = mysqlTable(
  "standar_kompetensi_jabatan",
  {
    id: int("id").primaryKey().autoincrement(),
    jenjang_jabatan_id: int("jenjang_jabatan_id").notNull(),
    competency_id: int("competency_id").notNull(),
    target_level: int("target_level").notNull(), // 1 - 5
    created_at: timestamp("created_at").defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "fk_skj_jenjang",
      columns: [table.jenjang_jabatan_id],
      foreignColumns: [jenjangJabatan.id],
    }),
    foreignKey({
      name: "fk_skj_competency",
      columns: [table.competency_id],
      foreignColumns: [competencies.id],
    }),
  ]
);

// 5. Competency Levels (Deskripsi Level 1 - 5 untuk Tiap Dimensi Kompetensi)
export const competencyLevels = mysqlTable(
  "competency_levels",
  {
    id: int("id").primaryKey().autoincrement(),
    competency_id: int("competency_id").notNull(),
    level: int("level").notNull(), // 1 - 5
    nama_level: varchar("nama_level", { length: 255 }).notNull(),
    deskripsi: text("deskripsi").notNull(),
    created_at: timestamp("created_at").defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "fk_cl_competency",
      columns: [table.competency_id],
      foreignColumns: [competencies.id],
    }),
  ]
);

// 6. Competency Indicators (Indikator Perilaku Per Level Kompetensi - 135 Butir)
export const competencyIndicators = mysqlTable(
  "competency_indicators",
  {
    id: int("id").primaryKey().autoincrement(),
    competency_level_id: int("competency_level_id").notNull(),
    nomor_indikator: varchar("nomor_indikator", { length: 50 }).notNull(), // e.g. "1.1", "1.2", "2.1"
    deskripsi_indikator: text("deskripsi_indikator").notNull(),
    created_at: timestamp("created_at").defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "fk_ci_level",
      columns: [table.competency_level_id],
      foreignColumns: [competencyLevels.id],
    }),
  ]
);

// 6b. Test Modules / Paket Modul Soal (Manajerial, Potensi, Teknis)
export const testModules = mysqlTable("test_modules", {
  id: int("id").primaryKey().autoincrement(),
  kode: varchar("kode", { length: 50 }).notNull().unique(),
  nama: varchar("nama", { length: 255 }).notNull(),
  jenis_tes: mysqlEnum("jenis_tes", [
    "MANAJERIAL",
    "POTENSI",
    "TEKNIS",
  ]).notNull(),
  target_level: int("target_level"), // 1 - 5 untuk Manajerial
  deskripsi: text("deskripsi"),
  durasi_menit_default: int("durasi_menit_default").default(60).notNull(),
  created_at: timestamp("created_at").defaultNow(),
});

// 7. Questions (Multi-format: SJT, Multiple Choice, Likert, Forced Choice)
export const questions = mysqlTable(
  "questions",
  {
    id: int("id").primaryKey().autoincrement(),
    test_module_id: int("test_module_id").references(() => testModules.id),
    competency_id: int("competency_id").references(() => competencies.id),
    indicator_id: int("indicator_id").references(() => competencyIndicators.id),
    jenis_tes: mysqlEnum("jenis_tes", [
      "MANAJERIAL",
      "POTENSI",
      "TEKNIS",
    ])
      .default("MANAJERIAL")
      .notNull(),
    tipe_soal: mysqlEnum("tipe_soal", [
      "SJT",
      "MULTIPLE_CHOICE",
      "LIKERT",
      "FORCED_CHOICE",
    ])
      .default("SJT")
      .notNull(),
    kategori_potensi: varchar("kategori_potensi", { length: 100 }),
    rumpun_teknis: varchar("rumpun_teknis", { length: 255 }),
    kode_soal: varchar("kode_soal", { length: 50 }),
    skenario_kasus: text("skenario_kasus").notNull(),
    target_level: int("target_level").default(1),
    created_at: timestamp("created_at").defaultNow(),
  },
  (table) => [
    index("idx_q_jenis_level").on(table.jenis_tes, table.target_level),
    index("idx_q_competency").on(table.competency_id),
    index("idx_q_indicator").on(table.indicator_id),
    index("idx_q_module").on(table.test_module_id),
  ]
);

// 7b. Test Module Questions (Many-to-Many Pivot: Paket Modul <-> Butir Soal)
export const testModuleQuestions = mysqlTable(
  "test_module_questions",
  {
    id: int("id").primaryKey().autoincrement(),
    test_module_id: int("test_module_id")
      .references(() => testModules.id, { onDelete: "cascade" })
      .notNull(),
    question_id: int("question_id")
      .references(() => questions.id, { onDelete: "cascade" })
      .notNull(),
    nomor_urut: int("nomor_urut").default(1).notNull(),
    created_at: timestamp("created_at").defaultNow(),
  },
  (table) => [
    index("idx_tmq_module").on(table.test_module_id),
    index("idx_tmq_question").on(table.question_id),
  ]
);

// 8. Question Options (Opsi berbobot dan/atau kunci jawaban)
export const questionOptions = mysqlTable("question_options", {
  id: int("id").primaryKey().autoincrement(),
  question_id: int("question_id").references(() => questions.id),
  label: varchar("label", { length: 5 }).notNull(), // A, B, C, D, E
  teks_opsi: text("teks_opsi").notNull(),
  bobot_nilai: int("bobot_nilai").default(0).notNull(), // 1, 2, 3, 4 atau 0
  is_correct: boolean("is_correct").default(false).notNull(),
});

// 9. Assessment Sessions
export const assessmentSessions = mysqlTable(
  "assessment_sessions",
  {
    id: int("id").primaryKey().autoincrement(),
    judul: varchar("judul", { length: 255 }).notNull(),
    deskripsi: text("deskripsi"),
    kode_sesi: varchar("kode_sesi", { length: 50 }).notNull().unique(),
    token_sesi: varchar("token_sesi", { length: 20 }),
    waktu_mulai: timestamp("waktu_mulai").notNull(),
    waktu_selesai: timestamp("waktu_selesai").notNull(),
    durasi_menit: int("durasi_menit").default(60).notNull(),
    target_jenjang_id: int("target_jenjang_id"),
    tujuan_asesmen: varchar("tujuan_asesmen", { length: 255 })
      .default("PEMETAAN_DALAM_JABATAN")
      .notNull(),
    mode_jpm: mysqlEnum("mode_jpm", ["PROYEKSI", "PENGISIAN_JABATAN"])
      .default("PROYEKSI")
      .notNull(),
    status: mysqlEnum("status", ["DRAFT", "BERJALAN", "SELESAI"])
      .default("DRAFT")
      .notNull(),
  },
  (table) => [
    foreignKey({
      name: "fk_sess_jenjang",
      columns: [table.target_jenjang_id],
      foreignColumns: [jenjangJabatan.id],
    }),
  ]
);

// 9b. Session Sub-Tests (Multi-Tes Modular Per Sesi)
export const sessionSubTests = mysqlTable(
  "session_sub_tests",
  {
    id: int("id").primaryKey().autoincrement(),
    session_id: int("session_id")
      .references(() => assessmentSessions.id)
      .notNull(),
    test_module_id: int("test_module_id").references(() => testModules.id),
    jenis_tes: mysqlEnum("jenis_tes", [
      "MANAJERIAL",
      "POTENSI",
      "TEKNIS",
    ]).notNull(),
    urutan: int("urutan").default(1).notNull(),
    durasi_menit: int("durasi_menit").default(60).notNull(),
    created_at: timestamp("created_at").defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "fk_sst_session",
      columns: [table.session_id],
      foreignColumns: [assessmentSessions.id],
    }),
    foreignKey({
      name: "fk_sst_module",
      columns: [table.test_module_id],
      foreignColumns: [testModules.id],
    }),
  ]
);

// 10. Session Participants
export const sessionParticipants = mysqlTable("session_participants", {
  id: int("id").primaryKey().autoincrement(),
  session_id: int("session_id").references(() => assessmentSessions.id),
  user_id: int("user_id").references(() => users.id),
  status: mysqlEnum("status", ["TERDAFTAR", "SEDANG_MENGERJAKAN", "SELESAI"])
    .default("TERDAFTAR")
    .notNull(),
  waktu_login: timestamp("waktu_login"),
  waktu_submit: timestamp("waktu_submit"),
  tab_switch_count: int("tab_switch_count").default(0).notNull(),
  total_score: decimal("total_score", { precision: 8, scale: 2 }).default("0.00"),
  jpm_percentage: decimal("jpm_percentage", { precision: 5, scale: 2 }).default("0.00"),
  kategori_kelulusan: varchar("kategori_kelulusan", { length: 50 }),
  is_approved: boolean("is_approved").default(false).notNull(),
  approved_at: timestamp("approved_at"),
});

// 10b. Participant Sub-Tests (Tracking Pengerjaan Sekuensial & Hasil Per Sub-Tes)
export const participantSubTests = mysqlTable(
  "participant_sub_tests",
  {
    id: int("id").primaryKey().autoincrement(),
    session_participant_id: int("session_participant_id")
      .references(() => sessionParticipants.id)
      .notNull(),
    session_sub_test_id: int("session_sub_test_id")
      .references(() => sessionSubTests.id)
      .notNull(),
    status: mysqlEnum("status", [
      "BELUM_MULAI",
      "SEDANG_MENGERJAKAN",
      "SELESAI",
    ])
      .default("BELUM_MULAI")
      .notNull(),
    waktu_mulai: timestamp("waktu_mulai"),
    waktu_selesai: timestamp("waktu_selesai"),
    skor_mentah: decimal("skor_mentah", { precision: 8, scale: 2 }).default("0.00"),
    skor_terkonversi: decimal("skor_terkonversi", { precision: 8, scale: 2 }).default("0.00"),
    kategori_hasil: varchar("kategori_hasil", { length: 100 }), // Stanine (Rendah/Sedang/Tinggi) atau Predikat
    created_at: timestamp("created_at").defaultNow(),
    updated_at: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (table) => [
    foreignKey({
      name: "fk_pst_participant",
      columns: [table.session_participant_id],
      foreignColumns: [sessionParticipants.id],
    }),
    foreignKey({
      name: "fk_pst_sub_test",
      columns: [table.session_sub_test_id],
      foreignColumns: [sessionSubTests.id],
    }),
  ]
);

// 11. Participant Answers (Autosave & Proctoring Record)
export const participantAnswers = mysqlTable(
  "participant_answers",
  {
    id: int("id").primaryKey().autoincrement(),
    session_participant_id: int("session_participant_id"),
    session_sub_test_id: int("session_sub_test_id").references(() => sessionSubTests.id),
    question_id: int("question_id").references(() => questions.id),
    selected_option_id: int("selected_option_id").references(() => questionOptions.id),
    bobot_diperoleh: int("bobot_diperoleh").default(0).notNull(),
    is_ragu: boolean("is_ragu").default(false).notNull(),
    updated_at: timestamp("updated_at").defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "fk_ans_session_participant",
      columns: [table.session_participant_id],
      foreignColumns: [sessionParticipants.id],
    }),
    foreignKey({
      name: "fk_ans_session_sub_test",
      columns: [table.session_sub_test_id],
      foreignColumns: [sessionSubTests.id],
    }),
    index("idx_pa_participant_sub").on(
      table.session_participant_id,
      table.session_sub_test_id
    ),
  ]
);

// Relasi Drizzle ORM
export const jenjangJabatanRelations = relations(jenjangJabatan, ({ many }) => ({
  users: many(users),
  assessmentSessions: many(assessmentSessions),
  standarKompetensi: many(standarKompetensiJabatan),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  jenjangJabatan: one(jenjangJabatan, {
    fields: [users.jenjang_jabatan_id],
    references: [jenjangJabatan.id],
  }),
  unitKerja: one(unitKerja, {
    fields: [users.unit_kerja_id],
    references: [unitKerja.id],
  }),
  participants: many(sessionParticipants),
}));

export const competenciesRelations = relations(competencies, ({ many }) => ({
  questions: many(questions),
  standarJabatan: many(standarKompetensiJabatan),
  levels: many(competencyLevels),
}));

export const standarKompetensiJabatanRelations = relations(
  standarKompetensiJabatan,
  ({ one }) => ({
    jenjangJabatan: one(jenjangJabatan, {
      fields: [standarKompetensiJabatan.jenjang_jabatan_id],
      references: [jenjangJabatan.id],
    }),
    competency: one(competencies, {
      fields: [standarKompetensiJabatan.competency_id],
      references: [competencies.id],
    }),
  })
);

export const competencyLevelsRelations = relations(
  competencyLevels,
  ({ one, many }) => ({
    competency: one(competencies, {
      fields: [competencyLevels.competency_id],
      references: [competencies.id],
    }),
    indicators: many(competencyIndicators),
  })
);

export const competencyIndicatorsRelations = relations(
  competencyIndicators,
  ({ one }) => ({
    level: one(competencyLevels, {
      fields: [competencyIndicators.competency_level_id],
      references: [competencyLevels.id],
    }),
  })
);

export const testModulesRelations = relations(testModules, ({ many }) => ({
  questions: many(questions),
  moduleQuestions: many(testModuleQuestions),
  subTests: many(sessionSubTests),
}));

export const testModuleQuestionsRelations = relations(
  testModuleQuestions,
  ({ one }) => ({
    module: one(testModules, {
      fields: [testModuleQuestions.test_module_id],
      references: [testModules.id],
    }),
    question: one(questions, {
      fields: [testModuleQuestions.question_id],
      references: [questions.id],
    }),
  })
);

export const questionsRelations = relations(questions, ({ one, many }) => ({
  competency: one(competencies, {
    fields: [questions.competency_id],
    references: [competencies.id],
  }),
  indicator: one(competencyIndicators, {
    fields: [questions.indicator_id],
    references: [competencyIndicators.id],
  }),
  testModule: one(testModules, {
    fields: [questions.test_module_id],
    references: [testModules.id],
  }),
  moduleQuestions: many(testModuleQuestions),
  options: many(questionOptions),
  answers: many(participantAnswers),
}));

export const questionOptionsRelations = relations(questionOptions, ({ one }) => ({
  question: one(questions, {
    fields: [questionOptions.question_id],
    references: [questions.id],
  }),
}));

export const unitKerjaRelations = relations(unitKerja, ({ many }) => ({
  users: many(users),
}));

export const assessmentSessionsRelations = relations(
  assessmentSessions,
  ({ one, many }) => ({
    targetJenjang: one(jenjangJabatan, {
      fields: [assessmentSessions.target_jenjang_id],
      references: [jenjangJabatan.id],
    }),
    subTests: many(sessionSubTests),
    participants: many(sessionParticipants),
  })
);

export const sessionSubTestsRelations = relations(
  sessionSubTests,
  ({ one, many }) => ({
    session: one(assessmentSessions, {
      fields: [sessionSubTests.session_id],
      references: [assessmentSessions.id],
    }),
    module: one(testModules, {
      fields: [sessionSubTests.test_module_id],
      references: [testModules.id],
    }),
    participantSubTests: many(participantSubTests),
    answers: many(participantAnswers),
  })
);

export const sessionParticipantsRelations = relations(
  sessionParticipants,
  ({ one, many }) => ({
    session: one(assessmentSessions, {
      fields: [sessionParticipants.session_id],
      references: [assessmentSessions.id],
    }),
    user: one(users, {
      fields: [sessionParticipants.user_id],
      references: [users.id],
    }),
    answers: many(participantAnswers),
    subTests: many(participantSubTests),
  })
);

export const participantSubTestsRelations = relations(
  participantSubTests,
  ({ one }) => ({
    sessionParticipant: one(sessionParticipants, {
      fields: [participantSubTests.session_participant_id],
      references: [sessionParticipants.id],
    }),
    sessionSubTest: one(sessionSubTests, {
      fields: [participantSubTests.session_sub_test_id],
      references: [sessionSubTests.id],
    }),
  })
);

export const participantAnswersRelations = relations(
  participantAnswers,
  ({ one }) => ({
    sessionParticipant: one(sessionParticipants, {
      fields: [participantAnswers.session_participant_id],
      references: [sessionParticipants.id],
    }),
    sessionSubTest: one(sessionSubTests, {
      fields: [participantAnswers.session_sub_test_id],
      references: [sessionSubTests.id],
    }),
    question: one(questions, {
      fields: [participantAnswers.question_id],
      references: [questions.id],
    }),
    selectedOption: one(questionOptions, {
      fields: [participantAnswers.selected_option_id],
      references: [questionOptions.id],
    }),
  })
);

// 12. Parameter Penormaan SJT (Dapat dikonfigurasi Admin)
export const normParameters = mysqlTable("norm_parameters", {
  id: int("id").primaryKey().autoincrement(),
  kode: varchar("kode", { length: 50 }).notNull().unique(),
  ambang_indikator: int("ambang_indikator").default(10).notNull(),
  ambang_total_tinggi: int("ambang_total_tinggi").default(23).notNull(),
  ambang_total_sedang: int("ambang_total_sedang").default(16).notNull(),
  skor_dasar: decimal("skor_dasar", { precision: 4, scale: 2 }).default("0.20").notNull(),
  kenaikan_skor: decimal("kenaikan_skor", { precision: 4, scale: 2 }).default("0.20").notNull(),
  min_indikator_memenuhi: int("min_indikator_memenuhi").default(2).notNull(),
  skor_maks_indikator: int("skor_maks_indikator").default(12).notNull(),
  skor_min_indikator: int("skor_min_indikator").default(3).notNull(),
  jpm_proyeksi_optimal: decimal("jpm_proyeksi_optimal", { precision: 5, scale: 2 }).default("90.00").notNull(),
  jpm_proyeksi_cukup: decimal("jpm_proyeksi_cukup", { precision: 5, scale: 2 }).default("78.00").notNull(),
  jpm_pengisian_ms: decimal("jpm_pengisian_ms", { precision: 5, scale: 2 }).default("80.00").notNull(),
  jpm_pengisian_mms: decimal("jpm_pengisian_mms", { precision: 5, scale: 2 }).default("68.00").notNull(),
  updated_at: timestamp("updated_at").defaultNow().onUpdateNow(),
});

// 12b. Aturan Penskalaan Skor Per Level Kompetensi (Level 1 - 5)
export const normLevelOffsets = mysqlTable("norm_level_offsets", {
  id: int("id").primaryKey().autoincrement(),
  level: int("level").notNull().unique(), // 1 - 5
  offset_dasar: decimal("offset_dasar", { precision: 4, scale: 2 }).notNull(), // Default: level - 1 (0, 1, 2, 3, 4)
  pengali: decimal("pengali", { precision: 4, scale: 2 }).default("1.00").notNull(),
  updated_at: timestamp("updated_at").defaultNow().onUpdateNow(),
});

// 13. Library Narasi Kompetensi per Kombinasi Key Behavior (LIB_NARASI_KB)
export const libNarasiKb = mysqlTable(
  "lib_narasi_kb",
  {
    id: int("id").primaryKey().autoincrement(),
    level: int("level").default(1).notNull(),
    competency_id: int("competency_id")
      .references(() => competencies.id, { onDelete: "cascade" })
      .notNull(),
    kunci: varchar("kunci", { length: 20 }).notNull(), // e.g. "INT|111"
    kombinasi_kb: varchar("kombinasi_kb", { length: 50 }).notNull(), // e.g. "KB1=1 · KB2=1 · KB3=1"
    narasi: text("narasi").notNull(),
    status_kompetensi: varchar("status_kompetensi", { length: 50 }).notNull(),
    updated_at: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (table) => [
    index("idx_lnk_level_kunci").on(table.level, table.kunci),
  ]
);

// 14. Library Narasi Gambaran Umum per Klaster (LIB_GAMBARAN)
export const libGambaran = mysqlTable(
  "lib_gambaran",
  {
    id: int("id").primaryKey().autoincrement(),
    level: int("level").default(1).notNull(),
    klaster_kode: varchar("klaster_kode", { length: 10 }).notNull(), // K1, K2, K3
    klaster_nama: varchar("klaster_nama", { length: 100 }).notNull(),
    kunci: varchar("kunci", { length: 20 }).notNull(), // e.g. "K1|110"
    kombinasi: varchar("kombinasi", { length: 100 }).notNull(),
    narasi: text("narasi").notNull(),
    updated_at: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (table) => [
    index("idx_lg_level_kunci").on(table.level, table.kunci),
  ]
);

// 15. Library Saran Pengembangan per Key Behavior (LIB_SARAN)
export const libSaran = mysqlTable(
  "lib_saran",
  {
    id: int("id").primaryKey().autoincrement(),
    level: int("level").default(1).notNull(),
    competency_id: int("competency_id")
      .references(() => competencies.id, { onDelete: "cascade" })
      .notNull(),
    indicator_id: int("indicator_id").references(() => competencyIndicators.id, {
      onDelete: "set null",
    }),
    kode_kb: varchar("kode_kb", { length: 20 }).notNull(), // e.g. "INT1.1"
    deskripsi_kb: text("deskripsi_kb").notNull(),
    saran_organisasi: text("saran_organisasi").notNull(),
    saran_atasan: text("saran_atasan").notNull(),
    saran_ybs: text("saran_ybs").notNull(),
    tantangan_organisasi: text("tantangan_organisasi"),
    tantangan_atasan: text("tantangan_atasan"),
    tantangan_ybs: text("tantangan_ybs"),
    jp: int("jp"),
    updated_at: timestamp("updated_at").defaultNow().onUpdateNow(),
  },
  (table) => [
    index("idx_ls_level_kode").on(table.level, table.kode_kb),
  ]
);
