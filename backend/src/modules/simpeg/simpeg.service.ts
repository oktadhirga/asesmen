import { db } from "../../db/connection";
import { users, jenjangJabatan, unitKerja } from "../../db/schema";
import { eq, like, notLike, inArray, and, or, sql, SQL } from "drizzle-orm";
import bcrypt from "bcryptjs";

export interface SimpegPegawai {
  unor?: string;
  nama: string;
  gelar_depan?: string;
  gelar_blk?: string;
  nip_baru: string;
  tempat_lahir_nama?: string;
  tgl_lahir?: string;
  jenis_kelamin?: string;
  pangkat?: string;
  gol_nama?: string;
  tmt_golongan?: string;
  jabatan_nama?: string;
  tmt_jabatan?: string;
  unit_kerja?: string;
  unker?: string;
  rumpun?: string;
  kelas_jabatan?: string;
  nama_tingkat_pendidikan?: string;
  nama_pendidikan?: string;
  email?: string;
  masa_kerja?: string;
}

export interface SimpegUnitKerja {
  id: string;
  nama: string;
}

export interface UnitKerjaSyncResult {
  total_fetched: number;
  inserted: number;
  updated: number;
  errors: string[];
}

export interface SyncResult {
  total_fetched: number;
  inserted: number;
  updated: number;
  skipped: number;
  errors: string[];
}

export class SimpegService {
  /**
   * Format nama lengkap dengan gelar depan dan belakang secara rapi
   */
  static formatNamaLengkap(p: {
    nama?: string | null;
    nama_lengkap?: string | null;
    gelar_depan?: string | null;
    gelar_blk?: string | null;
    gelar_belakang?: string | null;
  }): string {
    const rawNama = (p.nama || p.nama_lengkap || "").trim();
    const depan = (p.gelar_depan || "").trim();
    const belakang = (p.gelar_blk || p.gelar_belakang || "").trim();

    let full = rawNama;
    if (depan) {
      full = `${depan} ${full}`;
    }
    if (belakang) {
      full = `${full}, ${belakang}`;
    }

    return full.trim();
  }

  /**
   * Normalisasi kode jenis kelamin (M -> L, F -> P)
   */
  static normalizeJenisKelamin(jk?: string | null): string | null {
    if (!jk) return null;
    const val = jk.trim().toUpperCase();
    if (val === "M" || val === "L" || val === "LAKI-LAKI") return "L";
    if (val === "F" || val === "P" || val === "PEREMPUAN") return "P";
    return val;
  }

  /**
   * Ekstraksi unit kerja dari field data SIMPEG
   */
  static extractUnitKerja(p: SimpegPegawai): string {
    if (p.unker) {
      return p.unker.replace(/\r?\n|\r/g, " ").trim();
    }
    return "Pemerintah Kabupaten Trenggalek";
  }

