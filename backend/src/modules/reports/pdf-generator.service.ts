import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

function resolveBrowserExecutable(): string {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter((p): p is string => Boolean(p));

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(
    "Browser Chrome/Edge untuk generate PDF tidak ditemukan. Set environment variable CHROME_PATH."
  );
}

function escapeHtml(str: unknown): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function loadLogoDataUri(): string | null {
  const staticDir = path.resolve(import.meta.dir, "../../../../frontend/static");
  const candidates = [
    { file: "kop-logo.png", mime: "image/png" },
    { file: "logo-trenggalek.png", mime: "image/png" },
    { file: "logo-trenggalek.svg", mime: "image/svg+xml" },
  ];

  for (const c of candidates) {
    try {
      const fullPath = path.join(staticDir, c.file);
      if (fs.existsSync(fullPath)) {
        const buf = fs.readFileSync(fullPath);
        return `data:${c.mime};base64,${buf.toString("base64")}`;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

function formatTanggalIndonesia(dateInput?: string | Date | null): string {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function buildRadarSvg(radar: any[]): string {
  const size = 380;
  const center = size / 2;
  const radius = size * 0.34;
  const items = radar.length > 0 ? radar : [];
  const numAxes = items.length || 9;
  const angleStep = (Math.PI * 2) / numAxes;

  const effectiveMax = Math.max(
    1,
    Math.ceil(
      Math.max(
        ...items.map((d) => Math.max(Number(d.skor || 0), Number(d.standar || 0))),
        1
      )
    )
  );

  const gridLevels =
    effectiveMax === 1
      ? [0.2, 0.4, 0.6, 0.8, 1]
      : effectiveMax === 2
        ? [0.5, 1, 1.5, 2]
        : Array.from({ length: effectiveMax }, (_, i) => i + 1);

  const coords = (idx: number, val: number) => {
    const angle = idx * angleStep - Math.PI / 2;
    const dist = (Math.min(val, effectiveMax) / effectiveMax) * radius;
    return {
      x: Number((center + dist * Math.cos(angle)).toFixed(2)),
      y: Number((center + dist * Math.sin(angle)).toFixed(2)),
    };
  };

  const gridPolygons = gridLevels
    .map((lvl) => {
      const pts = Array.from({ length: numAxes }, (_, i) => {
        const c = coords(i, lvl);
        return `${c.x},${c.y}`;
      }).join(" ");
      const labelY = Number((center - (lvl / effectiveMax) * radius + 3).toFixed(2));
      return `<polygon points="${pts}" fill="none" stroke="#cbd5e1" stroke-width="1"/>
        <text x="${center + 4}" y="${labelY}" font-size="9" fill="#64748b">${lvl}</text>`;
    })
    .join("");

  const spokesAndLabels = items
    .map((item, i) => {
      const outer = coords(i, effectiveMax);
      const angle = i * angleStep - Math.PI / 2;
      const lblDist = radius * 1.18;
      const lx = Number((center + lblDist * Math.cos(angle)).toFixed(2));
      const ly = Number((center + lblDist * Math.sin(angle)).toFixed(2));
      const anchor =
        Math.abs(Math.cos(angle)) < 0.2
          ? "middle"
          : Math.cos(angle) > 0
            ? "start"
            : "end";
      const label = escapeHtml(item.singkatan || item.kode || item.nama);
      return `<line x1="${center}" y1="${center}" x2="${outer.x}" y2="${outer.y}" stroke="#cbd5e1" stroke-width="1"/>
        <text x="${lx}" y="${ly + 3}" text-anchor="${anchor}" font-size="10" font-weight="700" fill="#0f172a">${label}</text>`;
    })
    .join("");

  const standarPts = items
    .map((item, i) => {
      const c = coords(i, Number(item.standar || 0));
      return `${c.x},${c.y}`;
    })
    .join(" ");

  const skorPts = items
    .map((item, i) => {
      const c = coords(i, Number(item.skor || 0));
      return `${c.x},${c.y}`;
    })
    .join(" ");

  const dots = items
    .map((item, i) => {
      const c = coords(i, Number(item.skor || 0));
      return `<circle cx="${c.x}" cy="${c.y}" r="3.5" fill="#0a2540" stroke="#ffffff" stroke-width="1.2"/>`;
    })
    .join("");

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="380" height="380" viewBox="0 0 ${size} ${size}">
      ${gridPolygons}
      ${spokesAndLabels}
      <polygon points="${standarPts}" fill="rgba(212, 175, 55, 0.14)" stroke="#b45309" stroke-width="2" stroke-dasharray="4,3"/>
      <polygon points="${skorPts}" fill="rgba(10, 37, 64, 0.22)" stroke="#0a2540" stroke-width="2.2"/>
      ${dots}
    </svg>
  `;
}

export class PdfGeneratorService {
  static buildReportHtml(report: any): string {
    const logoUri = loadLogoDataUri();
    const p = report.participant || {};
    const s = report.session || {};
    const sum = report.summary || {};
    const radar: any[] = report.radar_chart || report.radar || [];
    const gambaran: any[] = report.gambaran_umum || [];
    const saranList: any[] = report.saran_pengembangan || [];
    const modeJpm = report.mode_jpm || sum.mode_jpm || "PROYEKSI";

    const signerTitle =
      process.env.TTE_SIGNER_TITLE ||
      "Kepala Badan Kepegawaian dan Pengembangan Sumber Daya Manusia Kabupaten Trenggalek";
    const signerName =
      process.env.TTE_SIGNER_NAME || "Pejabat Penandatangan Elektronik";
    const signerNip = process.env.TTE_SIGNER_NIP || "NIP. -";

    const radarSvg = buildRadarSvg(radar);

    const jpmCategories =
      modeJpm === "PENGISIAN_JABATAN"
        ? [
          { kode: "MS", label: "Memenuhi Syarat (MS)", range: "≥ 80%" },
          { kode: "MMS", label: "Masih Memenuhi Syarat (MMS)", range: "≥ 68% – < 80%" },
          { kode: "KMS", label: "Kurang Memenuhi Syarat (KMS)", range: "< 68%" },
        ]
        : [
          { kode: "OPTIMAL", label: "Optimal", range: "≥ 90%" },
          { kode: "CUKUP_OPTIMAL", label: "Cukup Optimal", range: "≥ 78% – < 90%" },
          { kode: "KURANG_OPTIMAL", label: "Kurang Optimal", range: "< 78%" },
        ];

    return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Laporan Kompetensi — ${escapeHtml(p.nama)}</title>
  <style>
    @page {
      size: A4;
      margin: 14mm 14mm 16mm 14mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: "Segoe UI", Arial, Helvetica, sans-serif;
      color: #0f172a;
      font-size: 10pt;
      line-height: 1.45;
      margin: 0;
      padding: 0;
    }
    .confidential {
      text-align: right;
      font-size: 8.5pt;
      font-weight: 700;
      color: #991b1b;
      letter-spacing: 0.08em;
      margin-bottom: 12px;
      border-style: solid;
      padding: 4px;
      width: fit-content;
      margin-left: auto;
    }
    .kop-surat {
      display: flex;
      align-items: center;
      gap: 16px;
      border-bottom: 4px double #0f172a;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .kop-logo {
      width: 90px;
      height: 90px;
      object-fit: contain;
      flex-shrink: 0;
    }
    .kop-text {
      flex: 1;
      text-align: center;
    }
    .kop-gov {
      font-size: 13pt;
      font-weight: 700;
      letter-spacing: 0.05em;
      color: #0f172a;
    }
    .kop-agency {
      font-size: 16pt;
      font-weight: 800;
      line-height: 1.2;
      color: #0a2540;
      margin: 3px 0 4px;
    }
    .kop-addr {
      font-size: 9pt;
      color: #334155;
      line-height: 1.35;
    }
    .doc-title {
      text-align: center;
      font-size: 11pt;
      font-weight: 800;
      color: #0a2540;
      margin: 10px 0 12px;
      text-transform: uppercase;
    }
    h3.bab {
      font-size: 10pt;
      font-weight: 800;
      color: #0a2540;
      background: #f1f5f9;
      border-left: 4px solid #0a2540;
      padding: 5px 8px;
      margin: 14px 0 8px;
      page-break-after: avoid;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    .identitas-table td {
      padding: 3px 4px;
      font-size: 9.5pt;
      vertical-align: top;
    }
    .identitas-table td.lbl { width: 155px; color: #334155; font-weight: 600; }
    .identitas-table td.sep { width: 14px; text-align: center; }
    .chart-box {
      display: flex;
      flex-direction: column;
      align-items: center;
      margin: 6px 0 10px;
      page-break-inside: avoid;
    }
    .chart-legend {
      display: flex;
      gap: 18px;
      font-size: 8.5pt;
      color: #334155;
      margin-top: 4px;
    }
    .legend-dot {
      display: inline-block;
      width: 10px;
      height: 10px;
      margin-right: 4px;
      vertical-align: middle;
    }
    .gambaran-table th, .gambaran-table td,
    .comp-table th, .comp-table td,
    .jpm-table th, .jpm-table td,
    .saran-table th, .saran-table td {
      border: 1px solid #cbd5e1;
      padding: 5px 7px;
      font-size: 8.8pt;
      vertical-align: top;
    }
    .gambaran-table th, .comp-table th, .jpm-table th, .saran-table th {
      background: #0a2540;
      color: #ffffff;
      font-weight: 700;
      text-align: left;
    }
    .comp-table tr, .saran-table tr { page-break-inside: avoid; }
    .text-center { text-align: center !important; }
    .font-bold { font-weight: 700; }
    .jpm-selected {
      background: #dcfce7;
      font-weight: 700;
    }
    .saran-block { margin-bottom: 5px; }
    .saran-block strong { color: #0a2540; }
    .saran-block ul { margin: 2px 0 4px 16px; padding: 0; }
    .saran-block li { margin-bottom: 2px; }
    .tte-section {
      margin-top: 22px;
      display: flex;
      justify-content: flex-end;
      page-break-inside: avoid;
    }
    .tte-box {
      width: 280px;
      font-size: 9pt;
      text-align: left;
    }
    .tte-qr-placeholder {
      margin: 8px 0;
      padding: 10px;
      border: 1px dashed #64748b;
      border-radius: 4px;
      background: #f8fafc;
      font-size: 7.8pt;
      color: #475569;
      text-align: center;
    }
    .doc-footnote {
      margin-top: 14px;
      font-size: 7.5pt;
      color: #64748b;
      border-top: 1px solid #e2e8f0;
      padding-top: 6px;
    }
  </style>
</head>
<body>
  <div class="confidential">DOKUMEN RAHASIA</div>

  <header class="kop-surat">
    ${logoUri ? `<img class="kop-logo" src="${logoUri}" alt="Logo Pemkab Trenggalek" />` : ""}
    <div class="kop-text">
      <div class="kop-gov">PEMERINTAH KABUPATEN TRENGGALEK</div>
      <div class="kop-agency">BADAN KEPEGAWAIAN DAN PENGEMBANGAN SUMBER DAYA MANUSIA</div>
      <div class="kop-addr">
        Jl. Brigjend Soetran No. 1, Trenggalek, Telp: (0355) 797184<br/>
        Email: bkdtrenggalek@gmail.com &nbsp;|&nbsp; Website: https://bkpsdm.trenggalekkab.go.id
      </div>
    </div>
  </header>

  <div class="doc-title">
    LAPORAN INDIVIDU PENILAIAN KOMPETENSI PEGAWAI<br/>
    METODE SITUATIONAL JUDGEMENT TEST (SJT)
  </div>

  <h3 class="bab">A. IDENTITAS</h3>
  <table class="identitas-table">
    <tr><td class="lbl">No. Peserta</td><td class="sep">:</td><td>${escapeHtml(p.id)}</td></tr>
    <tr><td class="lbl">NIP</td><td class="sep">:</td><td>${escapeHtml(p.nip || "-")}</td></tr>
    <tr><td class="lbl">Nama Lengkap</td><td class="sep">:</td><td><strong>${escapeHtml(p.nama || "-")}</strong></td></tr>
    <tr><td class="lbl">Jabatan</td><td class="sep">:</td><td>${escapeHtml(p.jabatan || "-")}</td></tr>
    <tr><td class="lbl">OPD / Unit Kerja</td><td class="sep">:</td><td>${escapeHtml(p.unit_kerja || p.instansi || "-")}</td></tr>
    <tr><td class="lbl">Tanggal Pelaksanaan</td><td class="sep">:</td><td>${escapeHtml(formatTanggalIndonesia(p.waktu_submit || p.waktu_login))}</td></tr>
    <tr><td class="lbl">Tujuan Penilaian</td><td class="sep">:</td><td>${escapeHtml(s.tujuan_asesmen || "-")} (${modeJpm === "PENGISIAN_JABATAN" ? "Pengisian Jabatan" : "Proyeksi Kompetensi"})</td></tr>
  </table>

  <h3 class="bab">B. GRAFIK CAPAIAN</h3>
  <div class="chart-box">
    ${radarSvg}
    <div class="chart-legend">
      <span><span class="legend-dot" style="background:#0a2540;"></span>Capaian Peserta</span>
      <span><span class="legend-dot" style="background:#b45309;"></span>Standar Jabatan (SKJ)</span>
    </div>
  </div>

  ${gambaran.length > 0
        ? `
  <h3 class="bab">C. GAMBARAN UMUM</h3>
  <table class="gambaran-table">
    <thead>
      <tr>
        <th style="width:28px;" class="text-center">No</th>
        <th style="width:150px;">Klaster Kompetensi</th>
        <th>Uraian Gambaran Umum</th>
      </tr>
    </thead>
    <tbody>
      ${gambaran
          .map(
            (g, idx) => `
      <tr>
        <td class="text-center">${idx + 1}</td>
        <td class="font-bold">${escapeHtml(g.klaster_nama)}</td>
        <td>${escapeHtml(g.narasi || "-")}</td>
      </tr>`
          )
          .join("")}
    </tbody>
  </table>`
        : ""
      }

  <h3 class="bab">D. DESKRIPSI KOMPETENSI</h3>
  <table class="comp-table">
    <thead>
      <tr>
        <th style="width:28px;" class="text-center">No</th>
        <th style="width:185px;">Aspek dan Definisi</th>
        <th style="width:55px;" class="text-center">Capaian</th>
        <th style="width:55px;" class="text-center">Standar</th>
        <th>Deskripsi Capaian</th>
      </tr>
    </thead>
    <tbody>
      ${radar
        .map(
          (d, idx) => `
      <tr>
        <td class="text-center">${idx + 1}</td>
        <td>
          <strong>${escapeHtml(String(d.nama || "").toUpperCase())}</strong>
          ${d.deskripsi ? `<div style="font-size:7.8pt;color:#475569;margin-top:2px;">${escapeHtml(d.deskripsi)}</div>` : ""}
        </td>
        <td class="text-center font-bold">${escapeHtml(d.skor)}</td>
        <td class="text-center">${escapeHtml(d.standar)}</td>
        <td>${escapeHtml(d.narasi || "-")}</td>
      </tr>`
        )
        .join("")}
      <tr style="background:#f8fafc;">
        <td colspan="2" class="font-bold">TOTAL</td>
        <td class="text-center font-bold">${escapeHtml(sum.total_capaian ?? sum.total_score ?? 0)}</td>
        <td class="text-center font-bold">${escapeHtml(sum.total_standar ?? sum.max_possible_score ?? 0)}</td>
        <td></td>
      </tr>
    </tbody>
  </table>

  <h3 class="bab">E. JOB PERSON MATCH (JPM)</h3>
  <p style="margin: 0 0 8px; font-size: 9.2pt;">
    Berdasarkan hasil penilaian, total nilai capaian adalah
    <strong>${escapeHtml(sum.total_capaian ?? sum.total_score ?? 0)}</strong>
    dari total nilai standar
    <strong>${escapeHtml(sum.total_standar ?? sum.max_possible_score ?? 0)}</strong>
    atau setara dengan <strong>${escapeHtml(sum.jpm_percentage ?? 0)}%</strong>
    dan masuk dalam kategori <strong>${escapeHtml(sum.kategori_label || sum.kategori_kelulusan || "-")}</strong>.
  </p>
  <table class="jpm-table">
    <thead>
      <tr>
        <th style="width:60px;" class="text-center">Pilihan</th>
        <th>Kategori (${modeJpm === "PENGISIAN_JABATAN" ? "Pengisian Jabatan" : "Proyeksi Kompetensi"})</th>
        <th style="width:140px;" class="text-center">Rentang JPM</th>
      </tr>
    </thead>
    <tbody>
      ${jpmCategories
        .map((c) => {
          const selected = sum.kategori_kelulusan === c.kode;
          return `
      <tr class="${selected ? "jpm-selected" : ""}">
        <td class="text-center">${selected ? "X" : ""}</td>
        <td>${escapeHtml(c.label)}</td>
        <td class="text-center">${escapeHtml(c.range)}</td>
      </tr>`;
        })
        .join("")}
    </tbody>
  </table>

  ${saranList.length > 0
        ? `
  <h3 class="bab">F. SARAN PENGEMBANGAN</h3>
  <table class="saran-table">
    <thead>
      <tr>
        <th style="width:28px;" class="text-center">No</th>
        <th style="width:130px;">Aspek</th>
        <th style="width:55px;" class="text-center">Capaian</th>
        <th>Saran Pengembangan (10% Formal · 20% Social · 70% Experiential)</th>
      </tr>
    </thead>
    <tbody>
      ${saranList
          .map((item, idx) => {
            const renderItems = (title: string, saranArr: string[], tantArr: string[]) => {
              if ((!saranArr || saranArr.length === 0) && (!item.memenuhi || !tantArr || tantArr.length === 0)) {
                return "";
              }
              return `
              <div class="saran-block">
                <strong>${title}:</strong>
                ${saranArr && saranArr.length > 0
                  ? `<ul>${saranArr.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>`
                  : ""
                }
                ${item.memenuhi && tantArr && tantArr.length > 0
                  ? `<div style="font-size:8pt;font-weight:700;color:#166534;margin-top:2px;">Tantangan baru (menuju level berikutnya):</div>
                       <ul>${tantArr.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul>`
                  : ""
                }
              </div>`;
            };
            return `
      <tr>
        <td class="text-center">${idx + 1}</td>
        <td class="font-bold">${escapeHtml(item.nama)}</td>
        <td class="text-center font-bold">${escapeHtml(item.capaian)}</td>
        <td>
          ${renderItems("A. Saran untuk Organisasi (Pelatihan Formal 10%)", item.saran_organisasi, item.tantangan_organisasi)}
          ${renderItems("B. Saran untuk Atasan Langsung (Social Learning 20%)", item.saran_atasan, item.tantangan_atasan)}
          ${renderItems("C. Saran untuk Pegawai Ybs. (Experiential Learning 70%)", item.saran_ybs, item.tantangan_ybs)}
        </td>
      </tr>`;
          })
          .join("")}
    </tbody>
  </table>`
        : ""
      }

  <div class="tte-section">
    <div class="tte-box">
      <div>Trenggalek, ${escapeHtml(formatTanggalIndonesia(new Date()))}</div>
      <div style="font-weight:700; margin-top:2px;">${escapeHtml(signerTitle)}</div>
      <div class="tte-qr-placeholder">
        #<br/>
        Area Spesimen / QR Code<br/>
        Tanda Tangan Elektronik (BSrE)
      </div>
      <div style="font-weight:700; text-decoration:underline;">${escapeHtml(signerName)}</div>
      <div>${escapeHtml(signerNip)}</div>
    </div>
  </div>

  <div class="doc-footnote">
    Dokumen ini digenerate otomatis oleh Sistem Asesmen ASN (PENTA+) BKPSDM Kabupaten Trenggalek · Sesi: ${escapeHtml(s.kode_sesi || "-")} · ID Peserta: ${escapeHtml(p.id || "-")}
  </div>
</body>
</html>`;
  }

  static async generateParticipantReportPdf(report: any): Promise<Buffer> {
    const html = this.buildReportHtml(report);
    const executablePath = resolveBrowserExecutable();

    const browser = await puppeteer.launch({
      executablePath,
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    });

    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: "load" });
      const pdfBytes = await page.pdf({
        format: "A4",
        printBackground: true,
        margin: {
          top: "14mm",
          right: "14mm",
          bottom: "16mm",
          left: "14mm",
        },
      });
      return Buffer.from(pdfBytes);
    } finally {
      await browser.close();
    }
  }
}
