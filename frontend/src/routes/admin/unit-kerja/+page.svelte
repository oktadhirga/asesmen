<script lang="ts">
  import { onMount } from "svelte";
  import { ApiClient } from "../../../lib/api/client";
  import { Card, Badge, Button, Alert } from "../../../lib/components/ui";
  import type { UnitKerja } from "../../../lib/types";

  let unitKerjaList = $state<UnitKerja[]>([]);
  let isLoading = $state(true);
  let isSyncing = $state(false);
  let errorMessage = $state<string | null>(null);
  let successMessage = $state<string | null>(null);

  // Search & Pagination
  let searchQuery = $state("");
  let currentPage = $state(1);
  let totalItems = $state(0);
  const pageSize = 15;

  let totalPages = $derived(Math.ceil(totalItems / pageSize) || 1);

  // Stats
  let unitWithPegawaiCount = $derived(
    unitKerjaList.filter((u) => (u.total_pegawai || 0) > 0).length
  );

  async function loadUnitKerja() {
    isLoading = true;
    errorMessage = null;

    try {
      const params: Record<string, any> = {
        page: currentPage,
        limit: pageSize,
      };
      if (searchQuery.trim()) {
        params.search = searchQuery.trim();
      }

      const res = await ApiClient.get<UnitKerja[]>("/simpeg/unit-kerja", params);
      if (res.success && res.data) {
        unitKerjaList = res.data;
        if (res.pagination) {
          totalItems = res.pagination.total;
        }
      } else {
        errorMessage = res.message || "Gagal memuat master unit kerja.";
      }
    } catch (err: any) {
      errorMessage = err.message || "Terjadi kesalahan saat memuat data unit kerja.";
    } finally {
      isLoading = false;
    }
  }

  function handleSearchInput() {
    currentPage = 1;
    loadUnitKerja();
  }

  async function handleSyncUnitKerja() {
    if (!confirm("Apakah Anda ingin menyinkronkan seluruh Master Unit Kerja dari API SIMPEG BKPSDM Trenggalek?")) {
      return;
    }

    isSyncing = true;
    errorMessage = null;
    successMessage = null;

    try {
      const res = await ApiClient.post<{
        total_fetched: number;
        inserted: number;
        updated: number;
        errors: string[];
      }>("/simpeg/unit-kerja/sync", {});

      if (res.success && res.data) {
        successMessage = `Sinkronisasi berhasil! ${res.data.inserted} unit baru ditambahkan, ${res.data.updated} diperbarui. Total ${res.data.total_fetched} unit kerja tersinkronkan.`;
        currentPage = 1;
        await loadUnitKerja();
      } else {
        errorMessage = res.message || "Gagal menyinkronkan unit kerja dari SIMPEG.";
      }
    } catch (err: any) {
      errorMessage = err.message || "Gagal menghubungi server untuk sinkronisasi.";
    } finally {
      isSyncing = false;
    }
  }

  function goToPage(p: number) {
    if (p < 1 || p > totalPages) return;
    currentPage = p;
    loadUnitKerja();
  }

  onMount(() => {
    loadUnitKerja();
  });
</script>

<svelte:head>
  <title>Master Unit Kerja SIMPEG — PENTA+ Trenggalek</title>
</svelte:head>

