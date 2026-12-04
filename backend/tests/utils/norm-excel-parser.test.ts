import path from "node:path";
import { describe, it, expect } from "bun:test";
import { parseNormLibraryExcel } from "../../src/utils/norm-excel-parser";

describe("Norm Excel Parser (PENORMAAN_DAN_LIBRARY_LAPORAN_KOMPETENSI.xlsx)", () => {
  const excelPath = path.resolve(
    import.meta.dir,
    "../../../PENORMAAN_DAN_LIBRARY_LAPORAN_KOMPETENSI.xlsx"
  );

  it("should parse exactly 72 LIB_NARASI_KB, 24 LIB_GAMBARAN, and 27 LIB_SARAN items", () => {
    const res = parseNormLibraryExcel(excelPath);

    expect(res.narasiKbList.length).toBe(72);
    expect(res.gambaranList.length).toBe(24);
    expect(res.saranList.length).toBe(27);
  });

  it("should parse status_kompetensi correctly based on min 2 fulfilled key behaviors", () => {
    const res = parseNormLibraryExcel(excelPath);

    const int111 = res.narasiKbList.find((x) => x.kunci === "INT|111");
    const int100 = res.narasiKbList.find((x) => x.kunci === "INT|100");

    expect(int111).toBeDefined();
    expect(int111?.status_kompetensi).toBe("Memenuhi");
    expect(int100).toBeDefined();
    expect(int100?.status_kompetensi).toBe("Belum memenuhi");
  });

  it("should parse LIB_SARAN including tantangan level 2 fields", () => {
    const res = parseNormLibraryExcel(excelPath);

    const int11 = res.saranList.find((x) => x.kode_kb === "INT1.1");
    expect(int11).toBeDefined();
    expect(int11?.singkatan).toBe("INT");
    expect(int11?.nomor_indikator).toBe("1.1");
    expect(int11?.saran_organisasi.length).toBeGreaterThan(10);
    expect(int11?.tantangan_organisasi).toBeTruthy();
  });
});
