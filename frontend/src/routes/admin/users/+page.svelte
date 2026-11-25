<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { ApiClient } from "../../../lib/api/client";
  import {
    Card,
    Badge,
    Button,
    Input,
    Modal,
    Alert,
  } from "../../../lib/components/ui";
  import { auth } from "../../../lib/stores/auth.svelte";
  import {
    formatNamaGelar,
    type User,
    type Role,
    type JenjangJabatan,
    type MasterJabatan,
  } from "../../../lib/types";

  let users = $state<User[]>([]);
  let isLoading = $state(true);
  let isSubmitting = $state(false);
  let errorMessage = $state<string | null>(null);
  let successMessage = $state<string | null>(null);

  // Filters & Pagination
  let searchQuery = $state("");
  let filterRole = $state<string>("");
  let filterJenjang = $state<string>("");
  let filterUnitKerja = $state<string>("");
  let unitKerjaList = $state<{ id: string; nama: string }[]>([]);
  let currentPage = $state(1);
  let totalUsers = $state(0);
  const pageSize = 10;

  // Master 14 Jenjang Jabatan
  const DEFAULT_JENJANG_LIST: {
    kode: string;
    nama: string;
    kelompok: string;
  }[] = [
    // JPT
    {
      kode: "JPT_UTAMA",
      nama: "JPT Utama",
      kelompok: "Jabatan Pimpinan Tinggi",
    },
    {
      kode: "JPT_MADYA",
      nama: "JPT Madya",
      kelompok: "Jabatan Pimpinan Tinggi",
    },
    {
      kode: "JPT_PRATAMA",
      nama: "JPT Pratama",
      kelompok: "Jabatan Pimpinan Tinggi",
    },
    // Administrasi
    {
      kode: "ADMINISTRATOR",
      nama: "Jabatan Administrator",
      kelompok: "Jabatan Administrasi",
    },
    {
      kode: "PENGAWAS",
      nama: "Jabatan Pengawas",
      kelompok: "Jabatan Administrasi",
    },
    {
      kode: "PELAKSANA",
      nama: "Jabatan Pelaksana",
      kelompok: "Jabatan Administrasi",
    },
    // JF Keahlian
    {
      kode: "JF_AHLI_UTAMA",
      nama: "JF Ahli Utama",
      kelompok: "Jabatan Fungsional Keahlian",
    },
    {
      kode: "JF_AHLI_MADYA",
      nama: "JF Ahli Madya",
      kelompok: "Jabatan Fungsional Keahlian",
    },
    {
      kode: "JF_AHLI_MUDA",
      nama: "JF Ahli Muda",
      kelompok: "Jabatan Fungsional Keahlian",
    },
    {
      kode: "JF_AHLI_PERTAMA",
      nama: "JF Ahli Pertama",
      kelompok: "Jabatan Fungsional Keahlian",
    },
    // JF Keterampilan
    {
      kode: "JF_PENYELIA",
      nama: "JF Penyelia",
      kelompok: "Jabatan Fungsional Keterampilan",
    },
    {
      kode: "JF_MAHIR",
      nama: "JF Mahir",
      kelompok: "Jabatan Fungsional Keterampilan",
    },
    {
      kode: "JF_TERAMPIL",
      nama: "JF Terampil",
      kelompok: "Jabatan Fungsional Keterampilan",
    },
    {
      kode: "JF_PEMULA",
      nama: "JF Pemula",
      kelompok: "Jabatan Fungsional Keterampilan",
    },
  ];

  let jabatanList = $state<MasterJabatan[]>([]);

  // Modal Tambah Pegawai
  let isCreateModalOpen = $state(false);
  let newNip = $state("");
  let newNama = $state("");
  let newGelarDepan = $state("");
  let newGelarBelakang = $state("");
  let newEmail = $state("");
  let newPassword = $state("password123");
  let newRole = $state<Role>("PESERTA");
  let newJabatan = $state("");
  let newUnitKerja = $state("");
  let newInstansi = $state("Pemerintah Kabupaten Trenggalek");
  let newJenjang = $state<string>("PELAKSANA");

  // Modal Edit Pegawai & Ubah Role
  let isEditModalOpen = $state(false);
  let editUserId = $state<number | null>(null);
  let editNip = $state("");
  let editNama = $state("");
  let editGelarDepan = $state("");
  let editGelarBelakang = $state("");
  let editEmail = $state("");
  let editRole = $state<Role>("PESERTA");
  let editJabatan = $state("");
  let editUnitKerja = $state("");
  let editInstansi = $state("Pemerintah Kabupaten Trenggalek");
  let editJenjang = $state<string>("PELAKSANA");
  let editPassword = $state("");

  function openEditModal(user: User) {
    editUserId = user.id;
    editNip = user.nip;
    editNama = user.nama;
    editGelarDepan = user.gelar_depan || "";
    editGelarBelakang = user.gelar_belakang || "";
    editEmail = user.email || "";
    editRole = user.role;
    editJabatan = user.jabatan || "";
    editUnitKerja = user.unit_kerja || "";
    editInstansi = user.instansi || "Pemerintah Kabupaten Trenggalek";
    editJenjang = user.jenjang_jabatan || "PELAKSANA";
    editPassword = "";
    isEditModalOpen = true;
  }

  async function handleUpdateUser() {
    if (!editUserId) return;
    if (!editNama.trim()) {
      errorMessage = "Nama lengkap wajib diisi.";
      return;
    }

    isSubmitting = true;
    errorMessage = null;

    try {
      const payload: Record<string, any> = {
        nama: editNama.trim(),
        gelar_depan: editGelarDepan.trim() || null,
        gelar_belakang: editGelarBelakang.trim() || null,
        email: editEmail.trim() || null,
        role: editRole,
        jabatan: editJabatan.trim(),
        unit_kerja: editUnitKerja.trim(),
        instansi: editInstansi.trim(),
        jenjang_jabatan: editJenjang,
      };

      if (editPassword.trim()) {
        payload.password = editPassword.trim();
      }

      const res = await ApiClient.put<User>(`/users/${editUserId}`, payload);

      if (res.success && res.data) {
        successMessage = `Data pegawai ${formatNamaGelar(res.data)} (Role: ${res.data.role}) berhasil diperbarui.`;
        isEditModalOpen = false;
        await loadUsers();
      } else {
        errorMessage = res.message || "Gagal memperbarui data pegawai.";
      }
    } catch (err: any) {
      errorMessage =
        err.message || "Terjadi kesalahan saat memperbarui pegawai.";
    } finally {
      isSubmitting = false;
    }
  }

  // Modal Sinkronisasi SIMPEG BKPSDM Trenggalek (1-Klik Bertahap)
  let isSimpegModalOpen = $state(false);
  let isSyncingSimpeg = $state(false);
  let stopSyncRequested = $state(false);
  let totalAvailableSimpeg = $state(9778);
  let processedCount = $state(0);
  let insertedCount = $state(0);
  let updatedCount = $state(0);
  let skippedCount = $state(0);
  let currentBatchPage = $state(1);
  let syncErrors = $state<string[]>([]);
  let simpegError = $state<string | null>(null);
  let isSyncCompleted = $state(false);

  const BATCH_CHUNK_SIZE = 200;

  async function openSimpegModal() {
    isSimpegModalOpen = true;
    simpegError = null;
    isSyncCompleted = false;
    processedCount = 0;
    insertedCount = 0;
    updatedCount = 0;
    skippedCount = 0;
    syncErrors = [];

    // Cek status dan total data yang tersedia di SIMPEG
    try {
      const res = await ApiClient.get<{ total_available: number }>(
        "/simpeg/status",
      );
      if (res.success && res.data?.total_available) {
        totalAvailableSimpeg = res.data.total_available;
      }
    } catch {
      totalAvailableSimpeg = 9778;
    }
  }

  function handleStopSync() {
    stopSyncRequested = true;
  }

  async function startOneClickSync() {
    isSyncingSimpeg = true;
    stopSyncRequested = false;
    simpegError = null;
    isSyncCompleted = false;
    processedCount = 0;
    insertedCount = 0;
    updatedCount = 0;
    skippedCount = 0;
    syncErrors = [];
    currentBatchPage = 1;

    try {
      while (!stopSyncRequested && processedCount < totalAvailableSimpeg) {
        const res = await ApiClient.post<{
          total_fetched: number;
          inserted: number;
          updated: number;
          skipped: number;
          errors: string[];
          total_available?: number;
        }>("/simpeg/sync", {
          page: currentBatchPage,
          limit: BATCH_CHUNK_SIZE,
        });

        if (res.success && res.data) {
          if (res.data.total_available) {
            totalAvailableSimpeg = res.data.total_available;
          }

          const fetched = res.data.total_fetched || 0;
          if (fetched === 0) {
            break;
          }

          processedCount += fetched;
          insertedCount += res.data.inserted;
          updatedCount += res.data.updated;
          skippedCount += res.data.skipped;
          if (res.data.errors && res.data.errors.length > 0) {
            syncErrors = [...syncErrors, ...res.data.errors];
          }

          currentBatchPage++;

          if (fetched < BATCH_CHUNK_SIZE) {
            break;
          }
        } else {
          simpegError = res.message || "Gagal menarik batch data dari SIMPEG.";
          break;
        }
      }

      isSyncCompleted = true;
      successMessage = `Sinkronisasi SIMPEG selesai: ${insertedCount} pegawai baru ditambahkan, ${updatedCount} diperbarui.`;
      await loadUsers();
    } catch (err: any) {
      simpegError =
        err.message || "Terjadi kesalahan saat proses sinkronisasi SIMPEG.";
    } finally {
      isSyncingSimpeg = false;
      stopSyncRequested = false;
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

  async function loadUnitKerjaList() {
    try {
      const res = await ApiClient.get<{ id: string; nama: string }[]>(
        "/simpeg/unit-kerja",
        { limit: 1000 },
      );
      if (res.success && res.data) {
        unitKerjaList = res.data;
      }
    } catch {
      //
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
      if (filterUnitKerja) params.unit_kerja_id = filterUnitKerja;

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
      errorMessage =
        err.message || "Terjadi kesalahan saat memuat data pegawai.";
    } finally {
      isLoading = false;
    }
  }

  function openCreateModal() {
    newNip = "";
    newNama = "";
    newGelarDepan = "";
    newGelarBelakang = "";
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
      errorMessage = "NIP dan Nama pegawai wajib diisi.";
      return;
    }

    isSubmitting = true;
    errorMessage = null;

    try {
      const res = await ApiClient.post<User>("/users", {
        nip: newNip.trim(),
        nama: newNama.trim(),
        gelar_depan: newGelarDepan.trim() || null,
        gelar_belakang: newGelarBelakang.trim() || null,
        email: newEmail.trim() || null,
        password: newPassword.trim(),
        role: newRole,
        jabatan: newJabatan.trim(),
        unit_kerja: newUnitKerja.trim(),
        instansi: newInstansi.trim(),
        jenjang_jabatan: newJenjang,
      });

      if (res.success && res.data) {
        successMessage = `Pegawai "${formatNamaGelar(res.data)}" (NIP: ${newNip}) berhasil didaftarkan.`;
        isCreateModalOpen = false;
        await loadUsers();
      } else {
        errorMessage = res.message || "Gagal mendaftarkan pegawai.";
      }
    } catch (err: any) {
      errorMessage =
        err.message || "Terjadi kesalahan saat mendaftarkan pegawai.";
    } finally {
      isSubmitting = false;
    }
  }

  async function handleDeleteUser(user: User) {
    if (
      !confirm(`Hapus pegawai "${formatNamaGelar(user)}" (NIP: ${user.nip}) dari sistem?`)
    )
      return;

    try {
      const res = await ApiClient.delete(`/users/${user.id}`);
      if (res.success) {
        successMessage = `Akun ${formatNamaGelar(user)} berhasil dihapus.`;
        await loadUsers();
      } else {
        errorMessage = res.message || "Gagal menghapus pegawai.";
      }
    } catch (err: any) {
      errorMessage = err.message || "Gagal menghapus pegawai.";
    }
  }

  onMount(() => {
    const qUnit = page.url.searchParams.get("unit_kerja_id");
    if (qUnit) {
      filterUnitKerja = qUnit;
    }
    loadJabatanList();
    loadUnitKerjaList();
    loadUsers();
  });
</script>

<svelte:head>
  <title>Data Pegawai ASN — PENTA+ Trenggalek</title>
</svelte:head>

<div class="users-page">
  {#if successMessage}
    <Alert
      variant="success"
      dismissible
      onDismiss={() => (successMessage = null)}
    >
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
          <p class="section-desc">
            Pemerintah Kabupaten Trenggalek (Total: {totalUsers} Pegawai)
          </p>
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
        <label for="search-user" class="filter-label">Cari Nama atau NIP:</label
        >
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
        <select
          id="role-filter"
          bind:value={filterRole}
          onchange={loadUsers}
          class="select-input"
        >
          <option value="">Semua Role</option>
          <option value="PESERTA">Peserta ASN</option>
          <option value="ADMIN">Asesor / Admin</option>
        </select>
      </div>

      <div class="filter-item">
        <label for="jenjang-filter" class="filter-label">Jenjang Jabatan:</label
        >
        <select
          id="jenjang-filter"
          bind:value={filterJenjang}
          onchange={loadUsers}
          class="select-input"
        >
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

      <div class="filter-item unit-filter-item">
        <label for="unit-kerja-filter" class="filter-label">Unit Kerja:</label>
        <select
          id="unit-kerja-filter"
          bind:value={filterUnitKerja}
          onchange={loadUsers}
          class="select-input"
        >
          <option value="">Semua Unit Kerja ({unitKerjaList.length})</option>
          {#each unitKerjaList as uk}
            <option value={uk.id}>{uk.nama}</option>
          {/each}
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
                    <strong class="user-name">{formatNamaGelar(u)}</strong>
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
                  <Badge
                    variant={u.role === "ADMIN" ? "gold" : "info"}
                    size="sm"
                  >
                    {u.role}
                  </Badge>
                </td>
                <td>
                  <div class="row-actions">
                    <Button
                      variant="outline"
                      size="sm"
                      onclick={() => openEditModal(u)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onclick={() => handleDeleteUser(u)}
                      class="btn-delete"
                    >
                      Hapus
                    </Button>
                  </div>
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
  <form
    onsubmit={(e) => {
      e.preventDefault();
      handleCreateUser();
    }}
    class="modal-form"
  >
    <Input
      label="Nomor Induk Pegawai (NIP)"
      placeholder="Contoh: 199001012015011001"
      required
      bind:value={newNip}
      disabled={isSubmitting}
      helperText="18 digit angka NIP resmi"
    />

    <div class="form-row name-titles-row">
      <div style="flex: 1;">
        <Input
          label="Gelar Depan"
          placeholder="Drs., dr., Ir."
          bind:value={newGelarDepan}
          disabled={isSubmitting}
        />
      </div>
      <div style="flex: 2;">
        <Input
          label="Nama Pegawai (tanpa gelar)"
          placeholder="Contoh: Budi Santoso"
          required
          bind:value={newNama}
          disabled={isSubmitting}
        />
      </div>
      <div style="flex: 1;">
        <Input
          label="Gelar Belakang"
          placeholder="S.STP, M.Si, S.Kom."
          bind:value={newGelarBelakang}
          disabled={isSubmitting}
        />
      </div>
    </div>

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
        <select
          id="user-role"
          bind:value={newRole}
          class="select-input full-width"
        >
          <option value="PESERTA">Peserta Ujian ASN</option>
          <option value="ADMIN">Administrator / Asesor</option>
        </select>
      </div>

      <div class="form-group">
        <label for="user-jenjang" class="input-label"
          >Jenjang Jabatan ASN:</label
        >
        <select
          id="user-jenjang"
          bind:value={newJenjang}
          class="select-input full-width"
          disabled={isSubmitting}
        >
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
    <Button
      variant="secondary"
      onclick={() => (isCreateModalOpen = false)}
      disabled={isSubmitting}
    >
      Batal
    </Button>
    <Button variant="gold" onclick={handleCreateUser} isLoading={isSubmitting}>
      {isSubmitting ? "Menyimpan..." : "Simpan Pegawai"}
    </Button>
  {/snippet}
</Modal>

<!-- Modal Edit Pegawai ASN & Ubah Role -->
<Modal
  bind:isOpen={isEditModalOpen}
  title="Edit Pegawai & Ubah Hak Akses (Role)"
  size="md"
>
  <form
    onsubmit={(e) => {
      e.preventDefault();
      handleUpdateUser();
    }}
    class="modal-form"
  >
    <Input
      label="Nomor Induk Pegawai (NIP)"
      type="text"
      value={editNip}
      disabled
      helperText="NIP terikat dengan integritas data asesmen & SIMPEG"
    />

    <div class="form-row name-titles-row">
      <div style="flex: 1;">
        <Input
          label="Gelar Depan"
          placeholder="Drs., dr., Ir."
          bind:value={editGelarDepan}
          disabled={isSubmitting}
        />
      </div>
      <div style="flex: 2;">
        <Input
          label="Nama Pegawai (tanpa gelar)"
          type="text"
          required
          bind:value={editNama}
          disabled={isSubmitting}
        />
      </div>
      <div style="flex: 1;">
        <Input
          label="Gelar Belakang"
          placeholder="S.STP, M.Si, S.Kom."
          bind:value={editGelarBelakang}
          disabled={isSubmitting}
        />
      </div>
    </div>

    <div class="form-row">
      <Input
        label="Email Pegawai"
        type="email"
        bind:value={editEmail}
        disabled={isSubmitting}
      />

      <Input
        label="Kata Sandi Baru (Opsional)"
        type="text"
        bind:value={editPassword}
        disabled={isSubmitting}
        placeholder="Kosongkan jika sandi tetap"
        helperText="Isi hanya jika ingin mereset sandi"
      />
    </div>

    <div class="form-row">
      <div class="form-group">
        <label for="edit-user-role" class="input-label">Role Akses:</label>
        <select
          id="edit-user-role"
          bind:value={editRole}
          class="select-input full-width"
          disabled={isSubmitting || auth.user?.id === editUserId}
        >
          <option value="PESERTA">Peserta Ujian ASN</option>
          <option value="ADMIN">Administrator / Asesor</option>
        </select>
        {#if auth.user?.id === editUserId}
          <small class="helper-text-warning"
            >⚠️ Tidak dapat menurunkan role akun sendiri demi keamanan</small
          >
        {/if}
      </div>

      <div class="form-group">
        <label for="edit-user-jenjang" class="input-label"
          >Jenjang Jabatan ASN:</label
        >
        <select
          id="edit-user-jenjang"
          bind:value={editJenjang}
          class="select-input full-width"
          disabled={isSubmitting}
        >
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
      bind:value={editJabatan}
      disabled={isSubmitting}
    />

    <Input
      label="Unit Kerja (OPD)"
      placeholder="Contoh: Dinas Pendidikan Kabupaten Trenggalek"
      bind:value={editUnitKerja}
      disabled={isSubmitting}
    />
  </form>

  {#snippet footer()}
    <Button
      variant="secondary"
      onclick={() => (isEditModalOpen = false)}
      disabled={isSubmitting}
    >
      Batal
    </Button>
    <Button variant="gold" onclick={handleUpdateUser} isLoading={isSubmitting}>
      {isSubmitting ? "Menyimpan Perubahan..." : "Simpan Perubahan"}
    </Button>
  {/snippet}
</Modal>

<!-- Modal Sinkronisasi SIMPEG BKPSDM Trenggalek -->
<Modal
  isOpen={isSimpegModalOpen}
  title="Sinkronisasi Data Pegawai dari SIMPEG BKPSDM Trenggalek"
  onClose={() => (isSimpegModalOpen = false)}
>
  <div class="simpeg-modal-content">
    <p class="simpeg-info-text">
      Fitur ini akan menarik data pegawai dari API resmi SIMPEG BKPSDM Trenggalek (<code
        >https://bkdtrenggalek.net/api_tes/pegawai</code
      >) dan memetakan secara otomatis ke
      <strong>14 Jenjang Jabatan PermenPANRB No. 38 Tahun 2017</strong>.
    </p>

    {#if simpegError}
      <Alert variant="error" dismissible onDismiss={() => (simpegError = null)}>
        {simpegError}
      </Alert>
    {/if}

    <!-- Kartu Status Server SIMPEG -->
    <div class="simpeg-server-card">
      <div class="server-status-pill">
        <span class="status-dot-pulse"></span>
        <span>Server SIMPEG BKPSDM Trenggalek Terhubung</span>
      </div>
      <div class="server-meta-info">
        <div class="server-meta-item">
          <span class="meta-label">Total Data Tersedia:</span>
          <strong class="meta-value text-gold"
            >{totalAvailableSimpeg.toLocaleString()} Pegawai</strong
          >
        </div>
        <div class="server-meta-item">
          <span class="meta-label">Metode Sinkronisasi:</span>
          <span class="meta-value">1-Klik Bertahap (Chunking 100/batch)</span>
        </div>
      </div>
    </div>

    <!-- Tampilan Saat Sedang Sinkronisasi -->
    {#if isSyncingSimpeg}
      <div class="sync-active-box">
        <div class="progress-header">
          <div class="progress-title">
            <span class="spinner-small"></span>
            <strong>Menyinkronkan batch ke-{currentBatchPage}...</strong>
          </div>
          <span class="progress-pct"
            >{Math.min(
              100,
              Math.round((processedCount / totalAvailableSimpeg) * 100),
            )}%</span
          >
        </div>

        <div class="progress-track">
          <div
            class="progress-fill"
            style="width: {Math.max(
              2,
              Math.min(
                100,
                Math.round((processedCount / totalAvailableSimpeg) * 100),
              ),
            )}%"
          ></div>
        </div>

        <p class="progress-counter-text">
          Telah diproses <strong>{processedCount.toLocaleString()}</strong> dari
          <strong>{totalAvailableSimpeg.toLocaleString()}</strong> data pegawai
        </p>

        <div class="sync-stat-grid">
          <div class="sync-stat-card stat-success">
            <span class="sync-stat-num">+{insertedCount}</span>
            <span class="sync-stat-label">Pegawai Baru</span>
          </div>
          <div class="sync-stat-card stat-warning">
            <span class="sync-stat-num">{updatedCount}</span>
            <span class="sync-stat-label">Diperbarui</span>
          </div>
          <div class="sync-stat-card">
            <span class="sync-stat-num">{skippedCount}</span>
            <span class="sync-stat-label">Dilewati</span>
          </div>
        </div>
      </div>

      <!-- Tampilan Setelah Selesai -->
    {:else if isSyncCompleted}
      <div class="sync-result-box">
        <h4 class="sync-result-title">✅ Sinkronisasi Berhasil Selesai!</h4>
        <div class="sync-stat-grid">
          <div class="sync-stat-card">
            <span class="sync-stat-num">{processedCount.toLocaleString()}</span>
            <span class="sync-stat-label">Total Diproses</span>
          </div>
          <div class="sync-stat-card stat-success">
            <span class="sync-stat-num">+{insertedCount}</span>
            <span class="sync-stat-label">Pegawai Baru</span>
          </div>
          <div class="sync-stat-card stat-warning">
            <span class="sync-stat-num">{updatedCount}</span>
            <span class="sync-stat-label">Diperbarui</span>
          </div>
          <div class="sync-stat-card">
            <span class="sync-stat-num">{skippedCount}</span>
            <span class="sync-stat-label">Dilewati</span>
          </div>
        </div>

        {#if syncErrors.length > 0}
          <div class="sync-error-log">
            <strong>Catatan / Error ({syncErrors.length}):</strong>
            <ul>
              {#each syncErrors.slice(0, 5) as err}
                <li>{err}</li>
              {/each}
              {#if syncErrors.length > 5}
                <li>...dan {syncErrors.length - 5} catatan lainnya.</li>
              {/if}
            </ul>
          </div>
        {/if}
      </div>

      <!-- Tampilan Awal Sebelum Mulai -->
    {:else}
      <div class="simpeg-rules-notice">
        <strong>Ketentuan &amp; Keamanan Data:</strong>
        <ul>
          <li>
            <strong>1-Klik Otomatis:</strong> Sistem akan menarik dan memproses seluruh
            data pegawai secara berurutan di latar belakang tanpa perlu input teknis.
          </li>
          <li>
            <strong>Upsert Aman:</strong> Data pegawai yang sudah terdaftar
            hanya diperbarui jabatan &amp; unit kerjanya;
            <em>kata sandi dan riwayat ujian dijamin tidak akan terganggu</em>.
          </li>
          <li>
            <strong>Kata Sandi Baru:</strong> Pegawai baru dibuatkan akun role
            Peserta dengan kata sandi default berupa
            <em>18-digit NIP pegawai</em>.
          </li>
          <li>
            <strong>Auto-Mapping ASN:</strong> Eselon II (JPT Pratama), Eselon III
            (Administrator), Eselon IV (Pengawas), dan Jabatan Fungsional dipetakan
            otomatis ke standar PermenPANRB 38/2017.
          </li>
        </ul>
      </div>
    {/if}
  </div>

  {#snippet footer()}
    {#if isSyncingSimpeg}
      <Button variant="danger" onclick={handleStopSync}>
        ⏹️ Hentikan Proses Sinkronisasi
      </Button>
    {:else if isSyncCompleted}
      <Button variant="gold" onclick={() => (isSimpegModalOpen = false)}>
        Selesai &amp; Tutup
      </Button>
    {:else}
      <Button variant="secondary" onclick={() => (isSimpegModalOpen = false)}>
        Batal
      </Button>
      <Button variant="gold" onclick={startOneClickSync}>
        🚀 Mulai Sinkronisasi Otomatis Sekarang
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

  .select-input,
  .search-input-field {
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

  .user-meta-cell,
  .job-cell {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .user-name {
    color: var(--color-brand-primary);
  }

  .user-nip,
  .user-email,
  .job-cell small {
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

  .loading-state,
  .empty-state {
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
    to {
      transform: rotate(360deg);
    }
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
  .simpeg-server-card {
    background: linear-gradient(
      135deg,
      rgba(10, 37, 64, 0.04) 0%,
      rgba(201, 151, 56, 0.08) 100%
    );
    border: 1px solid var(--color-border-default);
    border-radius: var(--radius-md);
    padding: var(--space-4);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .server-status-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-semibold);
    color: #047857;
    background: #ecfdf5;
    border: 1px solid #a7f3d0;
    padding: 4px 10px;
    border-radius: 9999px;
    width: fit-content;
  }

  .status-dot-pulse {
    width: 8px;
    height: 8px;
    background-color: #10b981;
    border-radius: 50%;
    box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7);
    animation: pulse 1.5s infinite;
  }

  @keyframes pulse {
    0% {
      transform: scale(0.95);
      box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7);
    }
    70% {
      transform: scale(1);
      box-shadow: 0 0 0 6px rgba(16, 185, 129, 0);
    }
    100% {
      transform: scale(0.95);
      box-shadow: 0 0 0 0 rgba(16, 185, 129, 0);
    }
  }

  .server-meta-info {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-2);
    font-size: var(--font-size-xs);
  }

  .server-meta-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .meta-label {
    color: var(--color-text-subtle);
  }

  .meta-value {
    color: var(--color-text-main);
    font-size: var(--font-size-sm);
  }

  .text-gold {
    color: var(--color-brand-accent);
    font-size: var(--font-size-md);
    font-weight: var(--font-weight-bold);
  }

  .sync-active-box {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-default);
    border-radius: var(--radius-md);
  }

  .progress-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .progress-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--font-size-sm);
    color: var(--color-text-main);
  }

  .progress-pct {
    font-size: var(--font-size-lg);
    font-weight: var(--font-weight-bold);
    color: var(--color-brand-primary);
  }

  .progress-track {
    width: 100%;
    height: 10px;
    background-color: var(--color-border-strong);
    border-radius: 9999px;
    overflow: hidden;
  }

  .progress-fill {
    height: 100%;
    background: linear-gradient(90deg, #c99738 0%, #10b981 100%);
    border-radius: 9999px;
    transition: width 0.3s ease;
  }

  .progress-counter-text {
    font-size: var(--font-size-xs);
    color: var(--color-text-subtle);
    margin: 0;
  }

  .spinner-small {
    width: 14px;
    height: 14px;
    border: 2px solid var(--color-border-strong);
    border-top-color: var(--color-brand-primary);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  .row-actions {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .helper-text-warning {
    font-size: 11px;
    color: #b45309;
    margin-top: 4px;
    line-height: 1.3;
  }
</style>
