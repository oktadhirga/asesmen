<script lang="ts">
  import { onMount } from "svelte";
  import { ApiClient } from "../../../lib/api/client";
  import {
    Card,
    Badge,
    Button,
    Input,
    Modal,
    Alert,
  } from "../../../lib/components/ui";
  import {
    TUJUAN_ASESMEN_LABELS,
    JENIS_TES_LABELS,
    type AssessmentSession,
    type TujuanAsesmen,
    type JenisTes,
    type TestModule,
  } from "../../../lib/types";
  import {
    toWibDateTimeLocalInput,
    wibLocalInputToIso,
    formatWibDateTime,
  } from "../../../lib/utils/date";

  interface SubTestOption {
    jenis_tes: JenisTes;
    label: string;
    deskripsi: string;
    selected: boolean;
    durasi_menit: number;
    test_module_id?: number | null;
  }

  let sessions = $state<AssessmentSession[]>([]);
  let testModules = $state<TestModule[]>([]);
  let isLoading = $state(true);
  let isSubmitting = $state(false);
  let errorMessage = $state<string | null>(null);
  let successMessage = $state<string | null>(null);

  // Modal Buat Sesi Baru
  let isCreateModalOpen = $state(false);
  let newKodeSesi = $state("");
  let newJudul = $state("");
  let newDeskripsi = $state("");
  let newDurasiMenit = $state(90);
  let newWaktuMulai = $state("");
  let newWaktuSelesai = $state("");
  let newTargetJenjang = $state<string>("1");
  let newTujuanSelect = $state<string>("PEMETAAN_DALAM_JABATAN");
  let newTujuanCustom = $state<string>("");
  let newModeJpm = $state<"PROYEKSI" | "PENGISIAN_JABATAN">("PROYEKSI");
  let newSubTests = $state<SubTestOption[]>([]);
  let modalErrorMessage = $state<string | null>(null);

  // Modal Edit Sesi
  let isEditModalOpen = $state(false);
  let editingSession = $state<AssessmentSession | null>(null);
  let editJudul = $state("");
  let editDeskripsi = $state("");
  let editDurasiMenit = $state(90);
  let editWaktuMulai = $state("");
  let editWaktuSelesai = $state("");
  let editTargetJenjang = $state<string>("1");
  let editTujuanSelect = $state<string>("PEMETAAN_DALAM_JABATAN");
  let editTujuanCustom = $state<string>("");
  let editModeJpm = $state<"PROYEKSI" | "PENGISIAN_JABATAN">("PROYEKSI");
  let editModalErrorMessage = $state<string | null>(null);
  let isEditSubmitting = $state(false);

  async function loadSessions() {
    isLoading = true;
    errorMessage = null;

    try {
      const [res, modRes] = await Promise.all([
        ApiClient.get<AssessmentSession[]>("/sessions", { limit: 50 }),
        testModules.length === 0
          ? ApiClient.get<TestModule[]>("/test-modules")
          : Promise.resolve(null),
      ]);
      if (res.success && res.data) {
        sessions = res.data;
      } else {
        errorMessage = res.message || "Gagal memuat daftar sesi asesmen.";
      }
      if (modRes && modRes.success && modRes.data) {
        testModules = modRes.data;
      }
    } catch (err: any) {
      errorMessage = err.message || "Terjadi kesalahan saat memuat sesi.";
    } finally {
      isLoading = false;
    }
  }

  function openCreateModal() {
    const randomCode = `SESI-TRENGGALEK-${Math.floor(100 + Math.random() * 900)}`;
    newKodeSesi = randomCode;
    newJudul = "";
    newDeskripsi = "";
    newTargetJenjang = "1";
    newTujuanSelect = "PEMETAAN_DALAM_JABATAN";
    newTujuanCustom = "";

    const defaultMan =
      testModules.find(
        (m) => m.jenis_tes === "MANAJERIAL" && m.target_level === 1,
      ) || testModules.find((m) => m.jenis_tes === "MANAJERIAL");
    const defaultPot = testModules.find((m) => m.jenis_tes === "POTENSI");
    const defaultTek = testModules.find((m) => m.jenis_tes === "TEKNIS");

    newSubTests = [
      {
        jenis_tes: "MANAJERIAL",
        label: "Kompetensi Manajerial & Sosial Kultural",
        deskripsi: "SJT PermenPANRB No. 38 Tahun 2017 (Level 1 s.d. 5)",
        selected: true,
        durasi_menit: 60,
        test_module_id: defaultMan?.id || null,
      },
      {
        jenis_tes: "POTENSI",
        label: "Tes Potensi",
        deskripsi: "Uji Daya Nalar & Logika — Penormaan Stanine 1-9",
        selected: false,
        durasi_menit: 30,
        test_module_id: defaultPot?.id || null,
      },
      {
        jenis_tes: "TEKNIS",
        label: "Kompetensi Teknis",
        deskripsi: "Pemahaman Tugas Teknis — Kategori Predikat",
        selected: false,
        durasi_menit: 45,
        test_module_id: defaultTek?.id || null,
      },
    ];
    newDurasiMenit = 60;
    modalErrorMessage = null;

    const now = new Date();
    const twoHoursLater = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    newWaktuMulai = toWibDateTimeLocalInput(now);
    newWaktuSelesai = toWibDateTimeLocalInput(twoHoursLater);

    isCreateModalOpen = true;
  }

  async function handleCreateSession() {
    modalErrorMessage = null;
    if (!newKodeSesi.trim() || !newJudul.trim()) {
      modalErrorMessage = "Kode sesi dan judul sesi wajib diisi.";
      return;
    }

    if (!newWaktuMulai || !newWaktuSelesai) {
      modalErrorMessage = "Waktu mulai dan waktu selesai wajib diisi.";
      return;
    }

    const isoMulai = wibLocalInputToIso(newWaktuMulai);
    const isoSelesai = wibLocalInputToIso(newWaktuSelesai);
    if (new Date(isoSelesai) <= new Date(isoMulai)) {
      modalErrorMessage = "Waktu selesai harus lebih akhir dari waktu mulai.";
      return;
    }

    const finalTujuan =
      newTujuanSelect === "CUSTOM" ? newTujuanCustom.trim() : newTujuanSelect;
    if (!finalTujuan) {
      modalErrorMessage = "Tujuan asesmen wajib diisi.";
      return;
    }

    const selectedSubTests = newSubTests
      .filter((st) => st.selected)
      .map((st, idx) => ({
        jenis_tes: st.jenis_tes,
        test_module_id: st.test_module_id
          ? Number(st.test_module_id)
          : undefined,
        durasi_menit: Number(st.durasi_menit) || 30,
        urutan: idx + 1,
      }));

    if (selectedSubTests.length === 0) {
      modalErrorMessage =
        "Pilih minimal 1 jenis sub-tes yang akan diujikan dalam sesi ini.";
      return;
    }

    const calculatedDurasi = selectedSubTests.reduce(
      (acc, st) => acc + st.durasi_menit,
      0,
    );

    isSubmitting = true;

    try {
      const payload: any = {
        kode_sesi: newKodeSesi.trim(),
        judul: newJudul.trim(),
        durasi_menit: calculatedDurasi,
        waktu_mulai: isoMulai,
        waktu_selesai: isoSelesai,
        tujuan_asesmen: finalTujuan,
        mode_jpm: newModeJpm,
        sub_tests: selectedSubTests,
      };

      if (newDeskripsi.trim()) {
        payload.deskripsi = newDeskripsi.trim();
      }
      if (newTargetJenjang) {
        payload.target_jenjang = newTargetJenjang;
      }

      const res = await ApiClient.post<AssessmentSession>("/sessions", payload);

      if (res.success) {
        successMessage = `Sesi asesmen "${newJudul}" berhasil dibuat.`;
        isCreateModalOpen = false;
        await loadSessions();
      } else {
        modalErrorMessage = res.message || "Gagal membuat sesi baru.";
      }
    } catch (err: any) {
      modalErrorMessage = err.message || "Terjadi kesalahan saat membuat sesi.";
    } finally {
      isSubmitting = false;
    }
  }

  function openEditModal(session: AssessmentSession) {
    editingSession = session;
    editJudul = session.judul;
    editDeskripsi = session.deskripsi || "";
    editDurasiMenit = session.durasi_menit || 90;

    const standardGoals = [
      "PEMETAAN_DALAM_JABATAN",
      "PROYEKSI_JABATAN_LEBIH_TINGGI",
      "PENDALAMAN_SUKSESOR",
      "KENAIKAN_KELAS_JABATAN",
      "SELEKSI_MUTASI_ANTAR_INSTANSI",
    ];
    if (standardGoals.includes(session.tujuan_asesmen || "")) {
      editTujuanSelect = session.tujuan_asesmen || "PEMETAAN_DALAM_JABATAN";
      editTujuanCustom = "";
    } else {
      editTujuanSelect = "CUSTOM";
      editTujuanCustom = session.tujuan_asesmen || "";
    }
    editModeJpm = (session.mode_jpm as any) || "PROYEKSI";

    if (session.target_level) {
      editTargetJenjang = String(session.target_level);
    } else if (session.target_jenjang) {
      const map: Record<string, string> = {
        PELAKSANA: "1",
        JF_PEMULA: "1",
        PENGAWAS: "2",
        JF_AHLI_PERTAMA: "2",
        JF_TERAMPIL: "2",
        JF_MAHIR: "2",
        ADMINISTRATOR: "3",
        JF_AHLI_MUDA: "3",
        JF_PENYELIA: "3",
        JPT_PRATAMA: "4",
        JF_AHLI_MADYA: "4",
        JF_AHLI_UTAMA: "4",
        JPT_UTAMA: "5",
        JPT_MADYA: "5",
        JPT: "4",
      };
      editTargetJenjang = map[session.target_jenjang] || "1";
    } else {
      editTargetJenjang = "1";
    }

    editModalErrorMessage = null;

    if (session.waktu_mulai) {
      editWaktuMulai = toWibDateTimeLocalInput(session.waktu_mulai);
    }
    if (session.waktu_selesai) {
      editWaktuSelesai = toWibDateTimeLocalInput(session.waktu_selesai);
    }

    isEditModalOpen = true;
  }

  async function handleUpdateSession() {
    if (!editingSession) return;
    editModalErrorMessage = null;

    if (!editJudul.trim()) {
      editModalErrorMessage = "Judul sesi asesmen wajib diisi.";
      return;
    }

    if (!editWaktuMulai || !editWaktuSelesai) {
      editModalErrorMessage = "Waktu mulai dan waktu selesai wajib diisi.";
      return;
    }

    const isoMulai = wibLocalInputToIso(editWaktuMulai);
    const isoSelesai = wibLocalInputToIso(editWaktuSelesai);
    if (new Date(isoSelesai) <= new Date(isoMulai)) {
      editModalErrorMessage =
        "Waktu selesai harus lebih akhir dari waktu mulai.";
      return;
    }

    isEditSubmitting = true;

    try {
      const payload: any = {
        judul: editJudul.trim(),
        durasi_menit: Number(editDurasiMenit) || 60,
        waktu_mulai: isoMulai,
        waktu_selesai: isoSelesai,
        deskripsi: editDeskripsi.trim() || null,
      };

      if (editingSession.status === "DRAFT") {
        payload.target_jenjang = editTargetJenjang;
        payload.tujuan_asesmen =
          editTujuanSelect === "CUSTOM"
            ? editTujuanCustom.trim()
            : editTujuanSelect;
        payload.mode_jpm = editModeJpm;
      }

      const res = await ApiClient.put(
        `/sessions/${editingSession.id}`,
        payload,
      );

      if (res.success) {
        successMessage = `Sesi asesmen "${editJudul}" berhasil diperbarui.`;
        isEditModalOpen = false;
        await loadSessions();
      } else {
        editModalErrorMessage = res.message || "Gagal memperbarui sesi.";
      }
    } catch (err: any) {
      editModalErrorMessage =
        err.message || "Terjadi kesalahan saat memperbarui sesi.";
    } finally {
      isEditSubmitting = false;
    }
  }

  async function updateStatus(
    session: AssessmentSession,
    newStatus: "DRAFT" | "BERJALAN" | "SELESAI",
  ) {
    if (!confirm(`Ubah status sesi "${session.judul}" menjadi ${newStatus}?`))
      return;

    try {
      const res = await ApiClient.put(`/sessions/${session.id}`, {
        status: newStatus,
      });

      if (res.success) {
        successMessage = `Status sesi berhasil diubah menjadi ${newStatus}.`;
        await loadSessions();
      } else {
        errorMessage = res.message || "Gagal memperbarui status sesi.";
      }
    } catch (err: any) {
      errorMessage = err.message || "Gagal mengubah status sesi.";
    }
  }

  async function deleteSession(session: AssessmentSession) {
    if (
      !confirm(
        `Hapus sesi "${session.judul}"? Semua data peserta dan jawaban terkait akan dihapus secara permanen.`,
      )
    ) {
      return;
    }

    try {
      const res = await ApiClient.delete(`/sessions/${session.id}`);
      if (res.success) {
        successMessage = `Sesi "${session.judul}" berhasil dihapus.`;
        await loadSessions();
      } else {
        errorMessage = res.message || "Gagal menghapus sesi.";
      }
    } catch (err: any) {
      errorMessage = err.message || "Gagal menghapus sesi.";
    }
  }

  onMount(() => {
    loadSessions();
  });
