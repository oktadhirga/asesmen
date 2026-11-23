<script lang="ts">
  import { onMount } from "svelte";
  import { ApiClient } from "../../../lib/api/client";
  import { Card, Badge, Button, Input, Modal, Alert } from "../../../lib/components/ui";
  import type { User, Role, JenjangJabatan, MasterJabatan } from "../../../lib/types";

  let users = $state<User[]>([]);
  let isLoading = $state(true);
  let isSubmitting = $state(false);
  let errorMessage = $state<string | null>(null);
  let successMessage = $state<string | null>(null);

  // Filters & Pagination
  let searchQuery = $state("");
  let filterRole = $state<string>("");
  let filterJenjang = $state<string>("");
  let currentPage = $state(1);
  let totalUsers = $state(0);
  const pageSize = 10;

  // Master 14 Jenjang Jabatan
  const DEFAULT_JENJANG_LIST: { kode: string; nama: string; kelompok: string }[] = [
    // JPT
    { kode: "JPT_UTAMA", nama: "JPT Utama", kelompok: "Jabatan Pimpinan Tinggi" },
    { kode: "JPT_MADYA", nama: "JPT Madya", kelompok: "Jabatan Pimpinan Tinggi" },
    { kode: "JPT_PRATAMA", nama: "JPT Pratama", kelompok: "Jabatan Pimpinan Tinggi" },
    // Administrasi
    { kode: "ADMINISTRATOR", nama: "Jabatan Administrator", kelompok: "Jabatan Administrasi" },
    { kode: "PENGAWAS", nama: "Jabatan Pengawas", kelompok: "Jabatan Administrasi" },
    { kode: "PELAKSANA", nama: "Jabatan Pelaksana", kelompok: "Jabatan Administrasi" },
    // JF Keahlian
    { kode: "JF_AHLI_UTAMA", nama: "JF Ahli Utama", kelompok: "Jabatan Fungsional Keahlian" },
    { kode: "JF_AHLI_MADYA", nama: "JF Ahli Madya", kelompok: "Jabatan Fungsional Keahlian" },
    { kode: "JF_AHLI_MUDA", nama: "JF Ahli Muda", kelompok: "Jabatan Fungsional Keahlian" },
    { kode: "JF_AHLI_PERTAMA", nama: "JF Ahli Pertama", kelompok: "Jabatan Fungsional Keahlian" },
    // JF Keterampilan
    { kode: "JF_PENYELIA", nama: "JF Penyelia", kelompok: "Jabatan Fungsional Keterampilan" },
    { kode: "JF_MAHIR", nama: "JF Mahir", kelompok: "Jabatan Fungsional Keterampilan" },
    { kode: "JF_TERAMPIL", nama: "JF Terampil", kelompok: "Jabatan Fungsional Keterampilan" },
    { kode: "JF_PEMULA", nama: "JF Pemula", kelompok: "Jabatan Fungsional Keterampilan" },
  ];

  let jabatanList = $state<MasterJabatan[]>([]);

  // Modal Tambah Pegawai
  let isCreateModalOpen = $state(false);
  let newNip = $state("");
  let newNama = $state("");
  let newEmail = $state("");
  let newPassword = $state("password123");
  let newRole = $state<Role>("PESERTA");
  let newJabatan = $state("");
  let newUnitKerja = $state("");
  let newInstansi = $state("Pemerintah Kabupaten Trenggalek");
  let newJenjang = $state<string>("PELAKSANA");

  // Modal Sinkronisasi SIMPEG BKD Trenggalek
  let isSimpegModalOpen = $state(false);
  let isSyncingSimpeg = $state(false);
  let simpegPage = $state(1);
  let simpegLimit = $state(50);
  let simpegSyncResult = $state<{
    total_fetched: number;
    inserted: number;
    updated: number;
    skipped: number;
    errors: string[];
  } | null>(null);
  let simpegError = $state<string | null>(null);

  function openSimpegModal() {
    isSimpegModalOpen = true;
    simpegSyncResult = null;
    simpegError = null;
  }

  async function handleSyncSimpeg() {
    isSyncingSimpeg = true;
    simpegError = null;
    simpegSyncResult = null;

    try {
      const res = await ApiClient.post<{
        total_fetched: number;
        inserted: number;
        updated: number;
        skipped: number;
        errors: string[];
      }>("/simpeg/sync", {
        page: simpegPage,
        limit: simpegLimit,
      });

      if (res.success && res.data) {
        simpegSyncResult = res.data;
        successMessage = `Sinkronisasi SIMPEG selesai: ${res.data.inserted} data baru ditambahkan, ${res.data.updated} diperbarui.`;
        await loadUsers();
      } else {
        simpegError = res.message || "Gagal melakukan sinkronisasi data SIMPEG.";
      }
    } catch (err: any) {
      simpegError = err.message || "Terjadi kesalahan saat sinkronisasi SIMPEG.";
    } finally {
      isSyncingSimpeg = false;
    }
  }

  async function loadJabatanList() {
    try {
      const res = await ApiClient.get<MasterJabatan[]>("/jabatan");
      if (res.success && res.data && res.data.length > 0) {
        jabatanList = res.data;
      }
    } catch {
      // Menggunakan fallback DEFAULT_JENJANG_LIST
    }
  }

  async function loadUsers() {
    isLoading = true;
    errorMessage = null;

    try {
      const params: Record<string, any> = {
        page: currentPage,
        limit: pageSize,
      };
      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (filterRole) params.role = filterRole;
      if (filterJenjang) params.jenjang_jabatan = filterJenjang;

      const res = await ApiClient.get<User[]>("/users", params);
      if (res.success && res.data) {
        users = res.data;
        if (res.pagination) {
          totalUsers = res.pagination.total;
        }
      } else {
        errorMessage = res.message || "Gagal memuat data pegawai.";
      }
    } catch (err: any) {
      errorMessage = err.message || "Terjadi kesalahan saat memuat data pegawai.";
    } finally {
      isLoading = false;
    }
  }

  function openCreateModal() {
    newNip = "";
    newNama = "";
    newEmail = "";
    newPassword = "password123";
    newRole = "PESERTA";
    newJabatan = "";
    newUnitKerja = "";
    newInstansi = "Pemerintah Kabupaten Trenggalek";
    newJenjang = "PELAKSANA";
    isCreateModalOpen = true;
  }

  async function handleCreateUser() {
    if (!newNip.trim() || !newNama.trim()) {
      errorMessage = "NIP dan Nama lengkap pegawai wajib diisi.";
      return;
    }

    isSubmitting = true;
    errorMessage = null;

    try {
      const res = await ApiClient.post<User>("/users", {
        nip: newNip.trim(),
        nama: newNama.trim(),
        email: newEmail.trim() || null,
        password: newPassword.trim(),
        role: newRole,
        jabatan: newJabatan.trim(),
        unit_kerja: newUnitKerja.trim(),
        instansi: newInstansi.trim(),
        jenjang_jabatan: newJenjang,
      });

      if (res.success) {
        successMessage = `Pegawai "${newNama}" (NIP: ${newNip}) berhasil didaftarkan.`;
        isCreateModalOpen = false;
        await loadUsers();
      } else {
        errorMessage = res.message || "Gagal mendaftarkan pegawai.";
      }
    } catch (err: any) {
      errorMessage = err.message || "Terjadi kesalahan saat mendaftarkan pegawai.";
    } finally {
      isSubmitting = false;
    }
  }

  async function handleDeleteUser(user: User) {
    if (!confirm(`Hapus pegawai "${user.nama}" (NIP: ${user.nip}) dari sistem?`)) return;

    try {
      const res = await ApiClient.delete(`/users/${user.id}`);
      if (res.success) {
        successMessage = `Akun ${user.nama} berhasil dihapus.`;
        await loadUsers();
      } else {
        errorMessage = res.message || "Gagal menghapus pegawai.";
      }
    } catch (err: any) {
      errorMessage = err.message || "Gagal menghapus pegawai.";
    }
  }

  onMount(() => {
    loadJabatanList();
    loadUsers();
  });
