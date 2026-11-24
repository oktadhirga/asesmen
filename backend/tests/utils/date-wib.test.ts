import { describe, it, expect } from "bun:test";
import {
  toWibDateTimeLocalInput,
  wibLocalInputToIso,
  formatWibDateTime,
  getWibCurrentTime,
} from "../../../frontend/src/lib/utils/date";

describe("TDD Tahap 21: Standarisasi Waktu & Zona Waktu WIB (Asia/Jakarta)", () => {
  it("toWibDateTimeLocalInput harus mengonversi UTC ISO string ke waktu lokal WIB tanpa pergeseran 7 jam", () => {
    // 04:00 UTC sama dengan 11:00 WIB (UTC+7)
    const isoUtc = "2026-11-24T04:00:00.000Z";
    const result = toWibDateTimeLocalInput(isoUtc);
    expect(result).toBe("2026-11-24T11:00");
  });

  it("wibLocalInputToIso harus mengonversi string YYYY-MM-DDTHH:mm input form ke ISO UTC yang valid", () => {
    // Input 11:00 WIB harus menghasilkan 04:00 UTC
    const inputVal = "2026-11-24T11:00";
    const isoResult = wibLocalInputToIso(inputVal);
    expect(isoResult).toBe("2026-11-24T04:00:00.000Z");
  });

  it("harus idempotent saat operasi roundtrip (Input form -> Simpan ISO -> Ambil kembali untuk Edit)", () => {
    const inputAwal = "2026-11-24T11:00";
    const payloadTersimpan = wibLocalInputToIso(inputAwal);
    const inputSaatEdit = toWibDateTimeLocalInput(payloadTersimpan);

    // Nilai saat diedit harus persis sama dengan yang diinput awal (tetap 11:00, bukan mundur jadi 04:00)
    expect(inputSaatEdit).toBe(inputAwal);
  });

  it("formatWibDateTime harus menampilkan tanggal dan jam dalam zona waktu Asia/Jakarta dengan akhiran WIB", () => {
    const isoUtc = "2026-11-24T04:00:00.000Z";
    const formatted = formatWibDateTime(isoUtc);

    expect(formatted).toContain("24");
    expect(formatted).toContain("Nov");
    expect(formatted).toContain("2026");
    expect(formatted).toContain("11.00");
    expect(formatted).toContain("WIB");
  });

  it("getWibCurrentTime harus mengembalikan string waktu dengan akhiran WIB", () => {
    const clock = getWibCurrentTime();
    expect(clock).toMatch(/^\d{2}\.\d{2}\.\d{2} WIB$/);
  });
});
