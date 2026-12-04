<script lang="ts">
  import { onMount } from "svelte";
  import { ApiClient } from "../../../lib/api/client";
  import {
    Button,
    Card,
    Badge,
    Alert,
    Modal,
  } from "../../../lib/components/ui";

  interface NormParams {
    ambang_indikator: number;
    ambang_total_tinggi: number;
    ambang_total_sedang: number;
    skor_dasar: number;
    kenaikan_skor: number;
    min_indikator_memenuhi: number;
    skor_maks_indikator: number;
    skor_min_indikator: number;
    jpm_proyeksi_optimal: number;
    jpm_proyeksi_cukup: number;
    jpm_pengisian_ms: number;
    jpm_pengisian_mms: number;
  }

  interface LevelOffset {
    level: number;
    offset_dasar: number;
    pengali: number;
  }

  let activeTab = $state<"params" | "library">("params");
  let libraryType = $state<"narasi_kb" | "gambaran" | "saran">("narasi_kb");
  let libraryLevel = $state<number>(1);
  let searchQuery = $state("");

  let isLoading = $state(true);
  let isSaving = $state(false);
  let errorMsg = $state<string | null>(null);
  let successMsg = $state<string | null>(null);

  let params = $state<NormParams>({
    ambang_indikator: 10,
    ambang_total_tinggi: 23,
    ambang_total_sedang: 16,
    skor_dasar: 0.2,
    kenaikan_skor: 0.2,
    min_indikator_memenuhi: 2,
    skor_maks_indikator: 12,
    skor_min_indikator: 3,
    jpm_proyeksi_optimal: 90,
    jpm_proyeksi_cukup: 78,
    jpm_pengisian_ms: 80,
    jpm_pengisian_mms: 68,
  });

  let levelOffsets = $state<LevelOffset[]>([
    { level: 1, offset_dasar: 0, pengali: 1 },
    { level: 2, offset_dasar: 1, pengali: 1 },
    { level: 3, offset_dasar: 2, pengali: 1 },
    { level: 4, offset_dasar: 3, pengali: 1 },
    { level: 5, offset_dasar: 4, pengali: 1 },
  ]);

  let libraryItems = $state<any[]>([]);
  let isLoadingLib = $state(false);

  // Modal Edit Library
  let isEditModalOpen = $state(false);
  let editingItem = $state<any>(null);
  let editForm = $state<Record<string, any>>({});

  async function loadConfig() {
    isLoading = true;
    errorMsg = null;
    try {
      const res = await ApiClient.get<{
        params: NormParams;
        levelOffsets: LevelOffset[];
      }>("/norm/config");
      if (res.success && res.data) {
        params = res.data.params;
        levelOffsets = res.data.levelOffsets;
      }
    } catch (err: any) {
      errorMsg = err.message || "Gagal memuat konfigurasi penormaan.";
    } finally {
      isLoading = false;
    }
  }

  async function loadLibraries() {
    isLoadingLib = true;
    errorMsg = null;
    try {
      const res = await ApiClient.get<any[]>(
        `/norm/libraries/${libraryType}?level=${libraryLevel}`
      );
      if (res.success && res.data) {
        libraryItems = res.data;
      } else {
        libraryItems = [];
      }
    } catch (err: any) {
      errorMsg = err.message || "Gagal memuat library laporan.";
    } finally {
      isLoadingLib = false;
    }
  }

  async function saveParameters(e: Event) {
    e.preventDefault();
    isSaving = true;
    errorMsg = null;
    successMsg = null;
    try {
      const res = await ApiClient.put("/norm/parameters", params);
      if (!res.success) throw new Error(res.message || "Gagal menyimpan.");
      successMsg = "Parameter penormaan berhasil diperbarui.";
    } catch (err: any) {
      errorMsg = err.message || "Gagal menyimpan parameter.";
    } finally {
      isSaving = false;
    }
  }

  async function saveLevelOffsets() {
    isSaving = true;
    errorMsg = null;
    successMsg = null;
    try {
      const res = await ApiClient.put("/norm/level-offsets", {
        offsets: levelOffsets,
      });
      if (!res.success) throw new Error(res.message || "Gagal menyimpan.");
      successMsg = "Aturan skor per level (1–5) berhasil diperbarui.";
    } catch (err: any) {
      errorMsg = err.message || "Gagal menyimpan aturan skor level.";
    } finally {
      isSaving = false;
    }
  }

  function openEditModal(item: any) {
    editingItem = item;
    if (libraryType === "narasi_kb") {
      editForm = {
        narasi: item.narasi || "",
        status_kompetensi: item.status_kompetensi || "Memenuhi",
      };
    } else if (libraryType === "gambaran") {
      editForm = {
        narasi: item.narasi || "",
      };
    } else {
      editForm = {
        saran_organisasi: item.saran_organisasi || "",
        saran_atasan: item.saran_atasan || "",
        saran_ybs: item.saran_ybs || "",
        tantangan_organisasi: item.tantangan_organisasi || "",
        tantangan_atasan: item.tantangan_atasan || "",
        tantangan_ybs: item.tantangan_ybs || "",
        jp: item.jp ?? "",
      };
    }
    isEditModalOpen = true;
  }

  async function saveLibraryItem(e: Event) {
    e.preventDefault();
    if (!editingItem) return;
    isSaving = true;
    errorMsg = null;
    successMsg = null;
    try {
      const payload = { ...editForm };
      if (libraryType === "saran") {
        payload.jp = payload.jp === "" || payload.jp === null ? null : Number(payload.jp);
      }
      const res = await ApiClient.put(
        `/norm/libraries/${libraryType}/${editingItem.id}`,
        payload
      );
      if (!res.success) throw new Error(res.message || "Gagal memperbarui.");
      isEditModalOpen = false;
      successMsg = "Library laporan berhasil diperbarui.";
      await loadLibraries();
    } catch (err: any) {
      errorMsg = err.message || "Gagal memperbarui item library.";
    } finally {
      isSaving = false;
    }
  }

  const filteredLibraryItems = $derived(
    libraryItems.filter((item) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return JSON.stringify(item).toLowerCase().includes(q);
    })
  );

  onMount(async () => {
    await loadConfig();
    await loadLibraries();
  });
