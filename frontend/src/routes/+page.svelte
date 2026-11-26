<script lang="ts">
  import { Button, Badge, Card, RadarChart } from "../lib/components/ui";
  import type { RadarDimensionItem } from "../lib/types";

  // Sample data 9 dimensi PermenPANRB 38/2017 untuk demonstrasi Radar Chart
  const sampleRadarData: RadarDimensionItem[] = [
    { kode: "INT", nama: "Integritas", kategori: "MANAJERIAL", skor: 3.5, standar: 3, gap: 0.5, persentase_pemenuhan: 116.6 },
    { kode: "KS", nama: "Kerjasama", kategori: "MANAJERIAL", skor: 2.8, standar: 3, gap: -0.2, persentase_pemenuhan: 93.3 },
    { kode: "KOM", nama: "Komunikasi", kategori: "MANAJERIAL", skor: 3.2, standar: 3, gap: 0.2, persentase_pemenuhan: 106.6 },
    { kode: "OPH", nama: "Orientasi Hasil", kategori: "MANAJERIAL", skor: 3.8, standar: 3, gap: 0.8, persentase_pemenuhan: 126.6 },
    { kode: "PP", nama: "Pelayanan Publik", kategori: "MANAJERIAL", skor: 2.5, standar: 3, gap: -0.5, persentase_pemenuhan: 83.3 },
    { kode: "PDO", nama: "Pengembangan Diri", kategori: "MANAJERIAL", skor: 3.0, standar: 3, gap: 0.0, persentase_pemenuhan: 100.0 },
    { kode: "MP", nama: "Mengelola Perubahan", kategori: "MANAJERIAL", skor: 2.7, standar: 3, gap: -0.3, persentase_pemenuhan: 90.0 },
    { kode: "PK", nama: "Pengambilan Keputusan", kategori: "MANAJERIAL", skor: 3.4, standar: 3, gap: 0.4, persentase_pemenuhan: 113.3 },
    { kode: "PB", nama: "Perekat Bangsa", kategori: "SOSIO_KULTURAL", skor: 3.6, standar: 3, gap: 0.6, persentase_pemenuhan: 120.0 },
  ];
</script>