</script>

<svelte:head>
  <title>Data Pegawai ASN — PENTA+ Trenggalek</title>
</svelte:head>

<div class="users-page">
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

  <Card>
    {#snippet header()}
      <div class="header-action-bar">
        <div>
          <h3>Data Pegawai ASN &amp; Asesor</h3>
          <p class="section-desc">Pemerintah Kabupaten Trenggalek (Total: {totalUsers} Pegawai)</p>
        </div>
        <div class="header-buttons">
          <Button variant="outline" size="md" onclick={openSimpegModal}>
            🔄 Sinkronisasi SIMPEG
          </Button>
          <Button variant="gold" size="md" onclick={openCreateModal}>
            + Tambah Pegawai Baru
          </Button>
        </div>
      </div>
    {/snippet}

    <!-- Filters & Search Bar -->
    <div class="filter-bar">
      <div class="filter-item search-item">
        <label for="search-user" class="filter-label">Cari Nama atau NIP:</label>
        <input
          id="search-user"
          type="search"
          placeholder="Ketik nama atau 18 digit NIP..."
          bind:value={searchQuery}
          oninput={loadUsers}
          class="search-input-field"
        />
      </div>

      <div class="filter-item">
        <label for="role-filter" class="filter-label">Role Akses:</label>
        <select id="role-filter" bind:value={filterRole} onchange={loadUsers} class="select-input">
          <option value="">Semua Role</option>
          <option value="PESERTA">Peserta ASN</option>
          <option value="ADMIN">Asesor / Admin</option>
        </select>
      </div>

      <div class="filter-item">
        <label for="jenjang-filter" class="filter-label">Jenjang Jabatan:</label>
        <select id="jenjang-filter" bind:value={filterJenjang} onchange={loadUsers} class="select-input">
          <option value="">Semua 14 Jenjang</option>
          <optgroup label="Jabatan Pimpinan Tinggi">
            <option value="JPT_UTAMA">JPT Utama</option>
            <option value="JPT_MADYA">JPT Madya</option>
            <option value="JPT_PRATAMA">JPT Pratama</option>
          </optgroup>
          <optgroup label="Jabatan Administrasi">
            <option value="ADMINISTRATOR">Jabatan Administrator</option>
            <option value="PENGAWAS">Jabatan Pengawas</option>
            <option value="PELAKSANA">Jabatan Pelaksana</option>
          </optgroup>
          <optgroup label="Jabatan Fungsional Keahlian">
            <option value="JF_AHLI_UTAMA">JF Ahli Utama</option>
            <option value="JF_AHLI_MADYA">JF Ahli Madya</option>
            <option value="JF_AHLI_MUDA">JF Ahli Muda</option>
            <option value="JF_AHLI_PERTAMA">JF Ahli Pertama</option>
          </optgroup>
          <optgroup label="Jabatan Fungsional Keterampilan">
            <option value="JF_PENYELIA">JF Penyelia</option>
            <option value="JF_MAHIR">JF Mahir</option>
            <option value="JF_TERAMPIL">JF Terampil</option>
            <option value="JF_PEMULA">JF Pemula</option>
          </optgroup>
        </select>
      </div>
    </div>

    <!-- Table -->
    {#if isLoading}
      <div class="loading-state">
        <span class="spinner" aria-hidden="true"></span>
        <span>Memuat data pegawai ASN...</span>
      </div>
    {:else if users.length === 0}
      <div class="empty-state">
        <p>Tidak ada data pegawai yang cocok dengan filter pencarian.</p>
      </div>
    {:else}
      <div class="table-container">
        <table class="data-table" aria-label="Tabel Data Pegawai">
          <thead>
            <tr>
              <th scope="col">Nama &amp; NIP Pegawai</th>
              <th scope="col">Jabatan &amp; Unit Kerja</th>
              <th scope="col">Jenjang</th>
              <th scope="col">Role</th>
              <th scope="col">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {#each users as u}
              <tr>
                <td>
                  <div class="user-meta-cell">
                    <strong class="user-name">{u.nama}</strong>
                    <span class="user-nip">NIP: {u.nip}</span>
                    {#if u.email}
                      <small class="user-email">{u.email}</small>
                    {/if}
                  </div>
                </td>
                <td>
                  <div class="job-cell">
                    <span>{u.jabatan || "-"}</span>
                    <small>{u.unit_kerja || "Pemkab Trenggalek"}</small>
                  </div>
                </td>
                <td>
                  <Badge variant="default" size="sm">
                    {u.jenjang_jabatan_nama || u.jenjang_jabatan}
                  </Badge>
                </td>
                <td>
                  <Badge variant={u.role === "ADMIN" ? "gold" : "info"} size="sm">
                    {u.role}
                  </Badge>
                </td>
                <td>
                  <Button
                    variant="ghost"
                    size="sm"
                    onclick={() => handleDeleteUser(u)}
                    class="btn-delete"
                  >
                    Hapus
                  </Button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </Card>
</div>

<!-- Modal Tambah Pegawai ASN -->
<Modal
  bind:isOpen={isCreateModalOpen}
  title="Tambah Pegawai ASN / Asesor Baru"
  size="md"
>
  <form onsubmit={(e) => { e.preventDefault(); handleCreateUser(); }} class="modal-form">
    <Input
      label="Nomor Induk Pegawai (NIP)"
      placeholder="Contoh: 199001012015011001"
      required
      bind:value={newNip}
      disabled={isSubmitting}
      helperText="18 digit angka NIP resmi"
    />

    <Input
      label="Nama Lengkap & Gelar"
      placeholder="Contoh: Budi Santoso, S.STP, M.Si"
      required
      bind:value={newNama}
      disabled={isSubmitting}
    />

    <div class="form-row">
      <Input
        label="Email (Opsional)"
        type="email"
        placeholder="budi@trenggalekkab.go.id"
        bind:value={newEmail}
        disabled={isSubmitting}
      />

      <Input
        label="Kata Sandi Akun"
        type="text"
        required
        bind:value={newPassword}
        disabled={isSubmitting}
        helperText="Default: password123"
      />
    </div>

    <div class="form-row">
      <div class="form-group">
        <label for="user-role" class="input-label">Role Akses:</label>
        <select id="user-role" bind:value={newRole} class="select-input full-width">
          <option value="PESERTA">Peserta Ujian ASN</option>
          <option value="ADMIN">Administrator / Asesor</option>
        </select>
      </div>

      <div class="form-group">
        <label for="user-jenjang" class="input-label">Jenjang Jabatan ASN:</label>
        <select id="user-jenjang" bind:value={newJenjang} class="select-input full-width" disabled={isSubmitting}>
          <optgroup label="Jabatan Pimpinan Tinggi">
            <option value="JPT_UTAMA">JPT Utama</option>
            <option value="JPT_MADYA">JPT Madya</option>
            <option value="JPT_PRATAMA">JPT Pratama</option>
          </optgroup>
          <optgroup label="Jabatan Administrasi">
            <option value="ADMINISTRATOR">Jabatan Administrator</option>
            <option value="PENGAWAS">Jabatan Pengawas</option>
            <option value="PELAKSANA">Jabatan Pelaksana</option>
          </optgroup>
          <optgroup label="Jabatan Fungsional Keahlian">
            <option value="JF_AHLI_UTAMA">JF Ahli Utama</option>
            <option value="JF_AHLI_MADYA">JF Ahli Madya</option>
            <option value="JF_AHLI_MUDA">JF Ahli Muda</option>
            <option value="JF_AHLI_PERTAMA">JF Ahli Pertama</option>
          </optgroup>
          <optgroup label="Jabatan Fungsional Keterampilan">
            <option value="JF_PENYELIA">JF Penyelia</option>
            <option value="JF_MAHIR">JF Mahir</option>
            <option value="JF_TERAMPIL">JF Terampil</option>
            <option value="JF_PEMULA">JF Pemula</option>
          </optgroup>
        </select>
      </div>
    </div>

    <Input
      label="Jabatan Saat Ini"
      placeholder="Contoh: Analis Kebijakan Ahli Muda"
      bind:value={newJabatan}
      disabled={isSubmitting}
    />

    <Input
      label="Unit Kerja (OPD)"
      placeholder="Contoh: Badan Kepegawaian dan Pengembangan Sumber Daya Manusia"
      bind:value={newUnitKerja}
      disabled={isSubmitting}
    />
  </form>

  {#snippet footer()}
    <Button variant="secondary" onclick={() => (isCreateModalOpen = false)} disabled={isSubmitting}>
      Batal
    </Button>
    <Button variant="gold" onclick={handleCreateUser} isLoading={isSubmitting}>
      {isSubmitting ? "Menyimpan..." : "Simpan Pegawai"}
    </Button>
  {/snippet}
</Modal>

<!-- Modal Sinkronisasi SIMPEG BKD Trenggalek -->
<Modal
  isOpen={isSimpegModalOpen}
  title="Sinkronisasi Data Pegawai dari SIMPEG BKD Trenggalek"
  onClose={() => (isSimpegModalOpen = false)}
>
  <div class="simpeg-modal-content">
    <p class="simpeg-info-text">
      Fitur ini akan menarik data pegawai dari API resmi SIMPEG BKD Trenggalek (<code>https://bkdtrenggalek.net/api_tes/pegawai</code>)
      dan memetakan secara otomatis ke <strong>14 Jenjang Jabatan PermenPANRB No. 38 Tahun 2017</strong>.
    </p>

    {#if simpegError}
      <Alert variant="error" dismissible onDismiss={() => (simpegError = null)}>
        {simpegError}
      </Alert>
    {/if}

    {#if simpegSyncResult}
      <div class="sync-result-box">
        <h4 class="sync-result-title">✅ Hasil Sinkronisasi:</h4>
        <div class="sync-stat-grid">
          <div class="sync-stat-card">
            <span class="sync-stat-num">{simpegSyncResult.total_fetched}</span>
            <span class="sync-stat-label">Total Ditarik</span>
          </div>
          <div class="sync-stat-card stat-success">
            <span class="sync-stat-num">+{simpegSyncResult.inserted}</span>
            <span class="sync-stat-label">Pegawai Baru</span>
          </div>
          <div class="sync-stat-card stat-warning">
            <span class="sync-stat-num">{simpegSyncResult.updated}</span>
            <span class="sync-stat-label">Diperbarui</span>
          </div>
          <div class="sync-stat-card">
            <span class="sync-stat-num">{simpegSyncResult.skipped}</span>
            <span class="sync-stat-label">Dilewati</span>
          </div>
        </div>

        {#if simpegSyncResult.errors.length > 0}
          <div class="sync-error-log">
            <strong>Catatan / Error ({simpegSyncResult.errors.length}):</strong>
            <ul>
              {#each simpegSyncResult.errors as err}
                <li>{err}</li>
              {/each}
            </ul>
          </div>
        {/if}
      </div>
    {:else}
      <div class="simpeg-options-form">
        <div class="form-row">
          <div class="form-group">
            <label for="simpeg-page" class="input-label">Halaman API (Page):</label>
            <input
              id="simpeg-page"
              type="number"
              min="1"
              bind:value={simpegPage}
              disabled={isSyncingSimpeg}
              class="search-input-field full-width"
            />
          </div>
          <div class="form-group">
            <label for="simpeg-limit" class="input-label">Batas Pegawai per Batch (Limit):</label>
            <input
              id="simpeg-limit"
              type="number"
              min="1"
              max="200"
              bind:value={simpegLimit}
              disabled={isSyncingSimpeg}
              class="search-input-field full-width"
            />
          </div>
        </div>

        <div class="simpeg-rules-notice">
          <strong>Kebijakan Sinkronisasi:</strong>
          <ul>
            <li><strong>Upsert Aman:</strong> Pegawai yang sudah ada di database hanya akan diperbarui informasi jabatan dan unit kerjanya; riwayat ujian dan kata sandi akun tidak akan terganggu.</li>
            <li><strong>Pegawai Baru:</strong> Dibuatkan akun peserta dengan kata sandi default <em>18-digit NIP</em>.</li>
            <li><strong>Pemetaan Jenjang Otomatis:</strong> Eselon II (JPT Pratama), Eselon III (Administrator), Eselon IV (Pengawas), dan Jabatan Fungsional dipetakan otomatis ke standar PermenPANRB 38/2017.</li>
          </ul>
        </div>
      </div>
    {/if}
  </div>

  {#snippet footer()}
    <Button variant="secondary" onclick={() => (isSimpegModalOpen = false)} disabled={isSyncingSimpeg}>
      {simpegSyncResult ? "Tutup" : "Batal"}
    </Button>
    {#if !simpegSyncResult}
      <Button variant="gold" onclick={handleSyncSimpeg} isLoading={isSyncingSimpeg}>
        {isSyncingSimpeg ? "Menghubungi SIMPEG & Menyimpan..." : "Mulai Tarik Data SIMPEG"}
      </Button>
    {/if}
  {/snippet}
</Modal>

<style>
  .users-page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .header-action-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: var(--space-4);
  }

  .section-desc {
    font-size: var(--font-size-xs);
    color: var(--color-text-subtle);
    margin-top: 2px;
  }

  .filter-bar {
    display: flex;
    align-items: flex-end;
    gap: var(--space-4);
    padding: var(--space-4);
    background-color: var(--color-bg-subtle);
    border-radius: var(--radius-md);
    margin-bottom: var(--space-4);
    flex-wrap: wrap;
  }

  .filter-item {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .filter-label {
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold);
    color: var(--color-text-muted);
  }

  .search-item {
    flex: 1 1 240px;
  }

  .select-input, .search-input-field {
    height: 38px;
    padding: 0 var(--space-3);
    font-size: var(--font-size-xs);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
    background-color: var(--color-bg-surface);
    color: var(--color-text-main);
  }

  .search-input-field {
    width: 100%;
  }

  .table-container {
    overflow-x: auto;
  }

  .data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--font-size-sm);
  }

  .data-table th {
    padding: var(--space-3) var(--space-4);
    background-color: var(--color-bg-subtle);
    color: var(--color-text-muted);
    font-weight: var(--font-weight-semibold);
    font-size: var(--font-size-xs);
    border-bottom: 1px solid var(--color-border-default);
    text-align: left;
  }

  .data-table td {
    padding: var(--space-3) var(--space-4);
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .user-meta-cell, .job-cell {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .user-name {
    color: var(--color-brand-primary);
  }

  .user-nip, .user-email, .job-cell small {
    font-size: 11px;
    color: var(--color-text-subtle);
  }

  .modal-form {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .form-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-3);
  }

  .form-group {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .full-width {
    width: 100%;
  }

  .input-label {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--color-text-main);
  }

  .loading-state, .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
    padding: var(--space-10);
    color: var(--color-text-subtle);
  }

  .spinner {
    width: 20px;
    height: 20px;
    border: 2px solid var(--color-border-strong);
    border-top-color: var(--color-brand-primary);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .header-buttons {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    flex-wrap: wrap;
  }

  .simpeg-modal-content {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .simpeg-info-text {
    font-size: var(--font-size-sm);
    color: var(--color-text-muted);
    line-height: 1.5;
  }

  .simpeg-rules-notice {
    background-color: var(--color-bg-subtle);
    border: 1px solid var(--color-border-default);
    border-radius: var(--radius-md);
    padding: var(--space-3) var(--space-4);
    font-size: var(--font-size-xs);
    color: var(--color-text-muted);
  }

  .simpeg-rules-notice ul {
    margin-top: var(--space-2);
    margin-bottom: 0;
    padding-left: var(--space-4);
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .sync-result-box {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .sync-result-title {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-bold);
    color: var(--color-brand-primary);
    margin: 0;
  }

  .sync-stat-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--space-2);
  }

  .sync-stat-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: var(--space-3) var(--space-2);
    background-color: var(--color-bg-subtle);
    border: 1px solid var(--color-border-default);
    border-radius: var(--radius-md);
  }

  .sync-stat-card.stat-success {
    background-color: #ecfdf5;
    border-color: #a7f3d0;
  }

  .sync-stat-card.stat-success .sync-stat-num {
    color: #059669;
  }

  .sync-stat-card.stat-warning {
    background-color: #fffbeb;
    border-color: #fde68a;
  }

  .sync-stat-card.stat-warning .sync-stat-num {
    color: #d97706;
  }

  .sync-stat-num {
    font-size: var(--font-size-lg);
    font-weight: var(--font-weight-bold);
    color: var(--color-text-main);
  }

  .sync-stat-label {
    font-size: 11px;
    color: var(--color-text-subtle);
    margin-top: 2px;
  }

  .sync-error-log {
    background-color: #fef2f2;
    border: 1px solid #fecaca;
    border-radius: var(--radius-md);
    padding: var(--space-3);
    font-size: var(--font-size-xs);
    color: #b91c1c;
  }

  .sync-error-log ul {
    margin: var(--space-1) 0 0 0;
    padding-left: var(--space-4);
  }
</style>
