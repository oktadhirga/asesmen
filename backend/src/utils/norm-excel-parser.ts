import fs from "node:fs";
import zlib from "node:zlib";

export interface LibNarasiKbItem {
  kunci: string; // e.g. "INT|111"
  singkatan: string; // e.g. "INT"
  kompetensi: string;
  kombinasi_kb: string;
  narasi: string;
  status_kompetensi: string;
}

export interface LibGambaranItem {
  kunci: string; // e.g. "K1|110"
  klaster_kode: string; // K1, K2, K3
  klaster_nama: string;
  kombinasi: string;
  narasi: string;
}

export interface LibSaranItem {
  kode_kb: string; // e.g. "INT1.1"
  singkatan: string; // e.g. "INT"
  nomor_indikator: string; // e.g. "1.1"
  kompetensi: string;
  deskripsi_kb: string;
  saran_organisasi: string;
  saran_atasan: string;
  saran_ybs: string;
  tantangan_organisasi: string | null;
  tantangan_atasan: string | null;
  tantangan_ybs: string | null;
}

export interface ParsedNormLibraryResult {
  narasiKbList: LibNarasiKbItem[];
  gambaranList: LibGambaranItem[];
  saranList: LibSaranItem[];
}

function unzipXlsxSync(buffer: Buffer): Record<string, string> {
  const files: Record<string, string> = {};
  let offset = 0;
  while (offset < buffer.length - 4) {
    const sig = buffer.readUInt32LE(offset);
    if (sig === 0x04034b50) {
      const compMethod = buffer.readUInt16LE(offset + 8);
      const compSize = buffer.readUInt32LE(offset + 18);
      const nameLen = buffer.readUInt16LE(offset + 26);
      const extraLen = buffer.readUInt16LE(offset + 28);
      const name = buffer.toString("utf8", offset + 30, offset + 30 + nameLen);
      const dataStart = offset + 30 + nameLen + extraLen;
      const compData = buffer.subarray(dataStart, dataStart + compSize);
      if (compMethod === 0) {
        files[name] = compData.toString("utf8");
      } else if (compMethod === 8) {
        files[name] = zlib.inflateRawSync(compData).toString("utf8");
      }
      offset = dataStart + compSize;
    } else {
      offset++;
    }
  }
  return files;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseSharedStrings(xml: string | undefined): string[] {
  if (!xml) return [];
  const result: string[] = [];
  const siRegex = /<si>(.*?)<\/si>/gs;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(xml)) !== null) {
    const siBody = siMatch[1]!;
    const parts: string[] = [];
    const tRegex = /<t[^>]*>(.*?)<\/t>/gs;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(siBody)) !== null) {
      parts.push(decodeXmlEntities(tMatch[1]!));
    }
    result.push(parts.join(""));
  }
  return result;
}

function parseSheetRows(
  xml: string,
  sharedStrings: string[]
): { rowNum: number; cells: Record<string, string> }[] {
  const rows: { rowNum: number; cells: Record<string, string> }[] = [];
  const rowRegex = /<row r="(\d+)"[^>]*>(.*?)<\/row>/gs;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(xml)) !== null) {
    const rowNum = parseInt(rowMatch[1]!, 10);
    const rowContent = rowMatch[2]!;
    const cells: Record<string, string> = {};
    const cellRegex = /<c r="([A-Z]+)\d+"([^>]*)>(.*?)<\/c>/gs;
    let cellMatch: RegExpExecArray | null;

    while ((cellMatch = cellRegex.exec(rowContent)) !== null) {
      const col = cellMatch[1]!;
      const attrs = cellMatch[2] || "";
      const cellBody = cellMatch[3]!;
      const typeMatch = /t="([^"]+)"/.exec(attrs);
      const cellType = typeMatch ? typeMatch[1] : "";

      let val = "";
      if (cellType === "s") {
        const vMatch = /<v[^>]*>(\d+)<\/v>/s.exec(cellBody);
        if (vMatch) {
          const idx = parseInt(vMatch[1]!, 10);
          val = sharedStrings[idx] ?? "";
        }
      } else {
        const isMatch = /<is>.*?<t[^>]*>(.*?)<\/t>.*?<\/is>/s.exec(cellBody);
        if (isMatch) {
          val = decodeXmlEntities(isMatch[1]!);
        } else {
          const vMatch = /<v[^>]*>(.*?)<\/v>/s.exec(cellBody);
          if (vMatch) {
            val = decodeXmlEntities(vMatch[1]!);
          }
        }
      }
      cells[col] = val.trim();
    }
    rows.push({ rowNum, cells });
  }
  return rows;
}