  /**
   * Pemetaan cerdas ke 14 Jenjang Jabatan PermenPANRB No. 38 Tahun 2017
   */
  static mapToJenjangJabatan(
    p: SimpegPegawai,
    jenjangList: Array<{ id: number; kode: string; nama: string }>
  ) {
    const rumpun = (p.rumpun || "").toUpperCase().trim();
    const jabNama = (p.jabatan_nama || "").toLowerCase();

    // 1. Cek Rumpun Struktural (Eselon)
    if (rumpun.includes("ESELON IV") || rumpun.includes("IV")) {
      const match = jenjangList.find((j) => j.kode === "PENGAWAS");
      if (match) return match;
    }
    if (rumpun.includes("ESELON III") || rumpun.includes("III")) {
      const match = jenjangList.find((j) => j.kode === "ADMINISTRATOR");
      if (match) return match;
    }
    if (rumpun.includes("ESELON II") || rumpun.includes("II")) {
      const match = jenjangList.find((j) => j.kode === "JPT_PRATAMA");
      if (match) return match;
    }
    if (rumpun.includes("ESELON I") || rumpun.includes("ESELON 1")) {
      const match = jenjangList.find((j) => j.kode === "JPT_MADYA") || jenjangList.find((j) => j.kode === "JPT_UTAMA");
      if (match) return match;
    }

    // 2. Cek Jabatan Fungsional Keahlian & Keterampilan dari jabatan_nama
    const checkFunctional = (text: string) => {
      if (!text) return null;
      if (text.includes("ahli utama")) return jenjangList.find((j) => j.kode === "JF_AHLI_UTAMA");
      if (text.includes("ahli madya")) return jenjangList.find((j) => j.kode === "JF_AHLI_MADYA");
      if (text.includes("ahli muda") || text.includes("muda")) return jenjangList.find((j) => j.kode === "JF_AHLI_MUDA");
      if (text.includes("ahli pertama") || text.includes("pertama")) return jenjangList.find((j) => j.kode === "JF_AHLI_PERTAMA");
      if (text.includes("penyelia")) return jenjangList.find((j) => j.kode === "JF_PENYELIA");
      if (text.includes("mahir")) return jenjangList.find((j) => j.kode === "JF_MAHIR");
      if (text.includes("terampil")) return jenjangList.find((j) => j.kode === "JF_TERAMPIL");
      if (text.includes("pemula")) return jenjangList.find((j) => j.kode === "JF_PEMULA");
      return null;
    };

    const fromNama = checkFunctional(jabNama);
    if (fromNama) return fromNama;

    // 3. Fallback umum ke PELAKSANA
    const pelaksana = jenjangList.find((j) => j.kode === "PELAKSANA");
    return pelaksana || jenjangList[0];
  }

  /**
   * Mengambil metadata info dari SIMPEG (jumlah total pegawai asesmen)
   */
  static async getSimpegInfo(): Promise<{ total_available: number }> {
    const rawUrl =
      process.env.SIMPEG_ASESMEN_API_URL ||
      process.env.SIMPEG_API_URL ||
      "https://bkdtrenggalek.net/api_asesmen/pns_asesmen";
    const username =
      process.env.SIMPEG_ASESMEN_API_USER || process.env.SIMPEG_API_USER || "";
    const password =
      process.env.SIMPEG_ASESMEN_API_PASSWORD || process.env.SIMPEG_API_PASSWORD || "";

    const baseUrl = rawUrl.split("?")[0] || rawUrl;
    const url = new URL(baseUrl);
    url.searchParams.set("offset", "0");
    url.searchParams.set("limit", "1");

    const headers: Record<string, string> = {
      Accept: "application/json",
    };

    if (username && password) {
      const credentials = Buffer.from(`${username}:${password}`).toString("base64");
      headers["Authorization"] = `Basic ${credentials}`;
    }

    try {
      const response = await fetch(url.toString(), {
        method: "GET",
        headers,
      });

      if (response.ok) {
        const json = (await response.json()) as any;
        return { total_available: Number(json.count) || 0 };
      }
    } catch {
      // Fallback
    }

    return { total_available: 4806 };
  }

  /**
   * Mengambil data langsung dari endpoint SIMPEG Asesmen (dengan parallel chunking jika limit > 10)
   */
  static async fetchFromSimpeg(options?: {
    page?: number;
    limit?: number;
    offset?: number;
  }): Promise<{ items: SimpegPegawai[]; total_count: number }> {
    const rawUrl =
      process.env.SIMPEG_ASESMEN_API_URL ||
      process.env.SIMPEG_API_URL ||
      "https://bkdtrenggalek.net/api_asesmen/pns_asesmen";
    const username =
      process.env.SIMPEG_ASESMEN_API_USER || process.env.SIMPEG_API_USER || "";
    const password =
      process.env.SIMPEG_ASESMEN_API_PASSWORD || process.env.SIMPEG_API_PASSWORD || "";

    const page = options?.page ?? 1;
    const limit = Math.max(1, options?.limit ?? 50);
    const startOffset = options?.offset ?? Math.max(0, (page - 1) * limit);

    const baseUrl = rawUrl.split("?")[0] || rawUrl;

    const headers: Record<string, string> = {
      Accept: "application/json",
    };

    if (username && password) {
      const credentials = Buffer.from(`${username}:${password}`).toString("base64");
      headers["Authorization"] = `Basic ${credentials}`;
    }

    // Jika limit <= 10, lakukan 1 kali pemanggilan langsung
    if (limit <= 10) {
      const url = new URL(baseUrl);
      url.searchParams.set("offset", String(startOffset));
      url.searchParams.set("limit", String(limit));

      const response = await fetch(url.toString(), {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(6000),
      });

      if (!response.ok) {
        throw new Error(`Gagal menghubungi API SIMPEG: HTTP ${response.status} ${response.statusText}`);
      }

      const json = (await response.json()) as any;
      const count = Number(json?.count) || 0;
      const items = Array.isArray(json?.result)
        ? json.result
        : Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json)
        ? json
        : [];
      return { items: items.slice(0, limit), total_count: count };
    }