<div class="unit-kerja-page">
  {#if successMessage}
    <Alert variant="success" dismissible onDismiss={() => (successMessage = null)}>
      {successMessage}
    </Alert>
  {/if}

  {#if errorMessage}
    <Alert variant="error" dismissible onDismiss={() => (errorMessage = null)}>
      {errorMessage}
    </Alert>
  {/if}

  <!-- Stats Ribbon -->
  <div class="stats-row">
    <div class="stat-card glass-panel">
      <div class="stat-icon" aria-hidden="true">🏛️</div>
      <div class="stat-info">
        <span class="stat-label">Total Unit Kerja Terdaftar</span>
        <strong class="stat-value">{totalItems}</strong>
      </div>
    </div>
    <div class="stat-card glass-panel">
      <div class="stat-icon" aria-hidden="true">👥</div>
      <div class="stat-info">
        <span class="stat-label">Unit dengan Pegawai Aktif</span>
        <strong class="stat-value">{unitWithPegawaiCount}</strong>
      </div>
    </div>
    <div class="stat-card glass-panel">
      <div class="stat-icon" aria-hidden="true">⚡</div>
      <div class="stat-info">
        <span class="stat-label">Sumber Data</span>
        <strong class="stat-value text-gold">API SIMPEG BKPSDM</strong>
      </div>
    </div>
  </div>

  <Card>
    {#snippet header()}
      <div class="header-action-bar">
        <div>
          <h3>Master Unit Organisasi &amp; Perangkat Daerah (Induk)</h3>
          <p class="section-desc">
            Standarisasi 44 OPD Tingkat Induk (Dinas, Badan, Sekretariat, Kecamatan) dari SIMPEG BKPSDM Trenggalek
          </p>
        </div>
        <div class="header-buttons">
          <Button
            variant="gold"
            size="md"
            onclick={handleSyncUnitKerja}
            disabled={isSyncing}
          >
            {#if isSyncing}
              <span class="spinner-sm" aria-hidden="true"></span>
              <span>Menyinkronkan...</span>
            {:else}
              <span>🔄 Sinkron Unit Kerja dari SIMPEG</span>
            {/if}
          </Button>
          <a href="/admin/users" class="btn-link-users">
            <span>👥 Lihat Pegawai ASN</span>
          </a>
        </div>
      </div>
    {/snippet}

    <!-- Search Bar -->
    <div class="search-bar">
      <div class="search-item">
        <label for="search-uk" class="filter-label">Cari Nomenklatur atau ID Unit Kerja:</label>
        <input
          id="search-uk"
          type="search"
          placeholder="Ketik nama unit kerja (misal: DINAS PENDIDIKAN, KECAMATAN...) atau kode ID..."
          bind:value={searchQuery}
          oninput={handleSearchInput}
          class="search-input-field"
        />
      </div>
    </div>

    <!-- Table -->
    {#if isLoading}
      <div class="loading-state">
        <span class="spinner" aria-hidden="true"></span>
        <span>Memuat data master unit kerja...</span>
      </div>
    {:else if unitKerjaList.length === 0}
      <div class="empty-state">
        <p>Belum ada data unit kerja yang ditemukan.</p>
        {#if !searchQuery}
          <p class="empty-subtext">
            Klik tombol <strong>"Sinkron Unit Kerja dari SIMPEG"</strong> di atas untuk mengunduh master unit organisasi resmi BKPSDM Trenggalek.
          </p>
        {/if}
      </div>
    {:else}
      <div class="table-container">
        <table class="data-table" aria-label="Tabel Master Unit Kerja">
          <thead>
            <tr>
              <th scope="col" style="width: 150px;">Kode ID SIMPEG</th>
              <th scope="col">Nama Unit Kerja / Perangkat Daerah</th>
              <th scope="col" style="width: 170px;">Pegawai Terdata</th>
              <th scope="col" style="width: 140px;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {#each unitKerjaList as uk}
              <tr>
                <td>
                  <span class="code-badge">{uk.id}</span>
                </td>
                <td>
                  <strong class="unit-nama">{uk.nama}</strong>
                </td>
                <td>
                  <Badge variant={(uk.total_pegawai || 0) > 0 ? "gold" : "default"} size="sm">
                    {uk.total_pegawai || 0} Pegawai
                  </Badge>
                </td>
                <td>
                  <a
                    href={`/admin/users?unit_kerja_id=${uk.id}`}
                    class="action-link"
                    title={`Lihat daftar pegawai di ${uk.nama}`}
                  >
                    <span>Lihat Pegawai →</span>
                  </a>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <!-- Pagination Controls -->
      {#if totalPages > 1}
        <div class="pagination-bar">
          <span class="pagination-info">
            Menampilkan halaman <strong>{currentPage}</strong> dari <strong>{totalPages}</strong> (Total {totalItems} Unit)
          </span>
          <div class="pagination-actions">
            <Button
              variant="outline"
              size="sm"
              onclick={() => goToPage(currentPage - 1)}
              disabled={currentPage <= 1 || isLoading}
            >
              ← Sebelumnya
            </Button>
            <Button
              variant="outline"
              size="sm"
              onclick={() => goToPage(currentPage + 1)}
              disabled={currentPage >= totalPages || isLoading}
            >
              Selanjutnya →
            </Button>
          </div>
        </div>
      {/if}
    {/if}
  </Card>
</div>

<style>
  .unit-kerja-page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .stats-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: var(--space-4);
  }

  .stat-card {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    padding: var(--space-4) var(--space-5);
    background: var(--color-bg-surface);
    border: 1px solid var(--color-border-default);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-sm);
  }

  .stat-icon {
    font-size: 1.8rem;
    line-height: 1;
  }

  .stat-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .stat-label {
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--color-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .stat-value {
    font-size: 1.4rem;
    font-weight: 700;
    color: var(--color-text-main);
  }

  .text-gold {
    color: var(--color-gold);
  }

  .header-action-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-4);
  }

  .header-buttons {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .btn-link-users {
    display: inline-flex;
    align-items: center;
    padding: var(--space-2) var(--space-4);
    background: transparent;
    border: 1px solid var(--color-border-default);
    border-radius: var(--radius-md);
    color: var(--color-text-main);
    font-size: 0.9rem;
    font-weight: 500;
    text-decoration: none;
    transition: all 0.2s ease;
  }

  .btn-link-users:hover {
    background: var(--color-bg-alt);
    border-color: var(--color-border-hover);
    color: var(--color-gold);
  }

  .section-desc {
    font-size: 0.875rem;
    color: var(--color-text-muted);
    margin-top: 2px;
  }

  .search-bar {
    margin-bottom: var(--space-4);
  }

  .filter-label {
    display: block;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--color-text-main);
    margin-bottom: var(--space-2);
  }

  .search-input-field {
    width: 100%;
    padding: var(--space-2) var(--space-4);
    font-size: 0.9rem;
    border: 1px solid var(--color-border-default);
    border-radius: var(--radius-md);
    background: var(--color-bg-surface);
    color: var(--color-text-main);
    box-shadow: var(--shadow-xs);
    outline: none;
    transition: border-color 0.2s ease;
  }

  .search-input-field:focus {
    border-color: var(--color-gold);
  }

  .table-container {
    overflow-x: auto;
    border: 1px solid var(--color-border-default);
    border-radius: var(--radius-md);
    background: var(--color-bg-surface);
  }

  .data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.875rem;
    text-align: left;
  }

  .data-table th {
    background: var(--color-bg-alt);
    color: var(--color-text-muted);
    font-weight: 600;
    padding: var(--space-3) var(--space-4);
    border-bottom: 1px solid var(--color-border-default);
    white-space: nowrap;
  }

  .data-table td {
    padding: var(--space-3) var(--space-4);
    border-bottom: 1px solid var(--color-border-default);
    vertical-align: middle;
  }

  .data-table tr:hover {
    background-color: rgba(212, 175, 55, 0.04);
  }

  .code-badge {
    display: inline-block;
    padding: 2px 8px;
    background: var(--color-bg-alt);
    border: 1px solid var(--color-border-default);
    border-radius: var(--radius-sm);
    font-family: monospace;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--color-text-muted);
  }

  .unit-nama {
    color: var(--color-text-main);
    font-weight: 600;
    font-size: 0.95rem;
  }

  .action-link {
    display: inline-flex;
    align-items: center;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--color-gold);
    text-decoration: none;
    transition: opacity 0.2s;
  }

  .action-link:hover {
    opacity: 0.8;
    text-decoration: underline;
  }

  .pagination-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-3);
    margin-top: var(--space-4);
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border-default);
  }

  .pagination-info {
    font-size: 0.85rem;
    color: var(--color-text-muted);
  }

  .pagination-actions {
    display: flex;
    gap: var(--space-2);
  }

  .loading-state,
  .empty-state {
    padding: var(--space-8);
    text-align: center;
    color: var(--color-text-muted);
  }

  .empty-subtext {
    font-size: 0.85rem;
    margin-top: var(--space-2);
  }

  .spinner-sm {
    display: inline-block;
    width: 14px;
    height: 14px;
    border: 2px solid currentColor;
    border-top-color: transparent;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
    margin-right: 6px;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
