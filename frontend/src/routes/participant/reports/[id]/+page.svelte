<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { ApiClient } from "../../../../lib/api/client";
  import {
    Button,
    Card,
    Badge,
    Alert,
    Modal,
    RadarChart,
  } from "../../../../lib/components/ui";
  import type { ParticipantReport, RadarDimensionItem, Competency } from "../../../../lib/types";
  import { TUJUAN_ASESMEN_LABELS } from "../../../../lib/types";

  const participantId = $derived(Number(page.params.id));

  let report = $state<ParticipantReport | null>(null);
  let isLoading = $state(true);
  let errorMessage = $state<string | null>(null);

  // Kamus Indikator Modal State
  let isIndicatorModalOpen = $state(false);
  let selectedDimension = $state<RadarDimensionItem | null>(null);
  let indicatorLoading = $state(false);
  let indicatorData = $state<{
    competency: any;
    indicators: Array<{
      id: number;
      level: number;
      nama_level?: string;
      deskripsi_level?: string;
      nomor_indikator: number;
      deskripsi_indikator: string;
      nomor_urut?: number;
      indikator?: string;
    }>;
  } | null>(null);

  let indicatorsMap = $state<Record<number, any>>({});
  let allCompetencies = $state<Competency[]>([]);

  async function loadCompetenciesList() {
    try {
      const res = await ApiClient.get<Competency[]>("/competencies");
      if (res.success && res.data) {
        allCompetencies = res.data;
      }
    } catch {
      // ignore
    }
  }

  async function openIndicatorModal(dim: RadarDimensionItem) {
    selectedDimension = dim;
    isIndicatorModalOpen = true;
    indicatorLoading = true;
    indicatorData = null;

    let compId = dim.competency_id || dim.id;
    if (!compId) {
      const match = allCompetencies.find(c => c.kode === dim.kode);
      if (match) compId = match.id;
    }

    if (!compId) {
      indicatorLoading = false;
      return;
    }

    if (indicatorsMap[compId]) {
      indicatorData = indicatorsMap[compId];
      indicatorLoading = false;
      return;
    }

    try {
      const res = await ApiClient.get<any>(`/competencies/${compId}/indicators`);
      if (res.success && res.data) {
        indicatorData = res.data;
        indicatorsMap[compId] = res.data;
      }
    } catch {
      // ignore
    } finally {
      indicatorLoading = false;
    }
  }

  async function loadReport() {
    isLoading = true;
    errorMessage = null;

    try {
      const res = await ApiClient.get<ParticipantReport>(
        `/reports/participant/${participantId}`
      );
      if (res.success && res.data) {
        const raw = res.data as any;
        const radarItems = raw.radar_chart || raw.radar || [];
        report = {
          ...raw,
          summary: raw.summary || {
            total_score: raw.total_score || 0,
            max_possible_score: (radarItems.length || 9) * 4,
            jpm_percentage: raw.jpm_percentage || 0,
            kategori_kelulusan: raw.kategori_kelulusan || "KMS",
            kategori_label: raw.kategori_label || "Belum Dinilai",
            total_answered: 0,
          },
          radar_chart: radarItems,
        };
      } else {
        errorMessage = res.message || "Gagal memuat dokumen laporan hasil asesmen.";
      }
    } catch (err: any) {
      errorMessage = err.message || "Terjadi kesalahan saat memuat laporan.";
    } finally {
      isLoading = false;
    }
  }

  let isDownloadingPdf = $state(false);

  async function handleDownloadPdf() {
    isDownloadingPdf = true;
    errorMessage = null;
    try {
      const nip = report?.participant?.nip || participantId;
      await ApiClient.downloadBlob(
        `/reports/participant/${participantId}/pdf`,
        `Laporan_Kompetensi_${nip}.pdf`
      );
    } catch (err: any) {
      errorMessage = err.message || "Gagal mengunduh PDF laporan resmi.";
    } finally {
      isDownloadingPdf = false;
    }
  }

  function formatDateTime(iso: string | null) {
    if (!iso) return "-";
    const d = new Date(iso);
    return d.toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // Pengelompokan Dimensi Kekuatan vs Pengembangan
  const radarList = $derived(report?.radar_chart || (report as any)?.radar || []);
  const strengths = $derived(
    radarList.filter((item: RadarDimensionItem) => item.gap >= 0)
  );
  const improvements = $derived(
    radarList.filter((item: RadarDimensionItem) => item.gap < 0)
  );

  onMount(() => {
    loadReport();
    loadCompetenciesList();
  });
</script>

<svelte:head>
  <title>Laporan Hasil Asesmen ASN — PENTA+ Trenggalek</title>
</svelte:head>

<div class="report-page-container">
  <!-- Bar Aksi Atas (Hanya Tampil di Layar / Non-Print) -->
  <div class="report-actions-bar no-print">
    <Button
      variant="secondary"
      size="sm"
      onclick={() => (window.location.href = "/participant/dashboard")}
    >
      <svg
        viewBox="0 0 24 24"
        width="16"
        height="16"
        stroke="currentColor"
        stroke-width="2"
        fill="none"
      >
        <line x1="19" y1="12" x2="5" y2="12"></line>
        <polyline points="12 19 5 12 12 5"></polyline>
      </svg>
      Kembali ke Dashboard
    </Button>

    <div class="actions-right">
      <Button variant="primary" size="sm" onclick={handleDownloadPdf} disabled={isDownloadingPdf}>
        <svg
          viewBox="0 0 24 24"
          width="16"
          height="16"
          stroke="currentColor"
          stroke-width="2"
          fill="none"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="7 10 12 15 17 10"></polyline>
          <line x1="12" y1="15" x2="12" y2="3"></line>
        </svg>
        {isDownloadingPdf ? "Membuat PDF..." : "Download PDF Resmi"}
      </Button>
    </div>
  </div>

  {#if errorMessage}
    <Alert variant="error">
      {errorMessage}
    </Alert>
  {/if}

  {#if isLoading}
    <div class="loading-state card-modern">
      <span class="spinner-large" aria-hidden="true"></span>
      <p>Menyusun data kalkulasi JPM dan profil kompetensi 9 dimensi...</p>
    </div>
  {:else if report}
    <!-- Lembar Dokumen Resmi Laporan Asesmen -->
    <article class="report-document card-modern">
      <!-- Kop Surat Resmi Pemkab Trenggalek -->
      <header class="official-header">
        <div class="header-emblem">
          <img
            src="/logo-trenggalek.svg"
            alt="Lambang Kabupaten Trenggalek"
            class="header-logo-img"
          />
        </div>
        <div class="header-titles">
          <span class="gov-text">PEMERINTAH KABUPATEN TRENGGALEK</span>
          <h1 class="agency-text">
            BADAN KEPEGAWAIAN DAN PENGEMBANGAN SUMBER DAYA MANUSIA
          </h1>
          <h2 class="doc-title">
            LAPORAN INDIVIDUAL ASESMEN KOMPETENSI ASN (PENTA+)
          </h2>
          <span class="legal-basis">
            Berdasarkan Peraturan Menteri PANRB Nomor 38 Tahun 2017 tentang Standar Kompetensi Jabatan ASN
          </span>
        </div>
      </header>

      <div class="header-divider"></div>

      <!-- Identitas ASN & Sesi Asesmen -->
      <section class="meta-section">
        <div class="meta-table-card">
          <h3 class="section-title">Identitas Pegawai ASN</h3>
          <table class="meta-table">
            <tbody>
              <tr>
                <td class="col-label">Nama Lengkap</td>
                <td class="col-sep">:</td>
                <td class="col-val font-semibold">{report.participant.nama}</td>
              </tr>
              <tr>
                <td class="col-label">NIP</td>
                <td class="col-sep">:</td>
                <td class="col-val font-mono">{report.participant.nip}</td>
              </tr>
              <tr>
                <td class="col-label">Jabatan Saat Ini</td>
                <td class="col-sep">:</td>
                <td class="col-val">{report.participant.jabatan || "-"}</td>
              </tr>
              <tr>
                <td class="col-label">Unit Kerja</td>
                <td class="col-sep">:</td>
                <td class="col-val">{report.participant.unit_kerja || "-"}</td>
              </tr>
              <tr>
                <td class="col-label">Jenjang Jabatan</td>
                <td class="col-sep">:</td>
                <td class="col-val">
                  <Badge variant="gold" size="sm">
                    {report.participant.jenjang_jabatan}
                  </Badge>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="meta-table-card">
          <h3 class="section-title">Informasi Pelaksanaan Ujian</h3>
          <table class="meta-table">
            <tbody>
              <tr>
                <td class="col-label">Nama Sesi</td>
                <td class="col-sep">:</td>
                <td class="col-val font-semibold">{report.session.judul}</td>
              </tr>
              {#if (report.session as any).tujuan_asesmen}
                <tr>
                  <td class="col-label">Tujuan Asesmen</td>
                  <td class="col-sep">:</td>
                  <td class="col-val font-medium text-emerald-800">
                    🎯 {TUJUAN_ASESMEN_LABELS[(report.session as any).tujuan_asesmen as keyof typeof TUJUAN_ASESMEN_LABELS] || (report.session as any).tujuan_asesmen}
                  </td>
                </tr>
              {/if}
              <tr>
                <td class="col-label">Kode Sesi</td>
                <td class="col-sep">:</td>
                <td class="col-val font-mono">{report.session.kode_sesi}</td>
              </tr>
              <tr>
                <td class="col-label">Waktu Mulai</td>
                <td class="col-sep">:</td>
                <td class="col-val">{formatDateTime(report.participant.waktu_login)}</td>
              </tr>
              <tr>
                <td class="col-label">Waktu Selesai</td>
                <td class="col-sep">:</td>
                <td class="col-val">{formatDateTime(report.participant.waktu_submit)}</td>
              </tr>
              <tr>
                <td class="col-label">Catatan Proctoring</td>
                <td class="col-sep">:</td>
                <td class="col-val">
                  {#if report.participant.tab_switch_count === 0}
                    <Badge variant="success" size="sm">Tertib (0x Tab Switch)</Badge>
                  {:else}
                    <Badge variant="danger" size="sm">
                      {report.participant.tab_switch_count}x Tab Switch Terdeteksi
                    </Badge>
                  {/if}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Ringkasan Hasil Nilai JPM & Kategori Kelulusan -->
      <section class="score-summary-banner">
        <div class="jpm-main-display">
          <span class="jpm-label">INDEKS JOB PERSON MATCH (JPM)</span>
          <div class="jpm-number font-mono">
            {report.summary.jpm_percentage}%
          </div>
          <span class="jpm-desc">Tingkat Kesesuaian Standar Kompetensi</span>
        </div>

        <div class="category-display">
          <span class="cat-label">
            Kategori Rekomendasi ({report.mode_jpm === "PENGISIAN_JABATAN" ? "Pengisian Jabatan" : "Proyeksi"}):
          </span>
          {#if report.summary.kategori_kelulusan === "OPTIMAL" || report.summary.kategori_kelulusan === "MS"}
            <div class="cat-badge-large ms">
              <span class="cat-code">{report.summary.kategori_kelulusan}</span>
              <span class="cat-name">
                {report.summary.kategori_label} ({report.mode_jpm === "PENGISIAN_JABATAN" ? "JPM ≥ 80%" : "JPM ≥ 90%"})
              </span>
            </div>
          {:else if report.summary.kategori_kelulusan === "CUKUP_OPTIMAL" || report.summary.kategori_kelulusan === "MMS"}
            <div class="cat-badge-large mms">
              <span class="cat-code">{report.summary.kategori_kelulusan}</span>
              <span class="cat-name">
                {report.summary.kategori_label} ({report.mode_jpm === "PENGISIAN_JABATAN" ? "68% ≤ JPM < 80%" : "78% ≤ JPM < 90%"})
              </span>
            </div>
          {:else}
            <div class="cat-badge-large kms">
              <span class="cat-code">{report.summary.kategori_kelulusan}</span>
              <span class="cat-name">
                {report.summary.kategori_label} ({report.mode_jpm === "PENGISIAN_JABATAN" ? "JPM < 68%" : "JPM < 78%"})
              </span>
            </div>
          {/if}

          <div class="score-pills-row">
            <span class="pill-item">
              Total Capaian: <strong>{report.summary.total_capaian ?? report.summary.total_score}</strong>
              {#if report.summary.total_standar}
                / {report.summary.total_standar}
              {/if}
            </span>
            <span class="pill-item">
              Dimensi Dinilai: <strong>{report.radar_chart.length || 9} Dimensi</strong>
            </span>
          </div>
        </div>
      </section>

      <!-- C. Gambaran Umum (3 Klaster Kompetensi) -->
      {#if report.gambaran_umum && report.gambaran_umum.length > 0}
        <section class="gambaran-section">
          <h3 class="section-title">C. Gambaran Umum Kompetensi</h3>
          <div class="gambaran-grid">
            {#each report.gambaran_umum as klaster, idx}
              <div class="gambaran-card">
                <div class="gambaran-head">
                  <span class="klaster-num">{idx + 1}. {klaster.klaster_nama}</span>
                  <span class="klaster-key font-mono">{klaster.kunci}</span>
                </div>
                <p class="gambaran-text">
                  {klaster.narasi || "Belum ada narasi gambaran umum untuk kombinasi ini."}
                </p>
              </div>
            {/each}
          </div>
        </section>
      {/if}

      <!-- Visualisasi Radar Chart 9 Dimensi Kompetensi -->
      <section class="radar-section">
        <div class="radar-header">
          <h3 class="section-title">Visualisasi Spider Radar Chart 9 Dimensi</h3>
          <p class="section-desc">
            Perbandingan antara Standar Kompetensi Jabatan (SKJ PermenPANRB) dengan Capaian Skor Riil ASN.
          </p>
        </div>

        <div class="radar-wrapper">
          <RadarChart data={report.radar_chart} size={500} showLegend={true} />
        </div>
      </section>

      <!-- Tabel Rincian 9 Dimensi & Analisis Gap -->
      <section class="dimensions-table-section">
        <h3 class="section-title">Rincian Capaian 9 Dimensi Kompetensi</h3>
        <div class="table-responsive">
          <table class="dimensions-table">
            <thead>
              <tr>
                <th class="text-center">No</th>
                <th>Kode</th>
                <th>Dimensi Kompetensi PermenPANRB</th>
                <th>Kategori</th>
                <th class="text-center">Standar</th>
                <th class="text-center">Capaian</th>
                <th class="text-center">Gap</th>
                <th class="text-center">Pemenuhan</th>
                <th class="text-center no-print">Kamus</th>
              </tr>
            </thead>
            <tbody>
              {#each report.radar_chart as dim, idx (dim.kode)}
                <tr>
                  <td class="text-center">{idx + 1}</td>
                  <td class="font-mono font-semibold">{dim.kode}</td>
                  <td class="font-medium">
                    <div>{dim.nama}</div>
                    {#if dim.narasi}
                      <p class="dim-narasi-text">{dim.narasi}</p>
                    {/if}
                  </td>
                  <td>
                    <Badge
                      variant={dim.kategori === "MANAJERIAL" ? "default" : "gold"}
                      size="sm"
                    >
                      {dim.kategori === "MANAJERIAL" ? "Manajerial" : "Sosio Kultural"}
                    </Badge>
                  </td>
                  <td class="text-center font-mono font-semibold">Level {dim.standar}</td>
                  <td class="text-center font-mono font-bold text-navy">
                    {dim.skor}
                  </td>
                  <td class="text-center font-mono font-semibold">
                    {#if dim.gap >= 0}
                      <span class="gap-pos">+{dim.gap}</span>
                    {:else}
                      <span class="gap-neg">{dim.gap}</span>
                    {/if}
                  </td>
                  <td class="text-center font-mono">
                    <span
                      class="pemenuhan-tag"
                      class:tag-green={dim.persentase_pemenuhan >= 100}
                      class:tag-gold={dim.persentase_pemenuhan >= 80 && dim.persentase_pemenuhan < 100}
                      class:tag-red={dim.persentase_pemenuhan < 80}
                    >
                      {dim.persentase_pemenuhan}%
                    </span>
                  </td>
                  <td class="text-center no-print">
                    <button
                      type="button"
                      class="btn-kamus-link"
                      title="Lihat Indikator Perilaku PermenPANRB"
                      onclick={() => openIndicatorModal(dim)}
                    >
                      Lihat Indikator
                    </button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>

      <!-- E. Job Person Match (JPM) Checklist -->
      <section class="jpm-checklist-section">
        <h3 class="section-title">E. Job Person Match (JPM)</h3>
        <p class="jpm-sentence">
          Berdasarkan hasil penilaian, total nilai capaian adalah
          <strong>{report.summary.total_capaian ?? report.summary.total_score}</strong>
          dari total nilai standar
          <strong>{report.summary.total_standar ?? report.summary.max_possible_score}</strong>
          atau setara dengan <strong>{report.summary.jpm_percentage}%</strong>
          dan masuk dalam kategori <strong>{report.summary.kategori_label}</strong>.
        </p>

        <table class="jpm-matrix-table">
          <thead>
            <tr>
              <th class="text-center" style="width: 80px;">Pilihan</th>
              <th>Kategori ({report.mode_jpm === "PENGISIAN_JABATAN" ? "Pengisian Jabatan" : "Proyeksi Kompetensi"})</th>
              <th class="text-center">Rentang JPM</th>
            </tr>
          </thead>
          <tbody>
            {#if report.mode_jpm === "PENGISIAN_JABATAN"}
              <tr class:is-selected={report.summary.kategori_kelulusan === "MS"}>
                <td class="text-center font-bold">{report.summary.kategori_kelulusan === "MS" ? "✓" : ""}</td>
                <td>Memenuhi Syarat (MS)</td>
                <td class="text-center font-mono">≥ 80%</td>
              </tr>
              <tr class:is-selected={report.summary.kategori_kelulusan === "MMS"}>
                <td class="text-center font-bold">{report.summary.kategori_kelulusan === "MMS" ? "✓" : ""}</td>
                <td>Masih Memenuhi Syarat (MMS)</td>
                <td class="text-center font-mono">≥ 68% – &lt; 80%</td>
              </tr>
              <tr class:is-selected={report.summary.kategori_kelulusan === "KMS"}>
                <td class="text-center font-bold">{report.summary.kategori_kelulusan === "KMS" ? "✓" : ""}</td>
                <td>Kurang Memenuhi Syarat (KMS)</td>
                <td class="text-center font-mono">&lt; 68%</td>
              </tr>
            {:else}
              <tr class:is-selected={report.summary.kategori_kelulusan === "OPTIMAL"}>
                <td class="text-center font-bold">{report.summary.kategori_kelulusan === "OPTIMAL" ? "✓" : ""}</td>
                <td>Optimal</td>
                <td class="text-center font-mono">≥ 90%</td>
              </tr>
              <tr class:is-selected={report.summary.kategori_kelulusan === "CUKUP_OPTIMAL"}>
                <td class="text-center font-bold">{report.summary.kategori_kelulusan === "CUKUP_OPTIMAL" ? "✓" : ""}</td>
                <td>Cukup Optimal</td>
                <td class="text-center font-mono">≥ 78% – &lt; 90%</td>
              </tr>
              <tr class:is-selected={report.summary.kategori_kelulusan === "KURANG_OPTIMAL"}>
                <td class="text-center font-bold">{report.summary.kategori_kelulusan === "KURANG_OPTIMAL" ? "✓" : ""}</td>
                <td>Kurang Optimal</td>
                <td class="text-center font-mono">&lt; 78%</td>
              </tr>
            {/if}
          </tbody>
        </table>
      </section>

      <!-- F. Saran Pengembangan (10% Organisasi, 20% Atasan Langsung, 70% Ybs. + Tantangan) -->
      {#if report.saran_pengembangan && report.saran_pengembangan.length > 0}
        <section class="saran-section">
          <h3 class="section-title">F. Saran Pengembangan Kompetensi</h3>
          <p class="section-desc">
            Saran disusun dari Key Behavior di bawah ambang batas (10% Pelatihan Formal, 20% Social Learning, 70% Experiential Learning). Kompetensi yang sudah memenuhi mendapatkan tantangan pengembangan menuju level berikutnya.
          </p>

          <div class="saran-list">
            {#each report.saran_pengembangan as item, idx}
              <div class="saran-card">
                <div class="saran-card-head">
                  <strong>{idx + 1}. {item.nama}</strong>
                  <div class="saran-badges">
                    <span class="font-mono text-xs">Capaian: {item.capaian}</span>
                    <Badge variant={item.memenuhi ? "success" : "warning"} size="sm">
                      {item.memenuhi ? "Memenuhi (Tantangan Level Berikutnya)" : "Perlu Pengembangan"}
                    </Badge>
                  </div>
                </div>

                <div class="saran-three-cols">
                  <div class="saran-col">
                    <h5>A. Organisasi (Pelatihan Formal 10%)</h5>
                    {#if item.saran_organisasi.length > 0}
                      <ul>{#each item.saran_organisasi as s}<li>{s}</li>{/each}</ul>
                    {/if}
                    {#if item.memenuhi && item.tantangan_organisasi.length > 0}
                      <p class="tantangan-label">Tantangan Baru:</p>
                      <ul>{#each item.tantangan_organisasi as t}<li>{t}</li>{/each}</ul>
                    {/if}
                  </div>

                  <div class="saran-col">
                    <h5>B. Atasan Langsung (Social Learning 20%)</h5>
                    {#if item.saran_atasan.length > 0}
                      <ul>{#each item.saran_atasan as s}<li>{s}</li>{/each}</ul>
                    {/if}
                    {#if item.memenuhi && item.tantangan_atasan.length > 0}
                      <p class="tantangan-label">Tantangan Baru:</p>
                      <ul>{#each item.tantangan_atasan as t}<li>{t}</li>{/each}</ul>
                    {/if}
                  </div>

                  <div class="saran-col">
                    <h5>C. Pegawai Ybs. (Experiential Learning 70%)</h5>
                    {#if item.saran_ybs.length > 0}
                      <ul>{#each item.saran_ybs as s}<li>{s}</li>{/each}</ul>
                    {/if}
                    {#if item.memenuhi && item.tantangan_ybs.length > 0}
                      <p class="tantangan-label">Tantangan Baru:</p>
                      <ul>{#each item.tantangan_ybs as t}<li>{t}</li>{/each}</ul>
                    {/if}
                  </div>
                </div>
              </div>
            {/each}
          </div>
        </section>
      {:else}
        <!-- Fallback Analisis Kekuatan vs Area Pengembangan (untuk data lama tanpa indicator_id) -->
        <section class="recommendations-section">
          <h3 class="section-title">Analisis Kompetensi & Rekomendasi Pengembangan</h3>
          <div class="recom-grid">
            <div class="recom-box strengths">
              <h4 class="recom-heading text-success">Dimensi Kekuatan Utama (Strength)</h4>
              <p class="recom-desc">Kompetensi berikut telah memenuhi atau melampaui Standar Kompetensi Jabatan:</p>
              {#if strengths.length > 0}
                <ul class="dim-list">
                  {#each strengths as s}
                    <li><strong>{s.nama}</strong>: Capaian {s.skor} (Standar: {s.standar}, Surplus: +{s.gap})</li>
                  {/each}
                </ul>
              {:else}
                <p class="empty-dim-text">Seluruh dimensi berada di bawah batas standar.</p>
              {/if}
            </div>
            <div class="recom-box improvements">
              <h4 class="recom-heading text-danger">Area Prioritas Pengembangan (Need Improvement)</h4>
              <p class="recom-desc">Kompetensi berikut disarankan untuk mendapatkan intervensi pelatihan teknis / coaching:</p>
              {#if improvements.length > 0}
                <ul class="dim-list">
                  {#each improvements as im}
                    <li class="improvement-row">
                      <div class="im-desc"><strong>{im.nama}</strong>: Capaian {im.skor} (Standar: Level {im.standar}, Defisit: {im.gap})</div>
                    </li>
                  {/each}
                </ul>
              {:else}
                <p class="empty-dim-text">Tidak ada dimensi yang memerlukan intervensi khusus.</p>
              {/if}
            </div>
          </div>
        </section>
      {/if}

      <!-- Tanda Tangan Pengesahan (Khusus Cetak / Dokumen Resmi) -->
      <footer class="signatures-section">
        <div class="sig-space">
          <p class="sig-city">Trenggalek, {new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}</p>
          <p class="sig-role">Peserta Asesmen ASN,</p>
          <div class="sig-line"></div>
          <p class="sig-name font-semibold">{report.participant.nama}</p>
          <p class="sig-nip font-mono">NIP. {report.participant.nip}</p>
        </div>

        <div class="sig-space">
          <p class="sig-city">Mengetahui,</p>
          <p class="sig-role">Asesor / Kepala BKPSDM Kab. Trenggalek</p>
          <div class="sig-line"></div>
          <p class="sig-name font-semibold">Administrator Asesmen PENTA+</p>
          <p class="sig-nip font-mono">NIP. 198501012010011001</p>
        </div>
      </footer>
    </article>
  {/if}
</div>

<!-- Modal Kamus Indikator Perilaku PermenPANRB No. 38 Tahun 2017 -->
<Modal
  bind:isOpen={isIndicatorModalOpen}
  title={`Kamus Indikator Perilaku: ${selectedDimension?.nama || ""}`}
  size="lg"
>
  {#if indicatorLoading}
    <div class="modal-loading-box">
      <span class="spinner-large" aria-hidden="true"></span>
      <p>Memuat standar indikator perilaku PermenPANRB...</p>
    </div>
  {:else if selectedDimension}
    <div class="indicator-modal-content">
      <div class="indicator-summary-card">
        <div class="ind-meta-row">
          <Badge variant={selectedDimension.kategori === "MANAJERIAL" ? "default" : "gold"}>
            {selectedDimension.kategori === "MANAJERIAL" ? "Kompetensi Manajerial" : "Kompetensi Sosial Kultural"}
          </Badge>
          <span class="ind-code-tag font-mono">{selectedDimension.kode}</span>
        </div>
        {#if indicatorData?.competency?.deskripsi}
          <p class="ind-comp-desc">{indicatorData.competency.deskripsi}</p>
        {/if}
        <div class="ind-score-badge-row">
          <span class="ind-score-tag">
            Standar Jabatan: <strong>Level {selectedDimension.standar}</strong>
          </span>
          <span class="ind-score-tag">
            Capaian Riil: <strong>{selectedDimension.skor}</strong>
          </span>
          <span
            class="ind-score-tag"
            class:ind-tag-green={selectedDimension.gap >= 0}
            class:ind-tag-red={selectedDimension.gap < 0}
          >
            Gap: <strong>{selectedDimension.gap >= 0 ? `+${selectedDimension.gap}` : selectedDimension.gap}</strong>
          </span>
        </div>
      </div>

      <div class="indicators-by-level-stack">
        <h4 class="levels-heading">Daftar Indikator Perilaku Berdasarkan Level:</h4>
        {#if indicatorData?.indicators && indicatorData.indicators.length > 0}
          {#each [1, 2, 3, 4, 5] as lvl}
            {@const lvlIndicators = indicatorData.indicators.filter((ind: any) => ind.level === lvl)}
            {#if lvlIndicators.length > 0}
              <div class="level-indicator-card" class:is-target-level={lvl === selectedDimension.standar}>
                <div class="level-card-header">
                  <div class="level-badge-wrap">
                    <span class="lvl-badge">Level {lvl}</span>
                    {#if lvl === selectedDimension.standar}
                      <span class="target-flag-badge">★ Target Standar Jabatan</span>
                    {/if}
                  </div>
                  {#if lvlIndicators[0]?.deskripsi_level}
                    <p class="lvl-desc-text">{lvlIndicators[0].deskripsi_level}</p>
                  {/if}
                </div>
                <ul class="indicators-list">
                  {#each lvlIndicators as item}
                    <li class="ind-item-row">
                      <span class="ind-num">{lvl}.{item.nomor_indikator || item.nomor_urut}</span>
                      <span class="ind-text">{item.deskripsi_indikator || item.indikator}</span>
                    </li>
                  {/each}
                </ul>
              </div>
            {/if}
          {/each}
        {:else}
          <p class="empty-dim-text">Belum ada data indikator perilaku untuk kompetensi ini.</p>
        {/if}
      </div>
    </div>
  {/if}

  {#snippet footer()}
    <Button variant="secondary" onclick={() => (isIndicatorModalOpen = false)}>
      Tutup
    </Button>
  {/snippet}
</Modal>

<style>
  .report-page-container {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .report-actions-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-4);
  }

  .actions-right {
    display: flex;
    gap: var(--space-2);
  }

  /* Lembar Dokumen Resmi */
  .report-document {
    padding: var(--space-10);
    background-color: #ffffff;
    border: 1px solid var(--color-border);
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
  }

  /* Kop Surat Resmi */
  .official-header {
    display: flex;
    align-items: center;
    gap: var(--space-6);
  }

  .header-emblem {
    flex-shrink: 0;
  }

  .header-logo-img {
    width: 72px;
    height: auto;
  }

  .header-titles {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .gov-text {
    font-size: var(--font-size-xs);
    font-weight: 700;
    letter-spacing: 0.1em;
    color: var(--color-gold-dark);
  }

  .agency-text {
    font-size: var(--font-size-sm);
    font-weight: 800;
    color: var(--color-brand-navy);
    margin: 0;
    line-height: 1.3;
  }

  .doc-title {
    font-size: var(--font-size-lg);
    font-weight: 800;
    color: var(--color-text-main);
    margin: var(--space-1) 0 0 0;
  }

  .legal-basis {
    font-size: 11px;
    color: var(--color-text-muted);
  }

  .header-divider {
    height: 3px;
    background: linear-gradient(
      90deg,
      var(--color-brand-navy) 0%,
      var(--color-gold) 50%,
      var(--color-brand-navy) 100%
    );
    border-radius: var(--radius-full);
  }

  /* Identitas Metadata */
  .meta-section {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: var(--space-6);
  }

  .meta-table-card {
    background-color: var(--color-bg-alt);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    padding: var(--space-4);
  }

  .section-title {
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: var(--color-brand-navy);
    margin: 0 0 var(--space-3) 0;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .section-desc {
    font-size: var(--font-size-xs);
    color: var(--color-text-muted);
    margin: 0 0 var(--space-4) 0;
  }

  .meta-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--font-size-xs);
  }

  .meta-table td {
    padding: 4px 0;
    vertical-align: top;
  }

  .col-label {
    width: 130px;
    color: var(--color-text-muted);
  }

  .col-sep {
    width: 15px;
    color: var(--color-text-muted);
  }

  .col-val {
    color: var(--color-text-main);
  }

  /* Banner Skor JPM & Kategori */
  .score-summary-banner {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: linear-gradient(
      135deg,
      rgba(10, 37, 64, 0.95) 0%,
      rgba(15, 23, 42, 0.98) 100%
    );
    color: #ffffff;
    padding: var(--space-6) var(--space-8);
    border-radius: var(--radius-lg);
    gap: var(--space-6);
    flex-wrap: wrap;
    border: 1px solid rgba(212, 160, 23, 0.4);
  }

  .jpm-main-display {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .jpm-label {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.1em;
    color: var(--color-gold-light);
  }

  .jpm-number {
    font-size: 42px;
    font-weight: 900;
    color: #ffffff;
    line-height: 1;
  }

  .jpm-desc {
    font-size: var(--font-size-xs);
    color: rgba(255, 255, 255, 0.7);
  }

  .category-display {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .cat-label {
    font-size: 11px;
    color: rgba(255, 255, 255, 0.7);
    text-transform: uppercase;
  }

  .cat-badge-large {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-4);
    border-radius: var(--radius-md);
  }

  .cat-badge-large.ms {
    background-color: rgba(16, 185, 129, 0.2);
    border: 1px solid rgba(16, 185, 129, 0.4);
    color: #a7f3d0;
  }

  .cat-badge-large.mms {
    background-color: rgba(212, 160, 23, 0.2);
    border: 1px solid rgba(212, 160, 23, 0.4);
    color: var(--color-gold-light);
  }

  .cat-badge-large.kms {
    background-color: rgba(239, 68, 68, 0.2);
    border: 1px solid rgba(239, 68, 68, 0.4);
    color: #fca5a5;
  }

  .cat-code {
    font-size: var(--font-size-lg);
    font-weight: 900;
  }

  .cat-name {
    font-size: var(--font-size-sm);
    font-weight: 700;
  }

  .score-pills-row {
    display: flex;
    gap: var(--space-3);
    font-size: 11px;
    color: rgba(255, 255, 255, 0.8);
  }

  /* Radar Section */
  .radar-section {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  .radar-wrapper {
    display: flex;
    justify-content: center;
    width: 100%;
    overflow-x: auto;
  }

  /* Tabel 9 Dimensi */
  .dimensions-table-section {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .table-responsive {
    overflow-x: auto;
  }

  .dimensions-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--font-size-xs);
  }

  .dimensions-table th {
    background-color: var(--color-bg-alt);
    color: var(--color-brand-navy);
    font-weight: 700;
    padding: var(--space-3);
    border-bottom: 2px solid var(--color-border);
    text-align: left;
  }

  .dimensions-table td {
    padding: var(--space-3);
    border-bottom: 1px solid var(--color-border);
    vertical-align: middle;
  }

  .gap-pos {
    color: var(--color-success);
    font-weight: 700;
  }

  .gap-neg {
    color: var(--color-danger);
    font-weight: 700;
  }

  .pemenuhan-tag {
    display: inline-block;
    padding: 2px 8px;
    border-radius: var(--radius-sm);
    font-weight: 700;
    font-size: 11px;
  }

  .tag-green {
    background-color: rgba(16, 185, 129, 0.1);
    color: var(--color-success);
  }

  .tag-gold {
    background-color: rgba(212, 160, 23, 0.1);
    color: var(--color-gold-dark);
  }

  .tag-red {
    background-color: rgba(239, 68, 68, 0.1);
    color: var(--color-danger);
  }

  /* Rekomendasi Section */
  .recom-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: var(--space-6);
  }

  .recom-box {
    padding: var(--space-4) var(--space-6);
    border-radius: var(--radius-md);
    background-color: var(--color-bg-alt);
    border: 1px solid var(--color-border);
  }

  .recom-box.strengths {
    border-left: 4px solid var(--color-success);
  }

  .recom-box.improvements {
    border-left: 4px solid var(--color-danger);
  }

  .recom-heading {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--font-size-sm);
    font-weight: 700;
    margin: 0 0 var(--space-2) 0;
  }

  .recom-desc {
    font-size: var(--font-size-xs);
    color: var(--color-text-muted);
    margin: 0 0 var(--space-3) 0;
  }

  .dim-list {
    margin: 0;
    padding-left: var(--space-4);
    font-size: var(--font-size-xs);
    line-height: 1.6;
    color: var(--color-text-main);
  }

  .empty-dim-text {
    font-size: var(--font-size-xs);
    font-style: italic;
    color: var(--color-text-muted);
    margin: 0;
  }

  /* Signatures Section */
  .signatures-section {
    display: flex;
    justify-content: space-between;
    margin-top: var(--space-8);
    padding-top: var(--space-6);
  }

  .sig-space {
    width: 260px;
    text-align: center;
    font-size: var(--font-size-xs);
  }

  .sig-city {
    margin: 0 0 2px 0;
    color: var(--color-text-muted);
  }

  .sig-role {
    margin: 0 0 60px 0;
    font-weight: 600;
    color: var(--color-text-main);
  }

  .sig-line {
    border-bottom: 1px solid var(--color-border-strong);
    margin-bottom: 4px;
  }

  .sig-name {
    margin: 0;
    color: var(--color-text-main);
  }

  .sig-nip {
    margin: 0;
    color: var(--color-text-muted);
  }

  .loading-state {
    padding: var(--space-12);
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
  }

  .spinner-large {
    width: 36px;
    height: 36px;
    border: 3px solid var(--color-border);
    border-top-color: var(--color-brand-primary);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  /* Styling Khusus Cetak / Print PDF */
  @media print {
    .no-print {
      display: none !important;
    }

    :global(body) {
      background-color: #ffffff !important;
      color: #000000 !important;
    }

    .report-document {
      border: none !important;
      padding: 0 !important;
      box-shadow: none !important;
    }

    .score-summary-banner {
      background: #0a2540 !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  }

  /* Tombol & Chip Indikator */
  .btn-kamus-link {
    background: transparent;
    border: 1px solid var(--color-border);
    padding: 3px 8px;
    border-radius: var(--radius-sm);
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-brand-primary);
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .btn-kamus-link:hover {
    background: var(--color-brand-primary);
    color: #ffffff;
    border-color: var(--color-brand-primary);
  }

  .improvement-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) 0;
  }

  /* Modal Kamus Indikator */
  .modal-loading-box {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: var(--space-8);
    gap: var(--space-3);
    color: var(--color-text-muted);
  }

  .indicator-modal-content {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    max-height: 65vh;
    overflow-y: auto;
  }

  .indicator-summary-card {
    background: var(--color-bg-alt);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    padding: var(--space-4);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .ind-meta-row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .ind-code-tag {
    font-size: 11px;
    background: var(--color-border);
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    font-weight: 700;
  }

  .ind-comp-desc {
    font-size: var(--font-size-sm);
    color: var(--color-text-muted);
    margin: 0;
    line-height: 1.5;
  }

  .ind-score-badge-row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-1);
  }

  .ind-score-tag {
    font-size: 12px;
    padding: 3px 8px;
    background: #ffffff;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
  }

  .ind-tag-green {
    background: #ecfdf5;
    border-color: #a7f3d0;
    color: #065f46;
  }

  .ind-tag-red {
    background: #fef2f2;
    border-color: #fecaca;
    color: #991b1b;
  }

  .levels-heading {
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: var(--color-text-main);
    margin: var(--space-2) 0 var(--space-1) 0;
  }

  .indicators-by-level-stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .level-indicator-card {
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    padding: var(--space-3);
    background: #ffffff;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .level-indicator-card.is-target-level {
    border: 2px solid var(--color-gold-dark, #b45309);
    background: #fffbeb;
  }

  .level-badge-wrap {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .lvl-badge {
    font-size: var(--font-size-xs);
    font-weight: 700;
    background: var(--color-brand-navy);
    color: #ffffff;
    padding: 2px 8px;
    border-radius: var(--radius-sm);
  }

  .target-flag-badge {
    font-size: 11px;
    font-weight: 700;
    background: #fef3c7;
    color: #92400e;
    border: 1px solid #fde68a;
    padding: 2px 6px;
    border-radius: 9999px;
  }

  .lvl-desc-text {
    font-size: var(--font-size-xs);
    color: var(--color-text-muted);
    font-style: italic;
    margin: 0;
  }

  .indicators-list {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .ind-item-row {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
    font-size: var(--font-size-xs);
    line-height: 1.4;
  }

  .ind-num {
    font-weight: 700;
    color: var(--color-brand-primary);
    min-width: 24px;
    font-family: monospace;
  }

  .ind-text {
    color: var(--color-text-main);
  }

  /* C. Gambaran Umum */
  .gambaran-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    gap: var(--space-4);
  }

  .gambaran-card {
    background-color: var(--color-bg-alt);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    padding: var(--space-4);
  }

  .gambaran-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: var(--space-2);
    gap: var(--space-2);
  }

  .klaster-num {
    font-size: var(--font-size-xs);
    font-weight: 700;
    color: var(--color-brand-navy);
  }

  .klaster-key {
    font-size: 11px;
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    background-color: var(--color-bg-subtle);
    color: var(--color-text-muted);
  }

  .gambaran-text {
    margin: 0;
    font-size: var(--font-size-xs);
    line-height: 1.55;
    color: var(--color-text-main);
  }

  .dim-narasi-text {
    margin: 4px 0 0;
    font-size: var(--font-size-xs);
    font-weight: 400;
    color: var(--color-text-muted);
    line-height: 1.45;
  }

  /* E. Job Person Match Checklist */
  .jpm-sentence {
    font-size: var(--font-size-sm);
    line-height: 1.6;
    margin: 0 0 var(--space-3);
    color: var(--color-text-main);
  }

  .jpm-matrix-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--font-size-xs);
    border: 1px solid var(--color-border);
  }

  .jpm-matrix-table th,
  .jpm-matrix-table td {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--color-border);
    text-align: left;
  }

  .jpm-matrix-table th {
    background-color: var(--color-bg-alt);
    font-weight: 700;
  }

  .jpm-matrix-table tr.is-selected {
    background-color: rgba(16, 185, 129, 0.12);
    font-weight: 600;
  }

  /* F. Saran Pengembangan */
  .saran-list {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .saran-card {
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    padding: var(--space-4);
    background-color: var(--color-bg-surface);
    break-inside: avoid;
  }

  .saran-card-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding-bottom: var(--space-2);
    margin-bottom: var(--space-3);
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .saran-badges {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .saran-three-cols {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-4);
  }

  .saran-col h5 {
    margin: 0 0 var(--space-2);
    font-size: var(--font-size-xs);
    color: var(--color-brand-navy);
    font-weight: 700;
  }

  .saran-col ul {
    margin: 0 0 var(--space-2);
    padding-left: 1.1rem;
    font-size: var(--font-size-xs);
    line-height: 1.45;
  }

  .saran-col li {
    margin-bottom: 4px;
  }

  .tantangan-label {
    margin: var(--space-2) 0 4px;
    font-size: 11px;
    font-weight: 700;
    color: var(--color-success, #15803d);
    text-transform: uppercase;
  }

  @media (max-width: 768px) {
    .meta-section,
    .recom-grid,
    .saran-three-cols,
    .signatures-section {
      grid-template-columns: 1fr;
      flex-direction: column;
      gap: var(--space-4);
    }

    .sig-space {
      width: 100%;
    }
  }
</style>
