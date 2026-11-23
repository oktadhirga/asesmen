import { describe, it, expect, beforeAll, afterAll } from "bun:test";
import { app } from "../../../src/index";
import { SimpegService, type SimpegPegawai } from "../../../src/modules/simpeg/simpeg.service";
import { db } from "../../../src/db/connection";
import { users, jenjangJabatan, unitKerja } from "../../../src/db/schema";
import { eq, inArray } from "drizzle-orm";
import { seedDatabase } from "../../../src/db/seed";

const TEST_SIMPEG_NIPS = ["197306121999111001", "198001012005011009"];

describe("Modul Integrasi SIMPEG BKD Trenggalek — TDD Tahap 19", () => {
  let adminToken: string;
  let pesertaToken: string;
  let allJenjang: Array<{ id: number; kode: string; nama: string }>;

  beforeAll(async () => {
    await seedDatabase();

    // Pastikan database bersih dari NIP uji SIMPEG
    await db.delete(users).where(inArray(users.nip, TEST_SIMPEG_NIPS));

    // Seed data uji unit kerja
    const [existUk] = await db
      .select({ id: unitKerja.id })
      .from(unitKerja)
      .where(eq(unitKerja.id, "1000000000"));
    if (!existUk) {
      await db.insert(unitKerja).values({
        id: "1000000000",
        nama: "DINAS PENDIDIKAN",
      });
    }

    allJenjang = await db
      .select({
        id: jenjangJabatan.id,
        kode: jenjangJabatan.kode,
        nama: jenjangJabatan.nama,
      })
      .from(jenjangJabatan);

    // Login Admin
    const adminRes = await app.handle(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nip: "198501012010011001",
          password: "password123",
        }),
      })
    );
    const adminData = (await adminRes.json()) as any;
    adminToken = adminData.data.token;

    // Login Peserta
    const pesertaRes = await app.handle(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nip: "199505122020121002",
          password: "password123",
        }),
      })
    );
    const pesertaData = (await pesertaRes.json()) as any;
    pesertaToken = pesertaData.data.token;
  }, 20000);

  describe("19.1: Algoritma Parsing & Pemetaan Cerdas Jenjang Jabatan", () => {
    it("harus memformat nama lengkap dengan gelar depan dan belakang secara rapi", () => {
      const p1: SimpegPegawai = {
        id: "1010050240",
        nip: "197306121999111001",
        nama_lengkap: "MARYONO",
        gelar_depan: "",
        gelar_belakang: "S Pd.SD",
        email: "pakmaryono1206@gmail.com",
        telepon: "082302473980",
        alamat: "Ds. Ngadisuko",
        tempat_lahir: "KEDIRI",
        tanggal_lahir: "1973-06-12",
        unit_kerja_id: "1000000000",
        opd_id: "10",
        jabatan: "Guru Ahli Madya pada SD Negeri 3 Ngrencak",
        jabatan_nama: "Guru Ahli Madya",
        jabatan_id: "A5EB03E23F42F6A0E040640A040252AD",
        golongan: "IV/a",
        eselon: "",
        jenis_asn: "PNS",
      };

      const formatted = SimpegService.formatNamaLengkap(p1);
      expect(formatted).toBe("MARYONO, S Pd.SD");

      const p2 = {
        ...p1,
        nama_lengkap: "AHMAD FAUZI",
        gelar_depan: "Dr. Ir.",
        gelar_belakang: "M.M., M.Kom.",
      };
      expect(SimpegService.formatNamaLengkap(p2)).toBe("Dr. Ir. AHMAD FAUZI, M.M., M.Kom.");

      const p3 = {
        ...p1,
        nama_lengkap: "SITI AMINAH",
        gelar_depan: "",
        gelar_belakang: "",
      };
      expect(SimpegService.formatNamaLengkap(p3)).toBe("SITI AMINAH");
    });

    it("harus memetakan Jabatan Fungsional secara akurat berdasarkan kata kunci ke 14 Jenjang PermenPANRB", () => {
      const sampleMadya: SimpegPegawai = {
        id: "1",
        nip: "197306121999111001",
        nama_lengkap: "MARYONO",
        gelar_depan: "",
        gelar_belakang: "S Pd.SD",
        email: "pakmaryono@gmail.com",
        telepon: "",
        alamat: "",
        tempat_lahir: "",
        tanggal_lahir: "",
        unit_kerja_id: "10",
        opd_id: "10",
        jabatan: "Guru Ahli Madya",
        jabatan_nama: "Guru Ahli Madya",
        jabatan_id: "A1",
        golongan: "IV/a",
        eselon: "",
        jenis_asn: "PNS",
      };

      const jenjangMadya = SimpegService.mapToJenjangJabatan(sampleMadya, allJenjang);
      expect(jenjangMadya).toBeDefined();
      expect(jenjangMadya?.kode).toBe("JF_AHLI_MADYA");

      // Cek varian JF lainnya
      const sampleMuda = { ...sampleMadya, jabatan_nama: "Pranata Komputer Ahli Muda" };
      expect(SimpegService.mapToJenjangJabatan(sampleMuda, allJenjang)?.kode).toBe("JF_AHLI_MUDA");

      const samplePertama = { ...sampleMadya, jabatan_nama: "Auditor Ahli Pertama" };
      expect(SimpegService.mapToJenjangJabatan(samplePertama, allJenjang)?.kode).toBe("JF_AHLI_PERTAMA");

      const sampleTerampil = { ...sampleMadya, jabatan_nama: "Arsiparis Terampil" };
      expect(SimpegService.mapToJenjangJabatan(sampleTerampil, allJenjang)?.kode).toBe("JF_TERAMPIL");
    });

    it("harus memetakan Jabatan Struktural berdasarkan atribut eselon", () => {
      const sampleEselon2: SimpegPegawai = {
        id: "2",
        nip: "197001011990031001",
        nama_lengkap: "Drs. BAMBANG S., M.Si",
        gelar_depan: "",
        gelar_belakang: "",
        email: "",
        telepon: "",
        alamat: "",
        tempat_lahir: "",
        tanggal_lahir: "",
        unit_kerja_id: "1",
        opd_id: "1",
        jabatan: "Kepala Badan Kepegawaian",
        jabatan_nama: "Kepala Badan",
        jabatan_id: "A2",
        golongan: "IV/c",
        eselon: "II.b",
        jenis_asn: "PNS",
      };

      expect(SimpegService.mapToJenjangJabatan(sampleEselon2, allJenjang)?.kode).toBe("JPT_PRATAMA");

      const sampleEselon3 = { ...sampleEselon2, eselon: "III.a", jabatan: "Sekretaris Dinas" };
      expect(SimpegService.mapToJenjangJabatan(sampleEselon3, allJenjang)?.kode).toBe("ADMINISTRATOR");

      const sampleEselon4 = { ...sampleEselon2, eselon: "IV.a", jabatan: "Kepala Sub Bagian Umum" };
      expect(SimpegService.mapToJenjangJabatan(sampleEselon4, allJenjang)?.kode).toBe("PENGAWAS");
    });

    it("harus fallback ke jenjang PELAKSANA jika non-eselon dan bukan fungsional keahlian", () => {
      const samplePelaksana: SimpegPegawai = {
        id: "3",
        nip: "199801012022011005",
        nama_lengkap: "BUDI SANTOSO",
        gelar_depan: "",
        gelar_belakang: "",
        email: "",
        telepon: "",
        alamat: "",
        tempat_lahir: "",
        tanggal_lahir: "",
        unit_kerja_id: "2",
        opd_id: "2",
        jabatan: "Pengadministrasi Perkantoran",
        jabatan_nama: "Pengadministrasi Perkantoran",
        jabatan_id: "A3",
        golongan: "II/a",
        eselon: "",
        jenis_asn: "PNS",
      };

      expect(SimpegService.mapToJenjangJabatan(samplePelaksana, allJenjang)?.kode).toBe("PELAKSANA");
    });
  });

  describe("19.2: Operasi Upsert Atomik ke Database Lokal", () => {
    it("harus berhasil mengimpor pegawai baru dari SIMPEG dengan role PESERTA dan password default NIP", async () => {
      const pegawaiBaru: SimpegPegawai = {
        id: "1010050240",
        nip: "197306121999111001",
        nama_lengkap: "MARYONO",
        gelar_depan: "",
        gelar_belakang: "S Pd.SD",
        email: "pakmaryono1206@gmail.com",
        telepon: "082302473980",
        alamat: "Ds. Ngadisuko",
        tempat_lahir: "KEDIRI",
        tanggal_lahir: "1973-06-12",
        unit_kerja_id: "1000000000",
        opd_id: "10",
        jabatan: "Guru Ahli Madya, Kepala Sekolah pada SD Negeri 3 Ngrencak",
        jabatan_nama: "Guru Ahli Madya",
        jabatan_id: "A5EB03E23F42F6A0E040640A040252AD",
        golongan: "IV/a",
        eselon: "",
        jenis_asn: "PNS",
      };

      const result = await SimpegService.syncBatchPegawai([pegawaiBaru]);
      expect(result.inserted).toBe(1);
      expect(result.updated).toBe(0);

      // Verifikasi di DB
      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.nip, "197306121999111001"));

      expect(user).toBeDefined();
      expect(user!.nama).toBe("MARYONO");
      expect(user!.gelar_depan).toBeNull();
      expect(user!.gelar_belakang).toBe("S Pd.SD");
      expect(SimpegService.formatNamaLengkap(user!)).toBe("MARYONO, S Pd.SD");
      expect(user!.role).toBe("PESERTA");
      expect(user!.email).toBe("pakmaryono1206@gmail.com");
      expect(user!.jenjang_jabatan_id).toBeDefined();
      expect(user!.unit_kerja_id).toBe("1000000000");
      expect(user!.unit_kerja).toBe("DINAS PENDIDIKAN");
    });

    it("harus memperbarui profil pegawai yang sudah ada tanpa mereset password atau merusak relasi", async () => {
      // Ambil user Maryono
      const [oldUser] = await db
        .select()
        .from(users)
        .where(eq(users.nip, "197306121999111001"));

      const oldHash = oldUser!.password_hash;

      // Update data SIMPEG (misal ada perubahan jabatan / mutasi)
      const pegawaiUpdate: SimpegPegawai = {
        id: "1010050240",
        nip: "197306121999111001",
        nama_lengkap: "MARYONO",
        gelar_depan: "Drs.",
        gelar_belakang: "M.Pd.",
        email: "maryono.baru@trenggalekkab.go.id",
        telepon: "082302473980",
        alamat: "Ds. Ngadisuko",
        tempat_lahir: "KEDIRI",
        tanggal_lahir: "1973-06-12",
        unit_kerja_id: "1000000000",
        opd_id: "10",
        jabatan: "Pengawas Sekolah Ahli Madya, Dinas Pendidikan Kabupaten Trenggalek",
        jabatan_nama: "Pengawas Sekolah Ahli Madya",
        jabatan_id: "B1",
        golongan: "IV/b",
        eselon: "",
        jenis_asn: "PNS",
      };

      const result = await SimpegService.syncBatchPegawai([pegawaiUpdate]);
      expect(result.inserted).toBe(0);
      expect(result.updated).toBe(1);

      // Verifikasi di DB
      const [updatedUser] = await db
        .select()
        .from(users)
        .where(eq(users.nip, "197306121999111001"));

      expect(updatedUser).toBeDefined();
      expect(updatedUser!.nama).toBe("MARYONO");
      expect(updatedUser!.gelar_depan).toBe("Drs.");
      expect(updatedUser!.gelar_belakang).toBe("M.Pd.");
      expect(SimpegService.formatNamaLengkap(updatedUser!)).toBe("Drs. MARYONO, M.Pd.");
      expect(updatedUser!.email).toBe("maryono.baru@trenggalekkab.go.id");
      expect(updatedUser!.jabatan).toContain("Pengawas Sekolah Ahli Madya");
      // Password hash TIDAK boleh tertimpa / berubah
      expect(updatedUser!.password_hash).toBe(oldHash);
    });
  });

  describe("19.3: REST API Endpoint Modul SIMPEG", () => {
    it("harus menolak akses ke /api/simpeg/sync jika tanpa token autentikasi (401)", async () => {
      const res = await app.handle(
        new Request("http://localhost:3000/api/simpeg/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        })
      );
      expect(res.status).toBe(401);
    });

    it("harus menolak akses ke /api/simpeg/sync jika role pengguna bukan ADMIN (403)", async () => {
      const res = await app.handle(
        new Request("http://localhost:3000/api/simpeg/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${pesertaToken}`,
          },
        })
      );
      expect(res.status).toBe(403);
    });

    it("harus mengizinkan Administrator mengakses endpoint sinkronisasi SIMPEG", async () => {
      const res = await app.handle(
        new Request("http://localhost:3000/api/simpeg/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            // Mock data direct sync untuk test lokal agar tidak memerlukan koneksi live saat test
            mockData: [
              {
                id: "999001",
                nip: "198001012005011009",
                nama_lengkap: "SUDARSONO",
                gelar_depan: "",
                gelar_belakang: "S.Sos.",
                email: "sudarsono@trenggalek.go.id",
                jabatan: "Analis Kebijakan Ahli Muda",
                jabatan_nama: "Analis Kebijakan Ahli Muda",
                eselon: "",
                golongan: "III/c",
                jenis_asn: "PNS",
              },
            ],
          }),
        })
      );

      expect(res.status).toBe(200);
      const json = (await res.json()) as any;
      expect(json.success).toBe(true);
      expect(json.data.inserted).toBeGreaterThanOrEqual(1);
    });
  });

  describe("19.4: Integrasi & Sinkronisasi Master Unit Kerja Induk", () => {
    it("harus memvalidasi apakah unit kerja merupakan OPD Induk berdasarkan format ID", () => {
      expect(SimpegService.isUnitKerjaInduk("0100000000")).toBe(true);
      expect(SimpegService.isUnitKerjaInduk("1000000000")).toBe(true);
      expect(SimpegService.isUnitKerjaInduk("1100000000")).toBe(true);
      // Sub-unit sekolah / puskesmas
      expect(SimpegService.isUnitKerjaInduk("1010010201")).toBe(false);
      expect(SimpegService.isUnitKerjaInduk("1010010000")).toBe(false);
      expect(SimpegService.isUnitKerjaInduk("")).toBe(false);
    });

    it("harus menyaring hanya OPD Induk dan mengabaikan sub-unit saat syncAllUnitKerja", async () => {
      const mockUnits = [
        { id: "0100000000", nama: "SEKRETARIAT DAERAH" },
        { id: "1000000000", nama: "DINAS PENDIDIKAN" },
        { id: "1010010201", nama: "SDN 1 DAWUHAN" }, // non-induk sekolah
        { id: "1010010000", nama: "KORWIL BIDANG PENDIDIKAN" }, // non-induk korwil
      ];

      const res = await SimpegService.syncAllUnitKerja(mockUnits);
      // Hanya 2 OPD Induk yang diambil
      expect(res.total_fetched).toBe(2);
      expect(res.inserted + res.updated).toBe(2);

      // Verifikasi sub-unit tidak ada di database
      const [nonInduk] = await db
        .select()
        .from(unitKerja)
        .where(eq(unitKerja.id, "1010010201"));
      expect(nonInduk).toBeUndefined();
    });

    it("harus otomatis memetakan pegawai sub-unit (sekolah/puskesmas) ke OPD Induknya", async () => {
      const pegawaiSubUnit: SimpegPegawai = {
        id: "999888",
        nip: "198001012005011009",
        nama_lengkap: "GURU TELADAN",
        unit_kerja_id: "1010010201", // ID Sekolah SDN 1 Dawuhan
        opd_id: "10", // OPD Dinas Pendidikan
        jabatan: "Guru Kelas pada SDN 1 Dawuhan",
        jabatan_nama: "Guru Ahli Pertama",
      };

      const syncRes = await SimpegService.syncBatchPegawai([pegawaiSubUnit]);
      expect(syncRes.inserted + syncRes.updated).toBe(1);

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.nip, "198001012005011009"));

      expect(user).toBeDefined();
      // Terpetakan otomatis ke Induk DINAS PENDIDIKAN
      expect(user!.unit_kerja_id).toBe("1000000000");
      expect(user!.unit_kerja).toBe("DINAS PENDIDIKAN");
    });

    it("harus dapat mengambil daftar unit kerja terpaginasi via listUnitKerja", async () => {
      const res = await SimpegService.listUnitKerja({ search: "PENDIDIKAN" });
      expect(res.total).toBeGreaterThanOrEqual(1);
      expect(res.data[0]!.nama).toContain("PENDIDIKAN");
    });

    it("harus menyediakan REST API GET /api/simpeg/unit-kerja untuk admin", async () => {
      const res = await app.handle(
        new Request("http://localhost:3000/api/simpeg/unit-kerja?search=SEKRETARIAT", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${adminToken}`,
          },
        })
      );
      expect(res.status).toBe(200);
      const json = (await res.json()) as any;
      expect(json.success).toBe(true);
      expect(json.data.length).toBeGreaterThanOrEqual(1);
    });

    it("harus menyediakan REST API POST /api/simpeg/unit-kerja/sync untuk admin", async () => {
      const res = await app.handle(
        new Request("http://localhost:3000/api/simpeg/unit-kerja/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            mockData: [{ id: "0200000000", nama: "SEKRETARIAT DPRD" }],
          }),
        })
      );
      expect(res.status).toBe(200);
      const json = (await res.json()) as any;
      expect(json.success).toBe(true);
      expect(json.data.total_fetched).toBe(1);
    });
  });

  afterAll(async () => {
    await db.delete(users).where(inArray(users.nip, TEST_SIMPEG_NIPS));
  });
});