    // Karena server BKD mengunci limit max 10/request, bagi ke sub-request paralel @10 data
    const subOffsets: number[] = [];
    for (let i = 0; i < limit; i += 10) {
      subOffsets.push(startOffset + i);
    }

    const responses = await Promise.all(
      subOffsets.map(async (subOff) => {
        try {
          const u = new URL(baseUrl);
          u.searchParams.set("offset", String(subOff));
          u.searchParams.set("limit", "10");

          const res = await fetch(u.toString(), {
            method: "GET",
            headers,
            signal: AbortSignal.timeout(8000),
          });

          if (!res.ok) return { items: [] as SimpegPegawai[], count: 0 };
          const json = (await res.json()) as any;
          const items = Array.isArray(json?.result)
            ? json.result
            : Array.isArray(json?.data)
            ? json.data
            : [];
          return { items, count: Number(json?.count) || 0 };
        } catch {
          return { items: [] as SimpegPegawai[], count: 0 };
        }
      })
    );

    const allItems = responses.flatMap((r) => r.items);
    const totalCount = responses.find((r) => r.count > 0)?.count || allItems.length;

    return { items: allItems.slice(0, limit), total_count: totalCount };
  }

  /**
   * Mengambil data master Unit Kerja dari API SIMPEG
   */
  static async fetchUnitKerjaFromSimpeg(options?: {
    offset?: number;
    limit?: number;
  }): Promise<{ items: SimpegUnitKerja[]; total_count: number }> {
    const baseUrl = process.env.SIMPEG_UNIT_KERJA_API_URL || "https://bkdtrenggalek.net/api_tes/unit_kerja";
    const username = process.env.SIMPEG_API_USER || "";
    const password = process.env.SIMPEG_API_PASSWORD || "";

    const offset = options?.offset ?? 0;
    const limit = options?.limit ?? 500;

    const url = new URL(baseUrl);
    url.searchParams.set("offset", String(offset));
    url.searchParams.set("limit", String(limit));

    const headers: Record<string, string> = {
      Accept: "application/json",
    };

    if (username && password) {
      const credentials = Buffer.from(`${username}:${password}`).toString("base64");
      headers["Authorization"] = `Basic ${credentials}`;
    }

    const response = await fetch(url.toString(), {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) {
      throw new Error(`Gagal menghubungi API Unit Kerja SIMPEG: HTTP ${response.status} ${response.statusText}`);
    }

    const json = (await response.json()) as {
      data?: SimpegUnitKerja[];
      result?: SimpegUnitKerja[];
      count?: number;
      [key: string]: any;
    };

    const count = Number(json.count) || 0;

    if (Array.isArray(json)) {
      return { items: json, total_count: count || json.length };
    }
    if (json && Array.isArray(json.data)) {
      return { items: json.data, total_count: count || json.data.length };
    }
    if (json && Array.isArray(json.result)) {
      return { items: json.result, total_count: count || json.result.length };
    }

    return { items: [], total_count: count };
  }

  /**
   * Menentukan apakah suatu unit kerja merupakan Unit Kerja Induk / OPD tingkat induk.
   * Format di SIMPEG BKPSDM Trenggalek: Kode 10 digit yang berakhiran '00000000' (misal: '0100000000', '1000000000').
   */
  static isUnitKerjaInduk(id: string): boolean {
    const cleanId = (id || "").trim();
    return cleanId.length === 10 && cleanId.endsWith("00000000");
  }

  /**
   * Membersihkan data unit kerja non-induk (sub-unit seperti sekolah, puskesmas, korwil)
   * dan merapikan referensi unit_kerja_id pada tabel users ke OPD Induknya.
   */
  static async cleanupNonIndukUnitKerja(): Promise<{ deletedUnits: number; updatedUsers: number }> {
    const nonIndukUnits = await db
      .select({ id: unitKerja.id })
      .from(unitKerja)
      .where(notLike(unitKerja.id, "%00000000"));

    let updatedUsers = 0;
    const nonIndukIds = nonIndukUnits.map((u) => u.id);

    if (nonIndukIds.length > 0) {
      const rows = await db
        .select({ id: unitKerja.id, nama: unitKerja.nama })
        .from(unitKerja)
        .where(like(unitKerja.id, "%00000000"));

      const indukMap = new Map<string, string>();
      for (const r of rows) {
        indukMap.set(r.id, r.nama);
      }

      // Update users yang mereferensikan sub-unit ke Induknya
      const affectedUsers = await db
        .select({ id: users.id, unit_kerja_id: users.unit_kerja_id })
        .from(users)
        .where(inArray(users.unit_kerja_id, nonIndukIds));

      for (const u of affectedUsers) {
        if (!u.unit_kerja_id) continue;
        const prefixInduk = u.unit_kerja_id.slice(0, 2) + "00000000";
        if (indukMap.has(prefixInduk)) {
          await db
            .update(users)
            .set({
              unit_kerja_id: prefixInduk,
              unit_kerja: indukMap.get(prefixInduk)!,
            })
            .where(eq(users.id, u.id));
        } else {
          await db
            .update(users)
            .set({ unit_kerja_id: null })
            .where(eq(users.id, u.id));
        }
        updatedUsers++;
      }

      // Hapus seluruh sub-unit non-induk dari tabel master unit_kerja
      await db.delete(unitKerja).where(inArray(unitKerja.id, nonIndukIds));
    }

    return {
      deletedUnits: nonIndukIds.length,
      updatedUsers,
    };
  }

  /**
   * Melakukan sinkronisasi penuh seluruh data Unit Kerja dari SIMPEG ke database lokal
   */
  static async syncAllUnitKerja(mockItems?: SimpegUnitKerja[]): Promise<UnitKerjaSyncResult> {
    const syncRes: UnitKerjaSyncResult = {
      total_fetched: 0,
      inserted: 0,
      updated: 0,
      errors: [],
    };

    let items: SimpegUnitKerja[] = [];
    if (mockItems && Array.isArray(mockItems)) {
      items = mockItems;
    } else {
      let offset = 0;
      const limit = 500;

      while (true) {
        try {
          const fetchRes = await this.fetchUnitKerjaFromSimpeg({ offset, limit });
          if (!fetchRes.items || fetchRes.items.length === 0) break;
          items.push(...fetchRes.items);
          if (fetchRes.items.length < limit) break;
          offset += limit;
          if (offset >= 10000) break;
        } catch (err: any) {
          syncRes.errors.push(`Gagal mengambil data unit kerja (offset ${offset}): ${err.message}`);
          break;
        }
      }
    }

    // Filter HANYA Unit Kerja Induk (OPD tingkat induk / dinas / badan / kecamatan / sekretariat)
    const indukItems = items.filter((item) => this.isUnitKerjaInduk(item.id));
    syncRes.total_fetched = indukItems.length;

    for (const item of indukItems) {
      try {
        const id = (item.id || "").trim();
        const nama = (item.nama || "").replace(/\r?\n|\r/g, " ").trim();
        if (!id || !nama) continue;

        const [existing] = await db
          .select({ id: unitKerja.id })
          .from(unitKerja)
          .where(eq(unitKerja.id, id));

        if (existing) {
          await db
            .update(unitKerja)
            .set({ nama })
            .where(eq(unitKerja.id, id));
          syncRes.updated++;
        } else {
          await db.insert(unitKerja).values({ id, nama });
          syncRes.inserted++;
        }
      } catch (err: any) {
        syncRes.errors.push(`Unit Kerja ID ${item.id}: ${err.message}`);
      }
    }

    // Bersihkan sub-unit jika ada di database
    try {
      await this.cleanupNonIndukUnitKerja();
    } catch (err: any) {
      console.warn("Cleanup non-induk unit kerja warning:", err.message);
    }

    return syncRes;
  }

  /**
   * Mendapatkan Map master unit kerja (id -> nama).
   * Otomatis melakukan sinkronisasi jika tabel unit_kerja masih kosong.
   */
  static async getUnitKerjaMap(): Promise<Map<string, string>> {
    let rows = await db
      .select({
        id: unitKerja.id,
        nama: unitKerja.nama,
      })
      .from(unitKerja);

    // Auto-sync jika tabel master unit_kerja di database lokal masih kosong (hindari outbound call di test runner)
    if (rows.length === 0 && process.env.NODE_ENV !== "test") {
      try {
        await this.syncAllUnitKerja();
        rows = await db
          .select({
            id: unitKerja.id,
            nama: unitKerja.nama,
          })
          .from(unitKerja);
      } catch (err) {
        console.warn("Gagal auto-sync master Unit Kerja:", err);
      }
    }

    const map = new Map<string, string>();
    for (const r of rows) {
      map.set(r.id, r.nama);
    }
    return map;
  }

  /**
   * Mengambil daftar Unit Kerja tersimpan untuk antarmuka Admin & dropdown filter
   */
  static async listUnitKerja(options?: {
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    data: Array<{
      id: string;
      nama: string;
      created_at: Date | null;
      updated_at: Date | null;
      total_pegawai: number;
    }>;
    total: number;
  }> {
    const page = Math.max(1, Number(options?.page) || 1);
    const limit = Math.max(1, Math.min(1000, Number(options?.limit) || 50));
    const offset = (page - 1) * limit;

    const conditions: SQL[] = [];
    if (options?.search && options.search.trim() !== "") {
      const q = `%${options.search.trim()}%`;
      conditions.push(or(like(unitKerja.nama, q), like(unitKerja.id, q))!);
    }
    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRes] = await db
      .select({ count: sql<number>`count(*)` })
      .from(unitKerja)
      .where(whereClause);
    const total = Number(countRes?.count || 0);

    const rows = await db
      .select({
        id: unitKerja.id,
        nama: unitKerja.nama,
        created_at: unitKerja.created_at,
        updated_at: unitKerja.updated_at,
        total_pegawai: sql<number>`count(${users.id})`,
      })
      .from(unitKerja)
      .leftJoin(users, eq(unitKerja.id, users.unit_kerja_id))
      .where(whereClause)
      .groupBy(unitKerja.id, unitKerja.nama, unitKerja.created_at, unitKerja.updated_at)
      .orderBy(unitKerja.nama)
      .limit(limit)
      .offset(offset);

    return {
      data: rows.map((r) => ({
        ...r,
        total_pegawai: Number(r.total_pegawai || 0),
      })),
      total,
    };
  }

  /**
   * Melakukan operasi Upsert atomik untuk kumpulan data pegawai (High Performance Bulk Sync)
   */
  static async syncBatchPegawai(pegawaiList: SimpegPegawai[]): Promise<SyncResult> {
    const jenjangList = await db
      .select({
        id: jenjangJabatan.id,
        kode: jenjangJabatan.kode,
        nama: jenjangJabatan.nama,
      })
      .from(jenjangJabatan);

    // Ambil mapping unit kerja untuk standarisasi otomatis
    const unitKerjaMap = await this.getUnitKerjaMap();

    const result: SyncResult = {
      total_fetched: pegawaiList.length,
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: [],
    };

    // 1. Pemrosesan in-memory data mentah pegawai
    const validPegawai: Array<{
      p: SimpegPegawai;
      nip: string;
      rawNama: string;
      rawGelarDepan: string | null;
      rawGelarBelakang: string | null;
      tempatLahir: string | null;
      tanggalLahir: string | null;
      jenisKelamin: string | null;
      pangkat: string | null;
      golongan: string | null;
      tmtGolongan: string | null;
      tmtJabatan: string | null;
      rumpun: string | null;
      tingkatPendidikan: string | null;
      pendidikan: string | null;
      email: string | null;
      masaKerja: string | null;
      jenjangId: number | null;
      resolvedUnitKerjaId: string | null;
      resolvedUnitKerjaNama: string;
      cleanJabatan: string;
    }> = [];

    for (const p of pegawaiList) {
      const nip = (p.nip_baru || "").trim();
      if (!nip) {
        result.skipped++;
        continue;
      }

      const rawNama = (p.nama || "").trim();
      const rawGelarDepan = (p.gelar_depan || "").trim() || null;
      const rawGelarBelakang = (p.gelar_blk || "").trim() || null;
      const jenjang = this.mapToJenjangJabatan(p, jenjangList);

      // Standarisasi Unit Kerja Induk
      const rawUnitKerjaId = (p.unit_kerja || p.unor || "").trim();
      let resolvedUnitKerjaId: string | null = null;
      let resolvedUnitKerjaNama: string = this.extractUnitKerja(p);

      if (rawUnitKerjaId && unitKerjaMap.has(rawUnitKerjaId)) {
        resolvedUnitKerjaId = rawUnitKerjaId;
        resolvedUnitKerjaNama = unitKerjaMap.get(rawUnitKerjaId)!;
      } else if (rawUnitKerjaId.length >= 2) {
        const indukFromPrefix = rawUnitKerjaId.slice(0, 2) + "00000000";
        if (unitKerjaMap.has(indukFromPrefix)) {
          resolvedUnitKerjaId = indukFromPrefix;
          resolvedUnitKerjaNama = unitKerjaMap.get(indukFromPrefix)!;
        }
      }

      const cleanJabatan = (p.jabatan_nama || "-").replace(/\r?\n|\r/g, " ").trim();

      validPegawai.push({
        p,
        nip,
        rawNama,
        rawGelarDepan,
        rawGelarBelakang,
        tempatLahir: (p.tempat_lahir_nama || "").trim() || null,
        tanggalLahir: (p.tgl_lahir || "").trim() || null,
        jenisKelamin: this.normalizeJenisKelamin(p.jenis_kelamin),
        pangkat: (p.pangkat || "").trim() || null,
        golongan: (p.gol_nama || "").trim() || null,
        tmtGolongan: (p.tmt_golongan || "").trim() || null,
        tmtJabatan: (p.tmt_jabatan || "").trim() || null,
        rumpun: (p.rumpun || "").trim() || null,
        tingkatPendidikan: (p.nama_tingkat_pendidikan || "").trim() || null,
        pendidikan: (p.nama_pendidikan || "").trim() || null,
        email: (p.email || "").trim() || null,
        masaKerja: (p.masa_kerja || "").trim() || null,
        jenjangId: jenjang?.id || null,
        resolvedUnitKerjaId,
        resolvedUnitKerjaNama,
        cleanJabatan,
      });
    }

    if (validPegawai.length === 0) {
      return result;
    }

    // 2. Bulk Check: Ambil seluruh NIP yang sudah ada dalam 1 query SQL IN (...)
    const batchNips = validPegawai.map((item) => item.nip);
    const existingUsers = await db
      .select({
        id: users.id,
        nip: users.nip,
      })
      .from(users)
      .where(inArray(users.nip, batchNips));

    const existingMap = new Map<string, number>();
    for (const u of existingUsers) {
      existingMap.set(u.nip, u.id);
    }

    // 3. Klasifikasi antrean UPDATE dan INSERT
    const toUpdate: Array<{ id: number; data: any; nip: string }> = [];
    const toInsertCandidates: Array<typeof users.$inferInsert> = [];

    for (const item of validPegawai) {
      const existingId = existingMap.get(item.nip);
      if (existingId) {
        toUpdate.push({
          id: existingId,
          nip: item.nip,
          data: {
            nama: item.rawNama,
            gelar_depan: item.rawGelarDepan,
            gelar_belakang: item.rawGelarBelakang,
            tempat_lahir: item.tempatLahir,
            tanggal_lahir: item.tanggalLahir,
            jenis_kelamin: item.jenisKelamin,
            pangkat: item.pangkat,
            golongan: item.golongan,
            tmt_golongan: item.tmtGolongan,
            tmt_jabatan: item.tmtJabatan,
            rumpun: item.rumpun,
            tingkat_pendidikan: item.tingkatPendidikan,
            pendidikan: item.pendidikan,
            ...(item.email ? { email: item.email } : {}),
            masa_kerja: item.masaKerja,
            jabatan: item.cleanJabatan,
            instansi: "Pemerintah Kabupaten Trenggalek",
            unit_kerja: item.resolvedUnitKerjaNama,
            unit_kerja_id: item.resolvedUnitKerjaId,
            jenjang_jabatan_id: item.jenjangId,
          },
        });
      } else {
        toInsertCandidates.push({
          nip: item.nip,
          nama: item.rawNama,
          gelar_depan: item.rawGelarDepan,
          gelar_belakang: item.rawGelarBelakang,
          tempat_lahir: item.tempatLahir,
          tanggal_lahir: item.tanggalLahir,
          jenis_kelamin: item.jenisKelamin,
          pangkat: item.pangkat,
          golongan: item.golongan,
          tmt_golongan: item.tmtGolongan,
          tmt_jabatan: item.tmtJabatan,
          rumpun: item.rumpun,
          tingkat_pendidikan: item.tingkatPendidikan,
          pendidikan: item.pendidikan,
          masa_kerja: item.masaKerja,
          email: item.email,
          role: "PESERTA",
          password_hash: "",
          jabatan: item.cleanJabatan,
          instansi: "Pemerintah Kabupaten Trenggalek",
          unit_kerja: item.resolvedUnitKerjaNama,
          unit_kerja_id: item.resolvedUnitKerjaId,
          jenjang_jabatan_id: item.jenjangId,
        });
      }
    }

    // 4. Eksekusi UPDATE secara paralel
    if (toUpdate.length > 0) {
      await Promise.all(
        toUpdate.map(async (u) => {
          try {
            await db.update(users).set(u.data).where(eq(users.id, u.id));
            result.updated++;
          } catch (err: any) {
            result.errors.push(`Update NIP ${u.nip}: ${err.message}`);
          }
        })
      );
    }

    // 5. Eksekusi INSERT: Native Multi-Core Password Hashing + Bulk Insert
    if (toInsertCandidates.length > 0) {
      const hashPassword = async (raw: string): Promise<string> => {
        if (typeof Bun !== "undefined" && Bun.password?.hash) {
          return Bun.password.hash(raw, { algorithm: "bcrypt", cost: 10 });
        }
        return bcrypt.hash(raw, 10);
      };

      try {
        const insertRows = await Promise.all(
          toInsertCandidates.map(async (cand) => {
            const passwordHash = await hashPassword(cand.nip);
            return {
              ...cand,
              password_hash: passwordHash,
            };
          })
        );

        // Bulk insert multi-rows dalam 1 kali transaksi query MySQL
        await db.insert(users).values(insertRows);
        result.inserted += insertRows.length;
      } catch (err: any) {
        // Fallback aman per-baris jika terjadi kendala pada salah satu record
        for (const cand of toInsertCandidates) {
          try {
            const passwordHash = await hashPassword(cand.nip);
            await db.insert(users).values({
              ...cand,
              password_hash: passwordHash,
            });
            result.inserted++;
          } catch (innerErr: any) {
            result.errors.push(`Insert NIP ${cand.nip}: ${innerErr.message}`);
          }
        }
      }
    }

    return result;
  }
}