</script>

<svelte:head>
  <title>Manajemen Sesi Asesmen — PENTA+ Trenggalek</title>
</svelte:head>

<div class="sessions-page">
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
          <h3>Daftar Sesi Ujian Asesmen ASN</h3>
          <p class="section-desc">
            Atur jadwal pelaksanaan ujian berbasis komputer (CBT) dan live
            proctoring
          </p>
        </div>
        <Button variant="gold" size="md" onclick={openCreateModal}>
          + Buat Sesi Asesmen Baru
        </Button>
      </div>
    {/snippet}

    {#if isLoading}
      <div class="loading-state">
        <span class="spinner" aria-hidden="true"></span>
        <span>Memuat data sesi asesmen...</span>
      </div>
    {:else if sessions.length === 0}
      <div class="empty-state">
        <p>Belum ada jadwal sesi asesmen.</p>
        <Button variant="gold" size="sm" onclick={openCreateModal}>
          Buat Sesi Pertama
        </Button>
      </div>
    {:else}
      <div class="table-container">
        <table class="data-table" aria-label="Daftar Sesi Asesmen">
          <thead>
            <tr>
              <th scope="col">Kode & Judul</th>
              <th scope="col">Waktu Pelaksanaan</th>
              <th scope="col">Durasi</th>
              <th scope="col">Status Siklus</th>
              <th scope="col">Peserta</th>
              <th scope="col">Aksi & Monitor</th>
            </tr>
          </thead>
          <tbody>
            {#each sessions as session}
              <tr>
                <td>
                  <div class="session-info">
                    <div class="code-token-row">
                      <span class="session-code">{session.kode_sesi}</span>
                      {#if session.token_sesi}
                        <span
                          class="session-token-pill"
                          title="Token Sesi Kolektif: {session.token_sesi}"
                        >
                          🔑 {session.token_sesi}
                        </span>
                      {/if}
                    </div>
                    <strong class="session-name">{session.judul}</strong>
                    {#if session.target_level || session.target_jenjang}
                      <span class="session-target-badge">
                        Level {session.target_level ||
                          (session.target_jenjang === "JPT" ||
                          session.target_jenjang === "JPT_PRATAMA"
                            ? 4
                            : session.target_jenjang === "ADMINISTRATOR"
                              ? 3
                              : session.target_jenjang === "PENGAWAS"
                                ? 2
                                : session.target_jenjang === "JPT_UTAMA"
                                  ? 5
                                  : 1)}
                      </span>
                    {/if}
                    {#if session.tujuan_asesmen}
                      <span class="session-tujuan-pill" title="Tujuan Asesmen">
                        🎯 {TUJUAN_ASESMEN_LABELS[session.tujuan_asesmen] ||
                          session.tujuan_asesmen}
                      </span>
                    {/if}
                    {#if session.sub_tests && session.sub_tests.length > 0}
                      <div class="sub-tests-tags">
                        {#each session.sub_tests as st}
                          <span
                            class="sub-test-tag"
                            title={JENIS_TES_LABELS[st.jenis_tes] ||
                              st.jenis_tes}
                          >
                            {st.urutan}. {st.jenis_tes === "MANAJERIAL"
                              ? "Manajerial & Soskul"
                              : st.jenis_tes === "POTENSI"
                                ? "Potensi"
                                : "Teknis"} ({st.durasi_menit}m)
                          </span>
                        {/each}
                      </div>
                    {/if}
                    {#if session.deskripsi}
                      <small class="session-desc-text"
                        >{session.deskripsi}</small
                      >
                    {/if}
                  </div>
                </td>
                <td>
                  <div class="time-range">
                    <span>Mulai: {formatWibDateTime(session.waktu_mulai)}</span>
                    <small
                      >Selesai: {formatWibDateTime(
                        session.waktu_selesai,
                      )}</small
                    >
                  </div>
                </td>
                <td>{session.durasi_menit} Menit</td>
                <td>
                  <div class="status-cell">
                    {#if session.status === "BERJALAN"}
                      <Badge variant="success" dot>BERJALAN</Badge>
                    {:else if session.status === "SELESAI"}
                      <Badge variant="default">SELESAI</Badge>
                    {:else}
                      <Badge variant="warning">DRAFT</Badge>
                    {/if}

                    <!-- Cycle Controls -->
                    <div class="cycle-buttons">
                      {#if session.status === "DRAFT"}
                        <button
                          type="button"
                          class="status-toggle-btn btn-start"
                          title="Mulai Sesi (Buka Akses Ujian)"
                          onclick={() => updateStatus(session, "BERJALAN")}
                        >
                          Mulai
                        </button>
                      {:else if session.status === "BERJALAN"}
                        <button
                          type="button"
                          class="status-toggle-btn btn-finish"
                          title="Selesaikan Sesi (Tutup Ujian)"
                          onclick={() => updateStatus(session, "SELESAI")}
                        >
                          Selesai
                        </button>
                      {/if}
                    </div>
                  </div>
                </td>
                <td>
                  <strong>{session.total_peserta || 0}</strong> Pegawai
                </td>
                <td>
                  <div class="actions-cell">
                    <Button
                      variant="primary"
                      size="sm"
                      onclick={() =>
                        (window.location.href = `/admin/sessions/${session.id}`)}
                      title="Lihat Daftar Peserta & Monitor Proctoring"
                    >
                      Proctoring &amp; Peserta
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onclick={() => openEditModal(session)}
                      title="Sunting Parameter Sesi Asesmen"
                    >
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onclick={() => deleteSession(session)}
                      disabled={session.status === "BERJALAN"}
                      title={session.status === "BERJALAN"
                        ? "Sesi sedang berjalan tidak dapat dihapus"
                        : "Hapus Sesi"}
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

<!-- Modal Tambah Sesi Baru -->
<Modal
  bind:isOpen={isCreateModalOpen}
  title="Buat Sesi Asesmen ASN Baru"
  size="md"
>
  <form
    onsubmit={(e) => {
      e.preventDefault();
      handleCreateSession();
    }}
    class="modal-form"
  >
    {#if modalErrorMessage}
      <Alert variant="error">
        {modalErrorMessage}
      </Alert>
    {/if}

    <Input
      label="Kode Sesi (Unik)"
      placeholder="Contoh: SESI-TRENGGALEK-01"
      required
      bind:value={newKodeSesi}
      disabled={isSubmitting}
      helperText="Kode identifikasi resmi jadwal sesi asesmen"
    />

    <Input
      label="Judul Sesi Asesmen"
      placeholder="Contoh: Uji Kompetensi Administrator & Pengawas 2026"
      required
      bind:value={newJudul}
      disabled={isSubmitting}
    />

    <div class="form-group">
      <label for="select-tujuan-asesmen" class="form-label">
        🎯 Tujuan Asesmen
      </label>
      <select
        id="select-tujuan-asesmen"
        class="form-select font-medium"
        bind:value={newTujuanSelect}
        disabled={isSubmitting}
      >
        <option value="PEMETAAN_DALAM_JABATAN">Pemetaan dalam jabatan</option>
        <option value="PROYEKSI_JABATAN_LEBIH_TINGGI"
          >Proyeksi pada jabatan yang lebih tinggi</option
        >
        <option value="PENDALAMAN_SUKSESOR">Pendalaman suksesor</option>
        <option value="KENAIKAN_KELAS_JABATAN">Kenaikan kelas jabatan</option>
        <option value="SELEKSI_MUTASI_ANTAR_INSTANSI"
          >Seleksi mutasi antar instansi</option
        >
        <option value="CUSTOM">✍️ Lainnya (Tulis Manual...)</option>
      </select>
    </div>

    {#if newTujuanSelect === "CUSTOM"}
      <Input
        label="Tujuan Asesmen Manual / Khusus"
        placeholder="Contoh: Evaluasi Penilaian Kinerja Khusus BKD 2026"
        required
        bind:value={newTujuanCustom}
        disabled={isSubmitting}
      />
    {/if}

    <div class="form-group">
      <label for="select-mode-jpm" class="form-label">
        📊 Kategori JPM (Job Person Match)
      </label>
      <select
        id="select-mode-jpm"
        class="form-select font-medium"
        bind:value={newModeJpm}
        disabled={isSubmitting}
      >
        <option value="PROYEKSI">Proyeksi (Optimal ≥90% · Cukup Optimal 78–&lt;90% · Kurang Optimal &lt;78%)</option>
        <option value="PENGISIAN_JABATAN">Pengisian Jabatan (MS ≥80% · MMS 68–&lt;80% · KMS &lt;68%)</option>
      </select>
    </div>

    <!-- Pilihan Sub-Tes Modular -->
    <div class="form-group sub-tests-config-section">
      <div class="section-title-row">
        <span class="form-label" style="margin: 0;"
          >📋 Jenis Tes &amp; Sub-Tes (Pilih Paket Soal)</span
        >
        <span class="total-duration-badge">
          Total Durasi: <strong
            >{newSubTests
              .filter((s) => s.selected)
              .reduce((a, b) => a + (Number(b.durasi_menit) || 0), 0)} Menit</strong
          >
        </span>
      </div>
      <div class="sub-tests-list">
        {#each newSubTests as st, idx}
          {@const availableModules = testModules.filter(
            (m) => m.jenis_tes === st.jenis_tes,
          )}
          <div class="sub-test-item {st.selected ? 'selected' : ''}">
            <div class="sub-test-check">
              <input
                type="checkbox"
                id={`subtest-check-${idx}`}
                bind:checked={st.selected}
                disabled={isSubmitting}
              />
              <label for={`subtest-check-${idx}`} class="sub-test-info-label">
                <span class="sub-test-name">{idx + 1}. {st.label}</span>
                <span class="sub-test-desc">{st.deskripsi}</span>
              </label>
            </div>
            {#if st.selected}
              <div class="sub-test-controls-row">
                {#if availableModules.length > 0}
                  <div class="sub-test-module-select">
                    <label
                      for={`subtest-mod-${idx}`}
                      class="duration-mini-label">Paket Modul:</label
                    >
                    <select
                      id={`subtest-mod-${idx}`}
                      class="form-select select-mini"
                      bind:value={st.test_module_id}
                      disabled={isSubmitting}
                    >
                      {#each availableModules as mod}
                        <option value={mod.id}>
                          {mod.nama}
                          {mod.target_level
                            ? `(Level ${mod.target_level})`
                            : ""}
                        </option>
                      {/each}
                    </select>
                  </div>
                {/if}

                <div class="sub-test-duration-input">
                  <label
                    for={`subtest-duration-${idx}`}
                    class="duration-mini-label">Durasi:</label
                  >
                  <input
                    type="number"
                    id={`subtest-duration-${idx}`}
                    min="5"
                    max="180"
                    class="duration-number-field"
                    bind:value={st.durasi_menit}
                    disabled={isSubmitting}
                  />
                  <span class="duration-unit">m</span>
                </div>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    </div>

    <div class="form-row">
      <div class="form-group">
        <label for="select-target-jenjang" class="form-label">
          Target Level Standar Jabatan
        </label>
        <select
          id="select-target-jenjang"
          class="form-select"
          bind:value={newTargetJenjang}
          disabled={isSubmitting}
        >
          <option value="1">Level 1</option>
          <option value="2">Level 2</option>
          <option value="3">Level 3</option>
          <option value="4">Level 4</option>
          <option value="5">Level 5</option>
        </select>
      </div>

      <div class="form-group">
        <span class="form-label">Total Durasi Ujian</span>
        <div class="total-duration-display">
          {newSubTests
            .filter((s) => s.selected)
            .reduce((a, b) => a + (Number(b.durasi_menit) || 0), 0)} Menit (Otomatis
          dari sub-tes)
        </div>
      </div>
    </div>

    <Input
      label="Deskripsi / Catatan Tambahan (Opsional)"
      placeholder="Keterangan ruangan, sasaran eselon, dsb"
      bind:value={newDeskripsi}
      disabled={isSubmitting}
    />

    <div class="form-row">
      <Input
        label="Waktu Mulai (WIB)"
        type="datetime-local"
        required
        bind:value={newWaktuMulai}
        disabled={isSubmitting}
      />

      <Input
        label="Waktu Selesai / Batas Akhir (WIB)"
        type="datetime-local"
        required
        bind:value={newWaktuSelesai}
        disabled={isSubmitting}
      />
    </div>
  </form>

  {#snippet footer()}
    <Button
      variant="secondary"
      onclick={() => (isCreateModalOpen = false)}
      disabled={isSubmitting}
    >
      Batal
    </Button>
    <Button
      variant="gold"
      onclick={handleCreateSession}
      isLoading={isSubmitting}
    >
      {isSubmitting ? "Menyimpan..." : "Simpan Sesi Baru"}
    </Button>
  {/snippet}
</Modal>

<!-- Modal Edit Sesi Asesmen -->
{#if isEditModalOpen && editingSession}
  <Modal
    bind:isOpen={isEditModalOpen}
    title={`Edit Sesi Asesmen: ${editingSession.kode_sesi}`}
    size="md"
  >
    <form
      onsubmit={(e) => {
        e.preventDefault();
        handleUpdateSession();
      }}
      class="modal-form"
    >
      {#if editModalErrorMessage}
        <Alert variant="error">{editModalErrorMessage}</Alert>
      {/if}

      {#if editingSession.status === "BERJALAN"}
        <Alert variant="warning">
          <strong>Perhatian:</strong> Sesi sedang berjalan. Kode sesi dan target
          jenjang dikunci demi menjaga validitas pengerjaan peserta yang sedang aktif.
        </Alert>
      {:else if editingSession.status === "SELESAI"}
        <Alert variant="info">
          Sesi ini telah selesai. Anda hanya dapat memperbarui judul arsip atau
          catatan deskripsi.
        </Alert>
      {/if}

      <Input
        label="Kode Sesi (Read-Only)"
        value={editingSession.kode_sesi}
        disabled
        helperText="Kode sesi unik tidak dapat diubah setelah dibuat"
      />

      {#if editingSession.token_sesi}
        <Input
          label="Token Sesi Ujian (Read-Only)"
          value={editingSession.token_sesi}
          disabled
          helperText="1 Token kolektif untuk seluruh peserta. Untuk mengganti token, gunakan fitur Refresh Token di menu Proctoring."
        />
      {/if}

      <Input
        label="Judul Sesi Asesmen"
        required
        bind:value={editJudul}
        disabled={isEditSubmitting}
      />

      <div class="form-group">
        <label for="select-edit-tujuan-asesmen" class="form-label"
          >🎯 Tujuan Asesmen</label
        >
        <select
          id="select-edit-tujuan-asesmen"
          class="form-select font-medium"
          bind:value={editTujuanSelect}
          disabled={isEditSubmitting || editingSession.status !== "DRAFT"}
        >
          <option value="PEMETAAN_DALAM_JABATAN"
            >1. Pemetaan dalam jabatan</option
          >
          <option value="PROYEKSI_JABATAN_LEBIH_TINGGI"
            >2. Proyeksi pada jabatan yang lebih tinggi</option
          >
          <option value="PENDALAMAN_SUKSESOR">3. Pendalaman suksesor</option>
          <option value="KENAIKAN_KELAS_JABATAN"
            >4. Kenaikan kelas jabatan</option
          >
          <option value="SELEKSI_MUTASI_ANTAR_INSTANSI"
            >5. Seleksi mutasi antar instansi</option
          >
          <option value="CUSTOM">✍️ Lainnya (Tulis Manual...)</option>
        </select>
      </div>

      {#if editTujuanSelect === "CUSTOM"}
        <Input
          label="Tujuan Asesmen Manual / Khusus"
          placeholder="Tuliskan tujuan asesmen kustom..."
          required
          bind:value={editTujuanCustom}
          disabled={isEditSubmitting || editingSession.status !== "DRAFT"}
        />
      {/if}

      <div class="form-group">
        <label for="select-edit-mode-jpm" class="form-label">
          📊 Kategori JPM (Job Person Match)
        </label>
        <select
          id="select-edit-mode-jpm"
          class="form-select font-medium"
          bind:value={editModeJpm}
          disabled={isEditSubmitting || editingSession.status !== "DRAFT"}
        >
          <option value="PROYEKSI">Proyeksi (Optimal / Cukup Optimal / Kurang Optimal)</option>
          <option value="PENGISIAN_JABATAN">Pengisian Jabatan (MS / MMS / KMS)</option>
        </select>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label for="select-edit-target-jenjang" class="form-label"
            >Target Level</label
          >
          <select
            id="select-edit-target-jenjang"
            class="form-select"
            bind:value={editTargetJenjang}
            disabled={isEditSubmitting || editingSession.status !== "DRAFT"}
          >
            <option value="1">Level 1</option>
            <option value="2">Level 2</option>
            <option value="3">Level 3</option>
            <option value="4">Level 4</option>
            <option value="5">Level 5</option>
          </select>
        </div>

        <Input
          label="Durasi Pengerjaan (Menit)"
          type="number"
          min="15"
          max="300"
          required
          bind:value={editDurasiMenit}
          disabled={isEditSubmitting || editingSession.status === "SELESAI"}
        />
      </div>

      <Input
        label="Deskripsi / Catatan Tambahan (Opsional)"
        placeholder="Keterangan ruangan, sasaran eselon, dsb"
        bind:value={editDeskripsi}
        disabled={isEditSubmitting}
      />

      <div class="form-row">
        <Input
          label="Waktu Mulai (WIB)"
          type="datetime-local"
          required
          bind:value={editWaktuMulai}
          disabled={isEditSubmitting || editingSession.status !== "DRAFT"}
        />

        <Input
          label="Waktu Selesai / Batas Akhir (WIB)"
          type="datetime-local"
          required
          bind:value={editWaktuSelesai}
          disabled={isEditSubmitting}
        />
      </div>
    </form>

    {#snippet footer()}
      <Button
        variant="secondary"
        onclick={() => (isEditModalOpen = false)}
        disabled={isEditSubmitting}
      >
        Batal
      </Button>
      <Button
        variant="gold"
        onclick={handleUpdateSession}
        isLoading={isEditSubmitting}
      >
        {isEditSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
      </Button>
    {/snippet}
  </Modal>
{/if}

<style>
  .sessions-page {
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

  .table-container {
    overflow-x: auto;
  }

  .data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--font-size-sm);
    text-align: left;
  }

  .data-table th {
    padding: var(--space-3) var(--space-4);
    background-color: var(--color-bg-subtle);
    color: var(--color-text-muted);
    font-weight: var(--font-weight-semibold);
    font-size: var(--font-size-xs);
    border-bottom: 1px solid var(--color-border-default);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .data-table td {
    padding: var(--space-3) var(--space-4);
    border-bottom: 1px solid var(--color-border-subtle);
    color: var(--color-text-main);
  }

  .session-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .session-code {
    font-size: 11px;
    font-family: var(--font-family-mono);
    color: var(--color-text-subtle);
  }

  .code-token-row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    flex-wrap: wrap;
  }

  .session-token-pill {
    font-size: 11px;
    font-family: var(--font-family-mono);
    font-weight: 700;
    color: #9254de;
    background: #f9f0ff;
    border: 1px solid #d3adf7;
    padding: 1px 6px;
    border-radius: var(--radius-sm);
  }

  .session-name {
    color: var(--color-brand-primary);
  }

  .session-target-badge {
    display: inline-flex;
    align-items: center;
    width: fit-content;
    font-size: 11px;
    font-weight: var(--font-weight-medium);
    padding: 1px 6px;
    border-radius: var(--radius-sm);
    background-color: var(--color-bg-subtle);
    color: var(--color-brand-primary);
    border: 1px solid var(--color-border-subtle);
  }

  .session-desc-text {
    color: var(--color-text-subtle);
    font-size: var(--font-size-xs);
  }

  .time-range {
    display: flex;
    flex-direction: column;
    font-size: var(--font-size-xs);
    line-height: 1.4;
  }

  .status-cell {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .cycle-buttons {
    display: flex;
    gap: 4px;
  }

  .status-toggle-btn {
    font-size: 10px;
    font-weight: 700;
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    border: none;
    cursor: pointer;
    transition: opacity var(--transition-fast);
  }

  .btn-start {
    background-color: var(--color-success);
    color: #ffffff;
  }
  .btn-finish {
    background-color: var(--color-brand-primary);
    color: #ffffff;
  }
  .status-toggle-btn:hover {
    opacity: 0.85;
  }

  .actions-cell {
    display: flex;
    align-items: center;
    gap: var(--space-2);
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

  .form-label {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-main);
  }

  .form-select {
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background-color: #ffffff;
    font-size: var(--font-size-sm);
    color: var(--color-text-main);
    outline: none;
    transition: border-color var(--transition-fast);
  }

  .form-select:focus {
    border-color: var(--color-brand-primary);
  }

  .spinner {
    width: 20px;
    height: 20px;
    border: 2px solid var(--color-border-strong);
    border-top-color: var(--color-brand-primary);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  .session-tujuan-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    font-weight: 600;
    color: var(--color-brand-primary);
    background: rgba(15, 61, 62, 0.08);
    padding: 2px 8px;
    border-radius: var(--radius-sm);
    margin-top: 4px;
    width: fit-content;
  }

  .sub-tests-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 4px;
  }

  .sub-test-tag {
    font-size: 10px;
    font-weight: 500;
    color: #4b5563;
    background: #f3f4f6;
    border: 1px solid #e5e7eb;
    padding: 1px 6px;
    border-radius: 4px;
  }

  .sub-tests-config-section {
    background: #f9fafb;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    padding: var(--space-3);
  }

  .section-title-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: var(--space-2);
  }

  .total-duration-badge {
    font-size: 12px;
    color: var(--color-brand-primary);
    background: rgba(212, 175, 55, 0.15);
    padding: 2px 8px;
    border-radius: 12px;
  }

  .total-duration-display {
    padding: var(--space-2) var(--space-3);
    border: 1px dashed var(--color-border);
    border-radius: var(--radius-md);
    background: #ffffff;
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-brand-primary);
  }

  .sub-tests-list {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .sub-test-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: #ffffff;
    transition: all var(--transition-fast);
  }

  .sub-test-item.selected {
    border-color: var(--color-brand-primary);
    background: #f0fdf4;
  }

  .sub-test-check {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
    cursor: pointer;
  }

  .sub-test-info-label {
    display: flex;
    flex-direction: column;
    cursor: pointer;
  }

  .sub-test-name {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-main);
  }

  .sub-test-desc {
    font-size: 11px;
    color: var(--color-text-muted);
  }

  .sub-test-controls-row {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    flex-wrap: wrap;
  }

  .sub-test-module-select {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .select-mini {
    height: 30px;
    padding: 2px 8px;
    font-size: 11px;
    border-radius: var(--radius-sm);
    max-width: 260px;
  }

  .sub-test-duration-input {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
  }

  .duration-mini-label {
    font-size: 11px;
    color: var(--color-text-muted);
  }

  .duration-number-field {
    width: 55px;
    padding: 3px 6px;
    font-size: 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    text-align: center;
  }

  .duration-unit {
    font-size: 11px;
    color: var(--color-text-muted);
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