</script>

<div class="norm-page">
  <div class="page-header">
    <div>
      <h1>Penormaan SJT &amp; Library Laporan</h1>
      <p class="subtitle">
        Kelola ambang batas Key Behavior, aturan skor Level 1–5, kategori JPM, dan library teks laporan.
      </p>
    </div>

    <div class="tab-switcher">
      <button
        type="button"
        class="tab-btn"
        class:active={activeTab === "params"}
        onclick={() => (activeTab = "params")}
      >
        Parameter &amp; Aturan Level
      </button>
      <button
        type="button"
        class="tab-btn"
        class:active={activeTab === "library"}
        onclick={() => (activeTab = "library")}
      >
        Library Narasi &amp; Saran
      </button>
    </div>
  </div>

  {#if errorMsg}
    <Alert variant="error">{errorMsg}</Alert>
  {/if}
  {#if successMsg}
    <Alert variant="success">{successMsg}</Alert>
  {/if}

  {#if activeTab === "params"}
    {#if isLoading}
      <Card><p>Memuat parameter penormaan...</p></Card>
    {:else}
      <div class="grid-two">
        <Card>
          <h2 class="section-title">1. Parameter Penormaan Key Behavior (SJT)</h2>
          <form onsubmit={saveParameters} class="form-grid">
            <div class="field">
              <label for="ambang_indikator">Ambang Indikator Memenuhi (skor ≥)</label>
              <input id="ambang_indikator" type="number" bind:value={params.ambang_indikator} required />
            </div>
            <div class="field">
              <label for="min_indikator_memenuhi">Min. Indikator Memenuhi (n ≥)</label>
              <input id="min_indikator_memenuhi" type="number" bind:value={params.min_indikator_memenuhi} required />
            </div>
            <div class="field">
              <label for="ambang_total_tinggi">Ambang Total Skor Tinggi (T=2, ≥)</label>
              <input id="ambang_total_tinggi" type="number" bind:value={params.ambang_total_tinggi} required />
            </div>
            <div class="field">
              <label for="ambang_total_sedang">Ambang Total Skor Sedang (T=1, ≥)</label>
              <input id="ambang_total_sedang" type="number" bind:value={params.ambang_total_sedang} required />
            </div>
            <div class="field">
              <label for="skor_dasar">Skor Dasar Kompetensi</label>
              <input id="skor_dasar" type="number" step="0.05" bind:value={params.skor_dasar} required />
            </div>
            <div class="field">
              <label for="kenaikan_skor">Kenaikan Skor per Tingkat</label>
              <input id="kenaikan_skor" type="number" step="0.05" bind:value={params.kenaikan_skor} required />
            </div>

            <div class="divider-full">
              <h3>Kategori Job Person Match (JPM %)</h3>
            </div>

            <div class="field">
              <label for="jpm_proyeksi_optimal">Proyeksi — Optimal (≥ %)</label>
              <input id="jpm_proyeksi_optimal" type="number" step="0.5" bind:value={params.jpm_proyeksi_optimal} required />
            </div>
            <div class="field">
              <label for="jpm_proyeksi_cukup">Proyeksi — Cukup Optimal (≥ %)</label>
              <input id="jpm_proyeksi_cukup" type="number" step="0.5" bind:value={params.jpm_proyeksi_cukup} required />
            </div>
            <div class="field">
              <label for="jpm_pengisian_ms">Pengisian Jabatan — MS (≥ %)</label>
              <input id="jpm_pengisian_ms" type="number" step="0.5" bind:value={params.jpm_pengisian_ms} required />
            </div>
            <div class="field">
              <label for="jpm_pengisian_mms">Pengisian Jabatan — MMS (≥ %)</label>
              <input id="jpm_pengisian_mms" type="number" step="0.5" bind:value={params.jpm_pengisian_mms} required />
            </div>

            <div class="actions-full">
              <Button type="submit" variant="primary" disabled={isSaving}>
                {isSaving ? "Menyimpan..." : "Simpan Parameter Penormaan"}
              </Button>
            </div>
          </form>
        </Card>

        <Card>
          <h2 class="section-title">2. Aturan Penskalaan Skor Per Level (1–5)</h2>
          <p class="helper-text">
            Rumus per level: <code>Skor = Offset Dasar + (Pengali × Skor Level 1)</code>.
            Default: <code>Offset = Level - 1</code>, <code>Pengali = 1.00</code>.
          </p>

          <table class="norm-table">
            <thead>
              <tr>
                <th>Level</th>
                <th>Offset Dasar</th>
                <th>Pengali</th>
                <th>Rentang Skor</th>
              </tr>
            </thead>
            <tbody>
              {#each levelOffsets as row}
                {@const minSkor = (Number(row.offset_dasar) + Number(row.pengali) * Number(params.skor_dasar)).toFixed(2)}
                {@const maxSkor = (Number(row.offset_dasar) + Number(row.pengali) * 1.0).toFixed(2)}
                <tr>
                  <td><Badge variant="info">Level {row.level}</Badge></td>
                  <td>
                    <input
                      type="number"
                      step="0.1"
                      class="compact-input"
                      bind:value={row.offset_dasar}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.1"
                      class="compact-input"
                      bind:value={row.pengali}
                    />
                  </td>
                  <td><code>{minSkor} – {maxSkor}</code></td>
                </tr>
              {/each}
            </tbody>
          </table>

          <div class="actions-full" style="margin-top: 1rem;">
            <Button type="button" variant="primary" onclick={saveLevelOffsets} disabled={isSaving}>
              {isSaving ? "Menyimpan..." : "Simpan Aturan Skor Level"}
            </Button>
          </div>
        </Card>
      </div>
    {/if}
  {:else}
    <Card>
      <div class="lib-toolbar">
        <div class="lib-subtabs">
          <button
            type="button"
            class="subtab-btn"
            class:active={libraryType === "narasi_kb"}
            onclick={() => {
              libraryType = "narasi_kb";
              loadLibraries();
            }}
          >
            LIB_NARASI_KB (Kombinasi)
          </button>
          <button
            type="button"
            class="subtab-btn"
            class:active={libraryType === "gambaran"}
            onclick={() => {
              libraryType = "gambaran";
              loadLibraries();
            }}
          >
            LIB_GAMBARAN (Klaster)
          </button>
          <button
            type="button"
            class="subtab-btn"
            class:active={libraryType === "saran"}
            onclick={() => {
              libraryType = "saran";
              loadLibraries();
            }}
          >
            LIB_SARAN (10/20/70%)
          </button>
        </div>

        <div class="lib-filters">
          <select
            bind:value={libraryLevel}
            onchange={() => loadLibraries()}
            class="filter-select"
          >
            {#each [1, 2, 3, 4, 5] as lvl}
              <option value={lvl}>Level {lvl}</option>
            {/each}
          </select>
          <input
            type="search"
            placeholder="Cari kunci atau teks..."
            bind:value={searchQuery}
            class="filter-search"
          />
        </div>
      </div>

      {#if isLoadingLib}
        <p>Memuat item library...</p>
      {:else if filteredLibraryItems.length === 0}
        <p class="helper-text">Belum ada data library untuk Level {libraryLevel}.</p>
      {:else}
        <div class="table-wrap">
          <table class="norm-table">
            <thead>
              <tr>
                {#if libraryType === "narasi_kb"}
                  <th>Kunci</th>
                  <th>Kombinasi</th>
                  <th>Status</th>
                  <th>Narasi</th>
                {:else if libraryType === "gambaran"}
                  <th>Kunci</th>
                  <th>Klaster</th>
                  <th>Kombinasi</th>
                  <th>Narasi</th>
                {:else}
                  <th>Kode KB</th>
                  <th>Organisasi (10%)</th>
                  <th>Atasan (20%)</th>
                  <th>Ybs. (70%)</th>
                {/if}
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {#each filteredLibraryItems as item}
                <tr>
                  {#if libraryType === "narasi_kb"}
                    <td><code>{item.kunci}</code></td>
                    <td>{item.kombinasi_kb}</td>
                    <td>
                      <Badge variant={item.status_kompetensi === "Memenuhi" ? "success" : "warning"}>
                        {item.status_kompetensi}
                      </Badge>
                    </td>
                    <td class="text-preview">{item.narasi}</td>
                  {:else if libraryType === "gambaran"}
                    <td><code>{item.kunci}</code></td>
                    <td>{item.klaster_nama}</td>
                    <td>{item.kombinasi}</td>
                    <td class="text-preview">{item.narasi}</td>
                  {:else}
                    <td><code>{item.kode_kb}</code></td>
                    <td class="text-preview">{item.saran_organisasi}</td>
                    <td class="text-preview">{item.saran_atasan}</td>
                    <td class="text-preview">{item.saran_ybs}</td>
                  {/if}
                  <td>
                    <Button size="sm" variant="outline" onclick={() => openEditModal(item)}>
                      Edit
                    </Button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </Card>
  {/if}
</div>

<Modal
  isOpen={isEditModalOpen}
  title="Edit Item Library Laporan"
  onClose={() => (isEditModalOpen = false)}
>
  <form onsubmit={saveLibraryItem} class="modal-form">
    {#if libraryType === "narasi_kb"}
      <div class="field">
        <label for="edit_status">Status Kompetensi</label>
        <select id="edit_status" bind:value={editForm.status_kompetensi}>
          <option value="Memenuhi">Memenuhi</option>
          <option value="Belum memenuhi">Belum memenuhi</option>
        </select>
      </div>
      <div class="field">
        <label for="edit_narasi">Narasi</label>
        <textarea id="edit_narasi" rows="5" bind:value={editForm.narasi} required></textarea>
      </div>
    {:else if libraryType === "gambaran"}
      <div class="field">
        <label for="edit_gambaran">Narasi Gambaran Umum</label>
        <textarea id="edit_gambaran" rows="5" bind:value={editForm.narasi} required></textarea>
      </div>
    {:else}
      <div class="field">
        <label for="s_org">Saran Organisasi (10%)</label>
        <textarea id="s_org" rows="2" bind:value={editForm.saran_organisasi} required></textarea>
      </div>
      <div class="field">
        <label for="s_ats">Saran Atasan Langsung (20%)</label>
        <textarea id="s_ats" rows="2" bind:value={editForm.saran_atasan} required></textarea>
      </div>
      <div class="field">
        <label for="s_ybs">Saran Ybs. (70%)</label>
        <textarea id="s_ybs" rows="2" bind:value={editForm.saran_ybs} required></textarea>
      </div>
      <div class="field">
        <label for="t_org">Tantangan Level Berikutnya — Organisasi</label>
        <textarea id="t_org" rows="2" bind:value={editForm.tantangan_organisasi}></textarea>
      </div>
      <div class="field">
        <label for="t_ats">Tantangan Level Berikutnya — Atasan</label>
        <textarea id="t_ats" rows="2" bind:value={editForm.tantangan_atasan}></textarea>
      </div>
      <div class="field">
        <label for="t_ybs">Tantangan Level Berikutnya — Ybs.</label>
        <textarea id="t_ybs" rows="2" bind:value={editForm.tantangan_ybs}></textarea>
      </div>
      <div class="field">
        <label for="edit_jp">JP (Jam Pelajaran, opsional)</label>
        <input id="edit_jp" type="number" bind:value={editForm.jp} />
      </div>
    {/if}

    <div class="modal-actions">
      <Button type="button" variant="outline" onclick={() => (isEditModalOpen = false)}>
        Batal
      </Button>
      <Button type="submit" variant="primary" disabled={isSaving}>
        {isSaving ? "Menyimpan..." : "Simpan Perubahan"}
      </Button>
    </div>
  </form>
</Modal>

<style>
  .norm-page {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
  }
  .page-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: var(--space-4);
    flex-wrap: wrap;
  }
  .page-header h1 {
    margin: 0;
    font-size: var(--font-size-2xl);
  }
  .subtitle {
    margin: var(--space-1) 0 0;
    color: var(--color-text-muted);
    font-size: var(--font-size-sm);
  }
  .tab-switcher {
    display: flex;
    gap: var(--space-2);
  }
  .tab-btn,
  .subtab-btn {
    padding: 0.5rem 1rem;
    border-radius: var(--radius-md);
    border: 1px solid var(--color-border-strong);
    background: var(--color-surface-elevated);
    color: var(--color-text-secondary);
    cursor: pointer;
    font-weight: 500;
  }
  .tab-btn.active,
  .subtab-btn.active {
    background: var(--color-brand-primary);
    color: #fff;
    border-color: var(--color-brand-primary);
  }
  .grid-two {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
    gap: var(--space-5);
  }
  .section-title {
    margin: 0 0 var(--space-3);
    font-size: var(--font-size-lg);
  }
  .form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .field label {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-secondary);
  }
  .field input,
  .field select,
  .field textarea,
  .compact-input,
  .filter-select,
  .filter-search {
    padding: 0.5rem 0.65rem;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: var(--color-surface-base);
    color: var(--color-text-primary);
    font-size: var(--font-size-sm);
  }
  .compact-input {
    width: 90px;
  }
  .divider-full {
    grid-column: 1 / -1;
    border-top: 1px solid var(--color-border-subtle);
    padding-top: var(--space-3);
    margin-top: var(--space-1);
  }
  .divider-full h3 {
    margin: 0;
    font-size: var(--font-size-base);
  }
  .actions-full {
    grid-column: 1 / -1;
    display: flex;
    justify-content: flex-end;
    margin-top: var(--space-2);
  }
  .helper-text {
    color: var(--color-text-muted);
    font-size: var(--font-size-xs);
    margin-bottom: var(--space-3);
  }
  .norm-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--font-size-sm);
  }
  .norm-table th,
  .norm-table td {
    padding: 0.6rem 0.75rem;
    border-bottom: 1px solid var(--color-border-subtle);
    text-align: left;
    vertical-align: top;
  }
  .text-preview {
    max-width: 340px;
    white-space: normal;
    line-height: 1.4;
  }
  .lib-toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-3);
    margin-bottom: var(--space-4);
  }
  .lib-subtabs,
  .lib-filters {
    display: flex;
    gap: var(--space-2);
    flex-wrap: wrap;
  }
  .table-wrap {
    overflow-x: auto;
  }
  .modal-form {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
  .modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }
</style>
