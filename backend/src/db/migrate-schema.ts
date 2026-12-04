import { poolConnection } from "./connection";

async function runMigration() {
  const conn = await poolConnection.getConnection();
  try {
    console.log("Membuat tabel jenjang_jabatan...");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS jenjang_jabatan (
        id int AUTO_INCREMENT PRIMARY KEY,
        kode varchar(50) NOT NULL UNIQUE,
        nama varchar(255) NOT NULL,
        kelompok_jabatan varchar(100) NOT NULL,
        level_standar_umum int NOT NULL,
        urutan int DEFAULT 0,
        created_at timestamp DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log("Membuat tabel standar_kompetensi_jabatan...");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS standar_kompetensi_jabatan (
        id int AUTO_INCREMENT PRIMARY KEY,
        jenjang_jabatan_id int NOT NULL,
        competency_id int NOT NULL,
        target_level int NOT NULL,
        created_at timestamp DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_skj_jenjang FOREIGN KEY (jenjang_jabatan_id) REFERENCES jenjang_jabatan (id) ON DELETE CASCADE,
        CONSTRAINT fk_skj_competency FOREIGN KEY (competency_id) REFERENCES competencies (id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log("Membuat tabel competency_levels...");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS competency_levels (
        id int AUTO_INCREMENT PRIMARY KEY,
        competency_id int NOT NULL,
        level int NOT NULL,
        nama_level varchar(255) NOT NULL,
        deskripsi text NOT NULL,
        created_at timestamp DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_cl_competency FOREIGN KEY (competency_id) REFERENCES competencies (id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log("Membuat tabel competency_indicators...");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS competency_indicators (
        id int AUTO_INCREMENT PRIMARY KEY,
        competency_level_id int NOT NULL,
        nomor_indikator varchar(50) NOT NULL,
        deskripsi_indikator text NOT NULL,
        created_at timestamp DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_ci_level FOREIGN KEY (competency_level_id) REFERENCES competency_levels (id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Check users columns
    const [userCols]: any = await conn.query("SHOW COLUMNS FROM users");
    const userColNames = userCols.map((c: any) => c.Field);
    if (!userColNames.includes("jenjang_jabatan_id")) {
      console.log("Menambahkan kolom jenjang_jabatan_id ke users...");
      await conn.query(`
        ALTER TABLE users
        ADD COLUMN jenjang_jabatan_id int NULL,
        ADD CONSTRAINT fk_users_jenjang FOREIGN KEY (jenjang_jabatan_id) REFERENCES jenjang_jabatan (id)
      `);
    }
    if (userColNames.includes("jenjang_jabatan")) {
      console.log("Menghapus enum lama jenjang_jabatan dari users...");
      await conn.query("ALTER TABLE users DROP COLUMN jenjang_jabatan");
    }

    // Check assessment_sessions columns
    const [sessCols]: any = await conn.query("SHOW COLUMNS FROM assessment_sessions");
    const sessColNames = sessCols.map((c: any) => c.Field);
    if (!sessColNames.includes("target_jenjang_id")) {
      console.log("Menambahkan kolom target_jenjang_id ke assessment_sessions...");
      await conn.query(`
        ALTER TABLE assessment_sessions
        ADD COLUMN target_jenjang_id int NULL,
        ADD CONSTRAINT fk_sess_jenjang FOREIGN KEY (target_jenjang_id) REFERENCES jenjang_jabatan (id)
      `);
    }
    if (sessColNames.includes("target_jenjang")) {
      console.log("Menghapus enum lama target_jenjang dari assessment_sessions...");
      await conn.query("ALTER TABLE assessment_sessions DROP COLUMN target_jenjang");
    }

    if (!sessColNames.includes("token_sesi")) {
      console.log("Menambahkan kolom token_sesi ke assessment_sessions...");
      await conn.query("ALTER TABLE assessment_sessions ADD COLUMN token_sesi varchar(20) NULL");
    }

    if (!sessColNames.includes("tujuan_asesmen")) {
      console.log("Menambahkan kolom tujuan_asesmen ke assessment_sessions...");
      await conn.query(`
        ALTER TABLE assessment_sessions
        ADD COLUMN tujuan_asesmen VARCHAR(255) NOT NULL DEFAULT 'PEMETAAN_DALAM_JABATAN'
      `);
    } else {
      console.log("Mengubah tipe kolom tujuan_asesmen menjadi VARCHAR(255)...");
      await conn.query(`
        ALTER TABLE assessment_sessions
        MODIFY COLUMN tujuan_asesmen VARCHAR(255) NOT NULL DEFAULT 'PEMETAAN_DALAM_JABATAN'
      `);
    }

    console.log("Membuat tabel test_modules...");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS test_modules (
        id int AUTO_INCREMENT PRIMARY KEY,
        kode varchar(50) NOT NULL UNIQUE,
        nama varchar(255) NOT NULL,
        jenis_tes ENUM('MANAJERIAL', 'POTENSI', 'TEKNIS') NOT NULL,
        target_level int NULL,
        deskripsi text NULL,
        durasi_menit_default int NOT NULL DEFAULT 60,
        created_at timestamp DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const [tmCols]: any = await conn.query("SHOW COLUMNS FROM test_modules");
    const tmColNames = tmCols.map((c: any) => c.Field);
    if (!tmColNames.includes("target_level")) {
      console.log("Menambahkan kolom target_level ke test_modules...");
      await conn.query("ALTER TABLE test_modules ADD COLUMN target_level int NULL");
    }
    await conn.query(`
      ALTER TABLE test_modules
      MODIFY COLUMN jenis_tes ENUM('MANAJERIAL', 'POTENSI', 'TEKNIS') NOT NULL
    `);

    console.log("Membuat tabel session_sub_tests...");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS session_sub_tests (
        id int AUTO_INCREMENT PRIMARY KEY,
        session_id int NOT NULL,
        test_module_id int NULL,
        jenis_tes ENUM('MANAJERIAL', 'POTENSI', 'TEKNIS') NOT NULL,
        urutan int NOT NULL DEFAULT 1,
        durasi_menit int NOT NULL DEFAULT 60,
        created_at timestamp DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_sst_session FOREIGN KEY (session_id) REFERENCES assessment_sessions (id) ON DELETE CASCADE,
        CONSTRAINT fk_sst_module FOREIGN KEY (test_module_id) REFERENCES test_modules (id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    await conn.query(`
      ALTER TABLE session_sub_tests
      MODIFY COLUMN jenis_tes ENUM('MANAJERIAL', 'POTENSI', 'TEKNIS') NOT NULL
    `);

    console.log("Membuat tabel participant_sub_tests...");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS participant_sub_tests (
        id int AUTO_INCREMENT PRIMARY KEY,
        session_participant_id int NOT NULL,
        session_sub_test_id int NOT NULL,
        status ENUM('BELUM_MULAI', 'SEDANG_MENGERJAKAN', 'SELESAI') NOT NULL DEFAULT 'BELUM_MULAI',
        waktu_mulai timestamp NULL,
        waktu_selesai timestamp NULL,
        skor_mentah decimal(8,2) NOT NULL DEFAULT '0.00',
        skor_terkonversi decimal(8,2) NOT NULL DEFAULT '0.00',
        kategori_hasil varchar(100) NULL,
        created_at timestamp DEFAULT CURRENT_TIMESTAMP,
        updated_at timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_pst_participant FOREIGN KEY (session_participant_id) REFERENCES session_participants (id) ON DELETE CASCADE,
        CONSTRAINT fk_pst_sub_test FOREIGN KEY (session_sub_test_id) REFERENCES session_sub_tests (id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Check questions columns
    const [qCols]: any = await conn.query("SHOW COLUMNS FROM questions");
    const qColNames = qCols.map((c: any) => c.Field);
    if (!qColNames.includes("test_module_id")) {
      console.log("Menambahkan kolom test_module_id ke questions...");
      await conn.query(`
        ALTER TABLE questions
        ADD COLUMN test_module_id int NULL,
        ADD CONSTRAINT fk_questions_module FOREIGN KEY (test_module_id) REFERENCES test_modules (id) ON DELETE SET NULL
      `);
    }
    if (!qColNames.includes("tipe_soal")) {
      console.log("Menambahkan kolom tipe_soal ke questions...");
      await conn.query(`
        ALTER TABLE questions
        ADD COLUMN tipe_soal ENUM('SJT', 'MULTIPLE_CHOICE', 'LIKERT', 'FORCED_CHOICE') NOT NULL DEFAULT 'SJT'
      `);
    } else {
      console.log("Memperbarui enum tipe_soal ke questions...");
      await conn.query(`
        ALTER TABLE questions
        MODIFY COLUMN tipe_soal ENUM('SJT', 'MULTIPLE_CHOICE', 'LIKERT', 'FORCED_CHOICE') NOT NULL DEFAULT 'SJT'
      `);
    }

    if (!qColNames.includes("jenis_tes")) {
      console.log("Menambahkan kolom jenis_tes ke questions...");
      await conn.query(`
        ALTER TABLE questions
        ADD COLUMN jenis_tes ENUM('MANAJERIAL', 'POTENSI', 'TEKNIS') NOT NULL DEFAULT 'MANAJERIAL'
      `);
    } else {
      console.log("Memperbarui enum jenis_tes di questions...");
      await conn.query(`
        ALTER TABLE questions
        MODIFY COLUMN jenis_tes ENUM('MANAJERIAL', 'POTENSI', 'TEKNIS') NOT NULL DEFAULT 'MANAJERIAL'
      `);
    }

    if (!qColNames.includes("kategori_potensi")) {
      console.log("Menambahkan kolom kategori_potensi ke questions...");
      await conn.query(`
        ALTER TABLE questions
        ADD COLUMN kategori_potensi varchar(100) NULL
      `);
    }

    if (!qColNames.includes("rumpun_teknis")) {
      console.log("Menambahkan kolom rumpun_teknis ke questions...");
      await conn.query(`
        ALTER TABLE questions
        ADD COLUMN rumpun_teknis varchar(255) NULL
      `);
    }

    // Check question_options columns
    const [qoCols]: any = await conn.query("SHOW COLUMNS FROM question_options");
    const qoColNames = qoCols.map((c: any) => c.Field);
    if (!qoColNames.includes("is_correct")) {
      console.log("Menambahkan kolom is_correct ke question_options...");
      await conn.query(`
        ALTER TABLE question_options
        ADD COLUMN is_correct tinyint(1) NOT NULL DEFAULT 0
      `);
    }

    // Check session_participants columns
    const [partCols]: any = await conn.query("SHOW COLUMNS FROM session_participants");
    const partColNames = partCols.map((c: any) => c.Field);
    if (partColNames.includes("token_akses")) {
      console.log("Menghapus kolom token_akses dari session_participants (beralih ke token_sesi)...");
      await conn.query("ALTER TABLE session_participants DROP COLUMN token_akses");
    }
    if (!partColNames.includes("is_approved")) {
      console.log("Menambahkan kolom is_approved & approved_at ke session_participants...");
      await conn.query(`
        ALTER TABLE session_participants
        ADD COLUMN is_approved tinyint(1) NOT NULL DEFAULT 0,
        ADD COLUMN approved_at timestamp NULL
      `);
    }

    // Check test_module_questions pivot table
    console.log("Membuat tabel test_module_questions (pivot M:N paket modul dan butir soal)...");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS test_module_questions (
        id int AUTO_INCREMENT PRIMARY KEY,
        test_module_id int NOT NULL,
        question_id int NOT NULL,
        nomor_urut int NOT NULL DEFAULT 1,
        created_at timestamp DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_tmq_module FOREIGN KEY (test_module_id) REFERENCES test_modules (id) ON DELETE CASCADE,
        CONSTRAINT fk_tmq_question FOREIGN KEY (question_id) REFERENCES questions (id) ON DELETE CASCADE,
        INDEX idx_tmq_module (test_module_id),
        INDEX idx_tmq_question (question_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Check participant_answers columns
    const [paCols]: any = await conn.query("SHOW COLUMNS FROM participant_answers");
    const paColNames = paCols.map((c: any) => c.Field);
    if (!paColNames.includes("session_sub_test_id")) {
      console.log("Menambahkan kolom session_sub_test_id ke participant_answers...");
      await conn.query(`
        ALTER TABLE participant_answers
        ADD COLUMN session_sub_test_id int NULL,
        ADD CONSTRAINT fk_ans_session_sub_test FOREIGN KEY (session_sub_test_id) REFERENCES session_sub_tests(id) ON DELETE SET NULL,
        ADD INDEX idx_pa_participant_sub (session_participant_id, session_sub_test_id)
      `);
    }

    // Normalisasi jenis_tes MANAJERIAL_L1 / L2 ke MANAJERIAL
    await conn.query(`UPDATE questions SET jenis_tes = 'MANAJERIAL' WHERE jenis_tes IN ('MANAJERIAL_L1', 'MANAJERIAL_L2')`);
    await conn.query(`UPDATE test_modules SET jenis_tes = 'MANAJERIAL' WHERE jenis_tes IN ('MANAJERIAL_L1', 'MANAJERIAL_L2')`);
    await conn.query(`UPDATE session_sub_tests SET jenis_tes = 'MANAJERIAL' WHERE jenis_tes IN ('MANAJERIAL_L1', 'MANAJERIAL_L2')`);

    // --- PENORMAAN SJT & LIBRARY LAPORAN (Tahap 1) ---
    if (!sessColNames.includes("mode_jpm")) {
      console.log("Menambahkan kolom mode_jpm ke assessment_sessions...");
      await conn.query(`
        ALTER TABLE assessment_sessions
        ADD COLUMN mode_jpm ENUM('PROYEKSI', 'PENGISIAN_JABATAN') NOT NULL DEFAULT 'PROYEKSI'
      `);
    }

    console.log("Mengubah tipe kolom kategori_kelulusan menjadi VARCHAR(50)...");
    await conn.query(`
      ALTER TABLE session_participants
      MODIFY COLUMN kategori_kelulusan VARCHAR(50) NULL
    `);

    if (!qColNames.includes("indicator_id")) {
      console.log("Menambahkan kolom indicator_id ke questions...");
      await conn.query(`
        ALTER TABLE questions
        ADD COLUMN indicator_id int NULL,
        ADD CONSTRAINT fk_q_indicator FOREIGN KEY (indicator_id) REFERENCES competency_indicators (id) ON DELETE SET NULL,
        ADD INDEX idx_q_indicator (indicator_id)
      `);
    }

    console.log("Membuat tabel norm_parameters...");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS norm_parameters (
        id int AUTO_INCREMENT PRIMARY KEY,
        kode varchar(50) NOT NULL UNIQUE,
        ambang_indikator int NOT NULL DEFAULT 10,
        ambang_total_tinggi int NOT NULL DEFAULT 23,
        ambang_total_sedang int NOT NULL DEFAULT 16,
        skor_dasar decimal(4,2) NOT NULL DEFAULT 0.20,
        kenaikan_skor decimal(4,2) NOT NULL DEFAULT 0.20,
        min_indikator_memenuhi int NOT NULL DEFAULT 2,
        skor_maks_indikator int NOT NULL DEFAULT 12,
        skor_min_indikator int NOT NULL DEFAULT 3,
        jpm_proyeksi_optimal decimal(5,2) NOT NULL DEFAULT 90.00,
        jpm_proyeksi_cukup decimal(5,2) NOT NULL DEFAULT 78.00,
        jpm_pengisian_ms decimal(5,2) NOT NULL DEFAULT 80.00,
        jpm_pengisian_mms decimal(5,2) NOT NULL DEFAULT 68.00,
        updated_at timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log("Membuat tabel norm_level_offsets...");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS norm_level_offsets (
        id int AUTO_INCREMENT PRIMARY KEY,
        level int NOT NULL UNIQUE,
        offset_dasar decimal(4,2) NOT NULL,
        pengali decimal(4,2) NOT NULL DEFAULT 1.00,
        updated_at timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log("Membuat tabel lib_narasi_kb...");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS lib_narasi_kb (
        id int AUTO_INCREMENT PRIMARY KEY,
        level int NOT NULL DEFAULT 1,
        competency_id int NOT NULL,
        kunci varchar(20) NOT NULL,
        kombinasi_kb varchar(50) NOT NULL,
        narasi text NOT NULL,
        status_kompetensi varchar(50) NOT NULL,
        updated_at timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_lnk_competency FOREIGN KEY (competency_id) REFERENCES competencies (id) ON DELETE CASCADE,
        INDEX idx_lnk_level_kunci (level, kunci)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log("Membuat tabel lib_gambaran...");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS lib_gambaran (
        id int AUTO_INCREMENT PRIMARY KEY,
        level int NOT NULL DEFAULT 1,
        klaster_kode varchar(10) NOT NULL,
        klaster_nama varchar(100) NOT NULL,
        kunci varchar(20) NOT NULL,
        kombinasi varchar(100) NOT NULL,
        narasi text NOT NULL,
        updated_at timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_lg_level_kunci (level, kunci)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log("Membuat tabel lib_saran...");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS lib_saran (
        id int AUTO_INCREMENT PRIMARY KEY,
        level int NOT NULL DEFAULT 1,
        competency_id int NOT NULL,
        indicator_id int NULL,
        kode_kb varchar(20) NOT NULL,
        deskripsi_kb text NOT NULL,
        saran_organisasi text NOT NULL,
        saran_atasan text NOT NULL,
        saran_ybs text NOT NULL,
        tantangan_organisasi text NULL,
        tantangan_atasan text NULL,
        tantangan_ybs text NULL,
        jp int NULL,
        updated_at timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_ls_competency FOREIGN KEY (competency_id) REFERENCES competencies (id) ON DELETE CASCADE,
        CONSTRAINT fk_ls_indicator FOREIGN KEY (indicator_id) REFERENCES competency_indicators (id) ON DELETE SET NULL,
        INDEX idx_ls_level_kode (level, kode_kb)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    console.log("✅ Migrasi skema database berhasil selesai!");
  } catch (err) {
    console.error("❌ Gagal migrasi skema:", err);
    throw err;
  } finally {
    conn.release();
    process.exit(0);
  }
}

runMigration();