<div class="landing-page container">
  <!-- Hero Section -->
  <section class="hero-section glass-panel">
    <div class="hero-brand-top">
      <img
        src="/logo-trenggalek.svg"
        alt="Logo Pemerintah Kabupaten Trenggalek"
        class="hero-logo-img"
      />
      <div class="hero-badge-wrap">
        <Badge variant="gold" size="md">
          PEMERINTAH KABUPATEN TRENGGALEK
        </Badge>
      </div>
    </div>

    <h1 class="hero-title">
      PENTA<span class="hero-plus">+</span>
      <span class="hero-tagline">Penilaian Kompetensi dan Potensi ASN</span>
    </h1>

    <p class="hero-subtitle">
      Platform Computer Assisted Test (CAT) terpadu untuk evaluasi menyeluruh Aparatur Sipil Negara: <strong>Kompetensi Manajerial &amp; Sosial Kultural</strong> (PermenPANRB No. 38 Tahun 2017), <strong>Tes Potensi ASN</strong>, dan <strong>Kompetensi Teknis Jabatan</strong> di lingkungan <strong>Pemerintah Kabupaten Trenggalek</strong>.
    </p>

    <!-- Pill Instrument Badges -->
    <div class="hero-instruments-bar">
      <div class="instrument-pill">
        <span class="pill-icon">🏛️</span>
        <div class="pill-text">
          <strong>Manajerial &amp; Soskul</strong>
          <span>SJT 9 Dimensi (Level 1–5)</span>
        </div>
      </div>
      <div class="instrument-pill">
        <span class="pill-icon">🧠</span>
        <div class="pill-text">
          <strong>Tes Potensi ASN</strong>
          <span>Nalar &amp; Gaya Kerja (Stanine 1–9)</span>
        </div>
      </div>
      <div class="instrument-pill">
        <span class="pill-icon">⚙️</span>
        <div class="pill-text">
          <strong>Kompetensi Teknis</strong>
          <span>Rumpun Jabatan &amp; Kedinasan</span>
        </div>
      </div>
    </div>

    <div class="hero-cta-group">
      <Button variant="gold" size="lg" onclick={() => (window.location.href = "/login")}>
        Masuk ke Portal PENTA+
      </Button>
    </div>
  </section>

  <!-- Interactive Grid: Radar Chart & Platform Capabilities -->
  <div class="showcase-grid">
    <!-- Visualisasi Radar Chart -->
    <Card class="chart-card">
      {#snippet header()}
        <div class="card-title-bar">
          <h3>Visualisasi Radar Kompetensi 9 Dimensi</h3>
          <Badge variant="success" size="sm" dot>JPM: 84.5% (MS)</Badge>
        </div>
      {/snippet}

      <div class="radar-wrapper">
        <p class="section-desc">
          Pemetaan capaian riil vs standar jabatan berdasarkan PermenPANRB No. 38 Tahun 2017:
        </p>
        <RadarChart data={sampleRadarData} maxLevel={5} size={420} />
      </div>

      {#snippet footer()}
        <div class="jpm-summary-bar">
          <div class="summary-stat">
            <span class="stat-label">Kategori Kelulusan</span>
            <span class="stat-val text-success">Memenuhi Syarat (MS)</span>
          </div>
          <div class="summary-stat">
            <span class="stat-label">Total Dimensi Memenuhi</span>
            <span class="stat-val">6 dari 9 Dimensi</span>
          </div>
        </div>
      {/snippet}
    </Card>

    <!-- Platform Capabilities / Fitur Utama PENTA+ -->
    <Card class="features-card">
      {#snippet header()}
        <div class="card-title-bar">
          <h3>Fitur &amp; Keunggulan Portal</h3>
          <Badge variant="gold" size="sm">BKPSDM TRENGGALEK</Badge>
        </div>
      {/snippet}

      <div class="features-list">
        <div class="feature-item">
          <div class="feature-icon">🏛️</div>
          <div class="feature-content">
            <h4>Multi-Instrumen Asesmen Terintegrasi</h4>
            <p>
              Mengakomodir 3 pilar instrumen evaluasi dalam satu sesi: SJT Manajerial &amp; Soskul 9 Dimensi (Level 1–5), Tes Potensi (Pilihan Ganda, Forced Choice, Likert), serta Kompetensi Teknis Jabatan.
            </p>
          </div>
        </div>

        <div class="feature-item">
          <div class="feature-icon">📊</div>
          <div class="feature-content">
            <h4>Kalkulasi JPM Dinamis &amp; Gap Analysis</h4>
            <p>
              Perhitungan persentase Job Person Match (JPM) otomatis terhadap standar jenjang jabatan dengan visualisasi spider radar chart dan penormaan baku (Stanine &amp; Predikat).
            </p>
          </div>
        </div>

        <div class="feature-item">
          <div class="feature-icon">🔒</div>
          <div class="feature-content">
            <h4>Engine Multi Sub-Tes &amp; Proctoring Terpadu</h4>
            <p>
              Pelaksanaan ujian sekuensial per sub-tes dengan timer tersinkronisasi, autosave jawaban real-time, pencatatan tab-switch, dan token akses sesi kolektif.
            </p>
          </div>
        </div>

        <div class="feature-item">
          <div class="feature-icon">🏢</div>
          <div class="feature-content">
            <h4>Terintegrasi SIMPEG BKPSDM</h4>
            <p>
              Sinkronisasi data master pegawai dan 44 Unit Kerja Induk resmi Kabupaten Trenggalek untuk kemudahan pengelolaan peserta asesmen.
            </p>
          </div>
        </div>
      </div>
    </Card>
  </div>
</div>

<style>
  .landing-page {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
  }

  .hero-section {
    padding: var(--space-10) var(--space-8);
    text-align: center;
    border-radius: var(--radius-xl);
    background: linear-gradient(135deg, rgba(255, 255, 255, 0.95) 0%, rgba(241, 245, 249, 0.9) 100%);
    box-shadow: var(--shadow-md);
  }

  .hero-brand-top {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-3);
    margin-bottom: var(--space-4);
  }

  .hero-logo-img {
    width: 64px;
    height: 82px;
    object-fit: contain;
    filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.12));
  }

  .hero-badge-wrap {
    margin-bottom: var(--space-2);
  }

  .hero-title {
    font-size: 2.75rem;
    font-weight: 800;
    max-width: 820px;
    margin: 0 auto var(--space-4);
    letter-spacing: -0.02em;
    color: var(--color-brand-primary);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
  }

  .hero-plus {
    color: var(--color-gold);
    font-size: 3rem;
    font-weight: 900;
    margin-left: 2px;
  }

  .hero-tagline {
    font-size: 1.25rem;
    font-weight: 600;
    color: var(--color-brand-secondary);
    letter-spacing: normal;
  }

  .hero-subtitle {
    font-size: var(--font-size-base);
    max-width: 760px;
    margin: 0 auto var(--space-6);
    color: var(--color-text-muted);
    line-height: 1.6;
  }

  .hero-instruments-bar {
    display: flex;
    justify-content: center;
    gap: var(--space-4);
    flex-wrap: wrap;
    max-width: 860px;
    margin: 0 auto var(--space-8);
  }

  .instrument-pill {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-4);
    background: rgba(255, 255, 255, 0.85);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-sm);
    text-align: left;
    transition: transform var(--transition-fast), border-color var(--transition-fast);
  }

  .instrument-pill:hover {
    transform: translateY(-2px);
    border-color: var(--color-gold);
  }

  .pill-icon {
    font-size: 1.5rem;
    line-height: 1;
  }

  .pill-text {
    display: flex;
    flex-direction: column;
  }

  .pill-text strong {
    font-size: var(--font-size-xs);
    color: var(--color-brand-primary);
  }

  .pill-text span {
    font-size: 0.7rem;
    color: var(--color-text-muted);
  }

  .hero-cta-group {
    display: flex;
    justify-content: center;
    gap: var(--space-4);
    flex-wrap: wrap;
  }

  .showcase-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-6);
  }

  :global(.chart-card),
  :global(.features-card) {
    display: flex;
    flex-direction: column;
  }

  .card-title-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .radar-wrapper {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: var(--space-2) 0;
  }

  .section-desc {
    font-size: var(--font-size-xs);
    margin-bottom: var(--space-2);
    color: var(--color-text-muted);
  }

  .jpm-summary-bar {
    display: flex;
    justify-content: space-around;
    width: 100%;
  }

  .summary-stat {
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .stat-label {
    font-size: var(--font-size-xs);
    color: var(--color-text-subtle);
  }

  .stat-val {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-bold);
  }

  .text-success {
    color: var(--color-success);
  }

  .features-list {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-2) 0;
  }

  .feature-item {
    display: flex;
    align-items: flex-start;
    gap: var(--space-4);
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background-color: var(--color-bg-subtle);
    border: 1px solid var(--color-border-subtle);
    transition: transform var(--transition-fast), box-shadow var(--transition-fast);
  }

  .feature-item:hover {
    transform: translateY(-1px);
    box-shadow: var(--shadow-sm);
  }

  .feature-icon {
    font-size: 1.5rem;
    line-height: 1;
    padding: var(--space-2);
    border-radius: var(--radius-sm);
    background-color: var(--color-bg-panel);
    border: 1px solid var(--color-border-subtle);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .feature-content {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .feature-content h4 {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-semibold);
    color: var(--color-brand-primary);
    margin: 0;
  }

  .feature-content p {
    font-size: var(--font-size-xs);
    color: var(--color-text-muted);
    line-height: 1.5;
    margin: 0;
  }

  @media (max-width: 900px) {
    .showcase-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