function resolveSheetTargets(files: Record<string, string>): Record<string, string> {
  const wbXml = files["xl/workbook.xml"] || "";
  const relsXml = files["xl/_rels/workbook.xml.rels"] || "";

  const relMap: Record<string, string> = {};
  const relRegex = /<Relationship[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g;
  let rm: RegExpExecArray | null;
  while ((rm = relRegex.exec(relsXml)) !== null) {
    const target = rm[2]!.replace(/^\//, "");
    relMap[rm[1]!] = target.startsWith("xl/") ? target : `xl/${target}`;
  }

  const sheetMap: Record<string, string> = {};
  const sheetRegex = /<sheet[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g;
  let sm: RegExpExecArray | null;
  while ((sm = sheetRegex.exec(wbXml)) !== null) {
    const target = relMap[sm[2]!];
    if (target) sheetMap[sm[1]!] = target;
  }
  return sheetMap;
}

/**
 * Parsing file PENORMAAN_DAN_LIBRARY_LAPORAN_KOMPETENSI.xlsx
 * untuk mengambil LIB_NARASI_KB (72), LIB_GAMBARAN (24), dan LIB_SARAN (27)
 */
export function parseNormLibraryExcel(filePath: string): ParsedNormLibraryResult {
  const buf = fs.readFileSync(filePath);
  const files = unzipXlsxSync(buf);
  const sharedStrings = parseSharedStrings(files["xl/sharedStrings.xml"]);
  const sheetTargets = resolveSheetTargets(files);

  // 1. LIB_NARASI_KB (mulai baris 5)
  const narasiTarget = sheetTargets["LIB_NARASI_KB"];
  if (!narasiTarget || !files[narasiTarget]) {
    throw new Error("Sheet LIB_NARASI_KB tidak ditemukan.");
  }
  const narasiRows = parseSheetRows(files[narasiTarget]!, sharedStrings).filter(
    (r) => r.rowNum >= 5 && r.cells["A"]
  );
  const narasiKbList: LibNarasiKbItem[] = narasiRows.map((r) => {
    const kunci = r.cells["A"] || "";
    const singkatan = kunci.split("|")[0] || "";
    const bits = kunci.split("|")[1] || "000";
    const ones = bits.split("").filter((b) => b === "1").length;
    return {
      kunci,
      singkatan,
      kompetensi: r.cells["B"] || "",
      kombinasi_kb: r.cells["C"] || "",
      narasi: r.cells["D"] || "",
      status_kompetensi: ones >= 2 ? "Memenuhi" : "Belum memenuhi",
    };
  });

  // 2. LIB_GAMBARAN (mulai baris 5)
  const gambaranTarget = sheetTargets["LIB_GAMBARAN"];
  if (!gambaranTarget || !files[gambaranTarget]) {
    throw new Error("Sheet LIB_GAMBARAN tidak ditemukan.");
  }
  const gambaranRows = parseSheetRows(files[gambaranTarget]!, sharedStrings).filter(
    (r) => r.rowNum >= 5 && r.cells["A"]
  );
  const gambaranList: LibGambaranItem[] = gambaranRows.map((r) => {
    const kunci = r.cells["A"] || "";
    return {
      kunci,
      klaster_kode: kunci.split("|")[0] || "",
      klaster_nama: r.cells["B"] || "",
      kombinasi: r.cells["C"] || "",
      narasi: r.cells["D"] || "",
    };
  });

  // 3. LIB_SARAN (mulai baris 5)
  const saranTarget = sheetTargets["LIB_SARAN"];
  if (!saranTarget || !files[saranTarget]) {
    throw new Error("Sheet LIB_SARAN tidak ditemukan.");
  }
  const saranRows = parseSheetRows(files[saranTarget]!, sharedStrings).filter(
    (r) => r.rowNum >= 5 && r.cells["A"]
  );
  const saranList: LibSaranItem[] = saranRows.map((r) => {
    const kodeKb = r.cells["A"] || "";
    const match = /^([A-Z]+)(\d+\.\d+)$/.exec(kodeKb);
    return {
      kode_kb: kodeKb,
      singkatan: match ? match[1]! : "",
      nomor_indikator: match ? match[2]! : "",
      kompetensi: r.cells["B"] || "",
      deskripsi_kb: r.cells["C"] || "",
      saran_organisasi: r.cells["D"] || "",
      saran_atasan: r.cells["E"] || "",
      saran_ybs: r.cells["F"] || "",
      tantangan_organisasi: r.cells["G"] || null,
      tantangan_atasan: r.cells["H"] || null,
      tantangan_ybs: r.cells["I"] || null,
    };
  });

  return { narasiKbList, gambaranList, saranList };
}
