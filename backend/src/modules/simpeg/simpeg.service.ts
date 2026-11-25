import { db } from "../../db/connection";
import { users, jenjangJabatan, unitKerja } from "../../db/schema";
import { eq, like, notLike, inArray, and, or, sql, SQL } from "drizzle-orm";
import bcrypt from "bcryptjs";

export interface SimpegPegawai {
  id: string;
  nip: string;
  nama_lengkap: string;
  gelar_depan?: string;
  gelar_belakang?: string;
  email?: string;
  telepon?: string;
  alamat?: string;
  tempat_lahir?: string;
  tanggal_lahir?: string;
  unit_kerja_id?: string;
  opd_id?: string;
  jabatan?: string;
  jabatan_nama?: string;
  jabatan_id?: string;
  golongan?: string;
  eselon?: string;
  jenis_asn?: string;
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
    gelar_belakang?: string | null;
  }): string {
    const rawNama = (p.nama || p.nama_lengkap || "").trim();
    const depan = (p.gelar_depan || "").trim();
    const belakang = (p.gelar_belakang || "").trim();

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
   * Ekstraksi unit kerja dari field jabatan atau data SIMPEG
   */
  static extractUnitKerja(p: SimpegPegawai): string {
    if (!p.jabatan) return "Pemerintah Kabupaten Trenggalek";

    const cleanJabatan = p.jabatan.replace(/\r?\n|\r/g, " ").trim();

    // Deteksi pola "pada [Unit Kerja], [Instansi]"
    const padaMatch = cleanJabatan.match(/pada\s+(.+)$/i);
    if (padaMatch && padaMatch[1]) {
      return padaMatch[1].trim();
    }

    return cleanJabatan;
  }

  /**
   * Pemetaan cerdas ke 14 Jenjang Jabatan PermenPANRB No. 38 Tahun 2017
   */
  static mapToJenjangJabatan(
    p: SimpegPegawai,
    jenjangList: Array<{ id: number; kode: string; nama: string }>
  ) {
    const eselon = (p.eselon || "").toUpperCase().trim();
    const jabNama = (p.jabatan_nama || "").toLowerCase();
    const jabLengkap = (p.jabatan || "").toLowerCase();

    // 1. Cek Eselon Struktural (Perhatikan urutan: cek IV, III, II sebelum I untuk menghindari partial match 'I.')
    if (/^IV(\.|$)/i.test(eselon) || eselon.includes("IV")) {
      const match = jenjangList.find((j) => j.kode === "PENGAWAS");
      if (match) return match;
    }
    if (/^III(\.|$)/i.test(eselon) || eselon.includes("III")) {
      const match = jenjangList.find((j) => j.kode === "ADMINISTRATOR");
      if (match) return match;
    }
    if (/^II(\.|$)/i.test(eselon) || eselon.includes("II")) {
      const match = jenjangList.find((j) => j.kode === "JPT_PRATAMA");
      if (match) return match;
    }
    if (/^I(\.|$)/i.test(eselon)) {
      const match = jenjangList.find((j) => j.kode === "JPT_MADYA") || jenjangList.find((j) => j.kode === "JPT_UTAMA");
      if (match) return match;
    }

    // 2. Cek Jabatan Fungsional Keahlian & Keterampilan (prioritaskan jabatan_nama, lalu fallback ke jabatan)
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

    const fromLengkap = checkFunctional(jabLengkap);
    if (fromLengkap) return fromLengkap;

    // 3. Fallback umum ke PELAKSANA
    const pelaksana = jenjangList.find((j) => j.kode === "PELAKSANA");
    return pelaksana || jenjangList[0];
  }

  /**
   * Mengambil metadata info dari SIMPEG (jumlah total pegawai)
   */
  static async getSimpegInfo(): Promise<{ total_available: number }> {
    const baseUrl = process.env.SIMPEG_API_URL || "https://bkdtrenggalek.net/api_tes/pegawai";
    const username = process.env.SIMPEG_API_USER || "";
    const password = process.env.SIMPEG_API_PASSWORD || "";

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

    return { total_available: 9778 };
  }

  /**
   * Mengambil data langsung dari endpoint SIMPEG
   */
  static async fetchFromSimpeg(options?: {
    page?: number;
    limit?: number;
  }): Promise<{ items: SimpegPegawai[]; total_count: number }> {
    const baseUrl = process.env.SIMPEG_API_URL || "https://bkdtrenggalek.net/api_tes/pegawai";
    const username = process.env.SIMPEG_API_USER || "";
    const password = process.env.SIMPEG_API_PASSWORD || "";

    const page = options?.page ?? 1;
    const limit = options?.limit ?? 50;
    const offset = Math.max(0, (page - 1) * limit);

    const url = new URL(baseUrl);
    url.searchParams.set("offset", String(offset));
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("page", String(page));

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
      throw new Error(`Gagal menghubungi API SIMPEG: HTTP ${response.status} ${response.statusText}`);
    }

    const json = (await response.json()) as {
      data?: SimpegPegawai[];
      result?: SimpegPegawai[];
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
      jenjangId: number | null;
      resolvedUnitKerjaId: string | null;
      resolvedUnitKerjaNama: string;
      cleanJabatan: string;
    }> = [];

    for (const p of pegawaiList) {
      const nip = (p.nip || "").trim();
      if (!nip) {
        result.skipped++;
        continue;
      }

      const rawNama = (p.nama_lengkap || "").trim();
      const rawGelarDepan = (p.gelar_depan || "").trim() || null;
      const rawGelarBelakang = (p.gelar_belakang || "").trim() || null;
      const jenjang = this.mapToJenjangJabatan(p, jenjangList);

      // Standarisasi Unit Kerja Induk
      const rawOpdId = (p.opd_id || "").trim();
      const rawUnitKerjaId = (p.unit_kerja_id || "").trim();
      let resolvedUnitKerjaId: string | null = null;
      let resolvedUnitKerjaNama: string = this.extractUnitKerja(p);

      if (rawUnitKerjaId && unitKerjaMap.has(rawUnitKerjaId)) {
        resolvedUnitKerjaId = rawUnitKerjaId;
        resolvedUnitKerjaNama = unitKerjaMap.get(rawUnitKerjaId)!;
      } else if (rawOpdId) {
        const indukFromOpd = rawOpdId.padStart(2, "0") + "00000000";
        if (unitKerjaMap.has(indukFromOpd)) {
          resolvedUnitKerjaId = indukFromOpd;
          resolvedUnitKerjaNama = unitKerjaMap.get(indukFromOpd)!;
        }
      }

      if (!resolvedUnitKerjaId && rawUnitKerjaId.length >= 2) {
        const indukFromPrefix = rawUnitKerjaId.slice(0, 2) + "00000000";
        if (unitKerjaMap.has(indukFromPrefix)) {
          resolvedUnitKerjaId = indukFromPrefix;
          resolvedUnitKerjaNama = unitKerjaMap.get(indukFromPrefix)!;
        }
      }

      const cleanJabatan = (p.jabatan_nama || p.jabatan || "-").replace(/\r?\n|\r/g, " ").trim();

      validPegawai.push({
        p,
        nip,
        rawNama,
        rawGelarDepan,
        rawGelarBelakang,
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
    const toInsertCandidates: Array<{
      nip: string;
      nama: string;
      gelar_depan: string | null;
      gelar_belakang: string | null;
      email: string | null;
      role: "PESERTA";
      jabatan: string;
      instansi: string;
      unit_kerja: string;
      unit_kerja_id: string | null;
      jenjang_jabatan_id: number | null;
    }> = [];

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
            email: item.p.email?.trim() || null,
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
          email: item.p.email?.trim() || null,
          role: "PESERTA",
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

    // 5. Eksekusi INSERT: Parallel Password Hashing (Multi-Core) + Single Bulk Insert Query
    if (toInsertCandidates.length > 0) {
      try {
        const insertRows = await Promise.all(
          toInsertCandidates.map(async (cand) => {
            const passwordHash = await bcrypt.hash(cand.nip, 10);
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
            const passwordHash = await bcrypt.hash(cand.nip, 10);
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
