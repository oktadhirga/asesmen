<script lang="ts">
  import { onMount } from "svelte";
  import { ApiClient } from "../../../lib/api/client";
  import { Card, Badge, Button, Input, Modal, Alert } from "../../../lib/components/ui";
  import type { Question, Competency, TipeSoal, JenisTes } from "../../../lib/types";

  type TabCategory = "MANAJERIAL" | "POTENSI" | "TEKNIS";

  let activeTab = $state<TabCategory>("MANAJERIAL");
  let questions = $state<Question[]>([]);
  let competencies = $state<Competency[]>([]);
  let isLoading = $state(true);
  let isSubmitting = $state(false);
  let errorMessage = $state<string | null>(null);
  let successMessage = $state<string | null>(null);

  // Common pagination state
  let currentPage = $state(1);
  let pageSize = $state(5);
  let totalQuestions = $state(0);
  let totalPages = $state(1);
  let searchQuery = $state<string>("");

  // Filters for Tab Manajerial & Sosial Kultural
  let selectedManajerialJenis = $state<string>(""); // "" (Semua), "MANAJERIAL_L1", "MANAJERIAL_L2"
  let selectedCompetencyId = $state<string>("");
  let selectedTargetLevel = $state<string>("");

  // Filters for Tab Potensi
  let selectedPotensiTipeSoal = $state<string>(""); // "", "MULTIPLE_CHOICE", "FORCED_CHOICE", "LIKERT"
  let selectedKategoriPotensi = $state<string>("");

  // Filters for Tab Teknis
  let selectedRumpunTeknis = $state<string>("");

  // Create Modal state
  let isCreateModalOpen = $state(false);
  let createJenisTes = $state<JenisTes>("MANAJERIAL_L1");
  let createTipeSoal = $state<TipeSoal>("SJT");
  let createCompetencyId = $state<number>(1);
  let createTargetLevel = $state<number>(3);
  let createKategoriPotensi = $state<string>("Logika");
  let createRumpunTeknis = $state<string>("");
  let createKasus = $state<string>("");
  let createCorrectOption = $state<string>("A"); // for MULTIPLE_CHOICE
  let createOptions = $state<Array<{ label: string; teks: string; bobot: number; is_correct?: boolean }>>([
    { label: "A", teks: "", bobot: 4, is_correct: true },
    { label: "B", teks: "", bobot: 3, is_correct: false },
    { label: "C", teks: "", bobot: 2, is_correct: false },
    { label: "D", teks: "", bobot: 1, is_correct: false },
  ]);

  // Edit Modal state
  let isEditModalOpen = $state(false);
  let editingQuestion = $state<Question | null>(null);
  let editJenisTes = $state<JenisTes>("MANAJERIAL_L1");
  let editTipeSoal = $state<TipeSoal>("SJT");
  let editCompetencyId = $state<number>(1);
  let editTargetLevel = $state<number>(3);
  let editKategoriPotensi = $state<string>("");
  let editRumpunTeknis = $state<string>("");
  let editKasus = $state<string>("");
  let editCorrectOption = $state<string>("A");
  let editOptions = $state<Array<{ label: string; teks: string; bobot: number; is_correct?: boolean }>>([]);

  async function loadData(page: number = currentPage) {
    currentPage = page;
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

      if (activeTab === "MANAJERIAL") {
        if (selectedManajerialJenis) {
          params.jenis_tes = selectedManajerialJenis;
        } else {
          // If not selected, server defaults or we pass param
        }
        if (selectedCompetencyId) params.competency_id = selectedCompetencyId;
        if (selectedTargetLevel) params.target_level = selectedTargetLevel;
      } else if (activeTab === "POTENSI") {
        params.jenis_tes = "POTENSI";
        if (selectedPotensiTipeSoal) params.tipe_soal = selectedPotensiTipeSoal;
        if (selectedKategoriPotensi.trim()) params.kategori_potensi = selectedKategoriPotensi.trim();
      } else if (activeTab === "TEKNIS") {
        params.jenis_tes = "TEKNIS";
        if (selectedRumpunTeknis.trim()) params.rumpun_teknis = selectedRumpunTeknis.trim();
      }

      const [questionsRes, compRes] = await Promise.all([
        ApiClient.get<Question[]>("/questions", params),
        competencies.length === 0 ? ApiClient.get<Competency[]>("/competencies") : Promise.resolve(null),
      ]);

      if (questionsRes.success && questionsRes.data) {
        questions = questionsRes.data;
        if (questionsRes.pagination) {
          totalQuestions = questionsRes.pagination.total;
          totalPages = questionsRes.pagination.totalPages;
        } else {
          totalQuestions = questionsRes.data.length;
          totalPages = 1;
        }
      }

      if (compRes && compRes.success && compRes.data) {
        competencies = compRes.data;
        if (competencies.length > 0 && !createCompetencyId) {
          createCompetencyId = competencies[0]!.id;
        }
      }
    } catch (err: any) {
      errorMessage = err.message || "Gagal memuat bank soal.";
    } finally {
      isLoading = false;
    }
  }

  function handleTabChange(tab: TabCategory) {
    if (activeTab === tab) return;
    activeTab = tab;
    currentPage = 1;
    loadData(1);
  }

  function handleFilterChange() {
    currentPage = 1;
    loadData(1);
  }

  function goToPage(page: number) {
    if (page < 1 || page > totalPages || page === currentPage) return;
    loadData(page);
  }

  function setupOptionsForType(tipe: TipeSoal) {
    if (tipe === "SJT") {
      createOptions = [
        { label: "A", teks: "", bobot: 4 },
        { label: "B", teks: "", bobot: 3 },
        { label: "C", teks: "", bobot: 2 },
        { label: "D", teks: "", bobot: 1 },
      ];
    } else if (tipe === "FORCED_CHOICE") {
      createOptions = [
        { label: "A", teks: "", bobot: 1 },
        { label: "B", teks: "", bobot: 1 },
      ];
    } else if (tipe === "LIKERT") {
      createOptions = [
        { label: "A", teks: "Sangat Setuju", bobot: 5 },
        { label: "B", teks: "Setuju", bobot: 4 },
        { label: "C", teks: "Ragu-ragu", bobot: 3 },
        { label: "D", teks: "Tidak Setuju", bobot: 2 },
        { label: "E", teks: "Sangat Tidak Setuju", bobot: 1 },
      ];
    } else if (tipe === "MULTIPLE_CHOICE") {
      createCorrectOption = "A";
      createOptions = [
        { label: "A", teks: "", bobot: 1, is_correct: true },
        { label: "B", teks: "", bobot: 0, is_correct: false },
        { label: "C", teks: "", bobot: 0, is_correct: false },
        { label: "D", teks: "", bobot: 0, is_correct: false },
      ];
    }
  }

  function openCreateModal() {
    createKasus = "";
    if (activeTab === "MANAJERIAL") {
      createJenisTes = "MANAJERIAL_L1";
      createTipeSoal = "SJT";
      createTargetLevel = 3;
      if (competencies.length > 0) createCompetencyId = competencies[0]!.id;
      setupOptionsForType("SJT");
    } else if (activeTab === "POTENSI") {
      createJenisTes = "POTENSI";
      createTipeSoal = "MULTIPLE_CHOICE";
      createKategoriPotensi = "Logika";
      setupOptionsForType("MULTIPLE_CHOICE");
    } else if (activeTab === "TEKNIS") {
      createJenisTes = "TEKNIS";
      createTipeSoal = "MULTIPLE_CHOICE";
      createRumpunTeknis = "Teknologi Informasi";
      setupOptionsForType("MULTIPLE_CHOICE");
    }
    isCreateModalOpen = true;
  }

  async function handleCreateQuestion() {
    if (!createKasus.trim()) {
      errorMessage = "Deskripsi soal/skenario kasus wajib diisi.";
      return;
    }

    if (createOptions.some((o) => !o.teks.trim())) {
      errorMessage = "Seluruh opsi jawaban wajib diisi.";
      return;
    }

    if (createTipeSoal === "SJT") {
      const weights = createOptions.map((o) => Number(o.bobot));
      const uniqueWeights = new Set(weights);
      if (uniqueWeights.size !== 4 || weights.some((w) => w < 1 || w > 4)) {
        errorMessage = "Bobot nilai SJT harus mencakup angka 1, 2, 3, dan 4 tanpa duplikasi.";
        return;
      }
    } else if (createTipeSoal === "MULTIPLE_CHOICE") {
      createOptions.forEach((o) => {
        o.is_correct = o.label === createCorrectOption;
        o.bobot = o.is_correct ? 1 : 0;
      });
    }

    isSubmitting = true;
    errorMessage = null;

    try {
      const payload: Record<string, any> = {
        jenis_tes: createJenisTes,
        tipe_soal: createTipeSoal,
        skenario_kasus: createKasus.trim(),
        options: createOptions.map((o) => ({
          label: o.label,
          teks_opsi: o.teks.trim(),
          bobot_nilai: Number(o.bobot),
          is_correct: o.is_correct ?? false,
        })),
      };

      if (createJenisTes === "MANAJERIAL_L1" || createJenisTes === "MANAJERIAL_L2") {
        payload.competency_id = Number(createCompetencyId);
        payload.target_level = Number(createTargetLevel);
      } else if (createJenisTes === "POTENSI") {
        payload.kategori_potensi = createKategoriPotensi.trim();
      } else if (createJenisTes === "TEKNIS") {
        payload.rumpun_teknis = createRumpunTeknis.trim();
      }

      const res = await ApiClient.post<Question>("/questions", payload);

      if (res.success) {
        successMessage = "Butir soal berhasil ditambahkan ke bank soal.";
        isCreateModalOpen = false;
        await loadData();
      } else {
        errorMessage = res.message || "Gagal membuat butir soal.";
      }
    } catch (err: any) {
      errorMessage = err.message || "Terjadi kesalahan saat menambahkan butir soal.";
    } finally {
      isSubmitting = false;
    }
  }

  function openEditModal(q: Question) {
    editingQuestion = q;
    editJenisTes = (q.jenis_tes || "MANAJERIAL_L1") as JenisTes;
    editTipeSoal = (q.tipe_soal || "SJT") as TipeSoal;
    editCompetencyId = q.competency_id || 1;
    editTargetLevel = q.target_level || 3;
    editKategoriPotensi = q.kategori_potensi || "";
    editRumpunTeknis = q.rumpun_teknis || "";
    editKasus = q.skenario_kasus || q.kasus || "";

    const opts = q.options || [];
    editOptions = opts.map((o) => ({
      label: o.label,
      teks: o.teks_opsi,
      bobot: Number(o.bobot_nilai ?? o.bobot ?? 0),
      is_correct: o.is_correct ?? false,
    }));

    const correctOpt = editOptions.find((o) => o.is_correct);
    editCorrectOption = correctOpt ? correctOpt.label : "A";

    isEditModalOpen = true;
  }

  async function handleUpdateQuestion() {
    if (!editingQuestion) return;

    if (!editKasus.trim()) {
      errorMessage = "Deskripsi soal/skenario kasus wajib diisi.";
      return;
    }

    if (editOptions.some((o) => !o.teks.trim())) {
      errorMessage = "Seluruh opsi jawaban wajib diisi.";
      return;
    }

    if (editTipeSoal === "SJT") {
      const weights = editOptions.map((o) => Number(o.bobot));
      const uniqueWeights = new Set(weights);
      if (uniqueWeights.size !== 4 || weights.some((w) => w < 1 || w > 4)) {
        errorMessage = "Bobot nilai SJT harus mencakup angka 1, 2, 3, dan 4 tanpa duplikasi.";
        return;
      }
    } else if (editTipeSoal === "MULTIPLE_CHOICE") {
      editOptions.forEach((o) => {
        o.is_correct = o.label === editCorrectOption;
        o.bobot = o.is_correct ? 1 : 0;
      });
    }

    isSubmitting = true;
    errorMessage = null;

    try {
      const payload: Record<string, any> = {
        jenis_tes: editJenisTes,
        tipe_soal: editTipeSoal,
        skenario_kasus: editKasus.trim(),
        options: editOptions.map((o) => ({
          label: o.label,
          teks_opsi: o.teks.trim(),
          bobot_nilai: Number(o.bobot),
          is_correct: o.is_correct ?? false,
        })),
      };

      if (editJenisTes === "MANAJERIAL_L1" || editJenisTes === "MANAJERIAL_L2") {
        payload.competency_id = Number(editCompetencyId);
        payload.target_level = Number(editTargetLevel);
      } else if (editJenisTes === "POTENSI") {
        payload.kategori_potensi = editKategoriPotensi.trim();
      } else if (editJenisTes === "TEKNIS") {
        payload.rumpun_teknis = editRumpunTeknis.trim();
      }

      const res = await ApiClient.put<Question>(`/questions/${editingQuestion.id}`, payload);

      if (res.success) {
        successMessage = `Butir soal #${editingQuestion.id} berhasil diperbarui.`;
        isEditModalOpen = false;
        editingQuestion = null;
        await loadData();
      } else {
        errorMessage = res.message || "Gagal memperbarui butir soal.";
      }
    } catch (err: any) {
      errorMessage = err.message || "Terjadi kesalahan saat memperbarui butir soal.";
    } finally {
      isSubmitting = false;
    }
  }

  async function handleDeleteQuestion(q: Question) {
    if (!confirm(`Hapus butir soal #${q.id} beserta seluruh opsi jawabannya?`)) return;

    try {
      const res = await ApiClient.delete(`/questions/${q.id}`);
      if (res.success) {
        successMessage = `Butir soal #${q.id} berhasil dihapus.`;
        await loadData();
      } else {
        errorMessage = res.message || "Gagal menghapus butir soal.";
      }
    } catch (err: any) {
      errorMessage = err.message || "Gagal menghapus butir soal.";
    }
  }

  onMount(() => {
    loadData();
  });
</script>

<svelte:head>
  <title>Bank Soal Multi-Tes ASN — PENTA+ Trenggalek</title>
</svelte:head>

<div class="questions-page">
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

  <!-- Header Card with Nav Tabs -->
  <Card>
    {#snippet header()}
      <div class="header-action-bar">
        <div>
          <h3>Bank Soal &amp; Instrumen Asesmen ASN</h3>
          <p class="section-desc">Pusat Instrumen Uji Kompetensi Manajerial, Sosio Kultural, Potensi, dan Teknis</p>
        </div>
        <Button variant="gold" size="md" onclick={openCreateModal}>
          + Tambah Soal {activeTab === "MANAJERIAL" ? "Manajerial/Soskul" : activeTab === "POTENSI" ? "Potensi" : "Teknis"}
        </Button>
      </div>
    {/snippet}

    <!-- Tab Bar -->
    <div class="tabs-nav" role="tablist">
      <button
        type="button"
        role="tab"
        class="tab-btn"
        class:active={activeTab === "MANAJERIAL"}
        aria-selected={activeTab === "MANAJERIAL"}
        onclick={() => handleTabChange("MANAJERIAL")}
      >
        <span class="tab-icon">📋</span>
        <span>Manajerial &amp; Sosio Kultural</span>
      </button>

      <button
        type="button"
        role="tab"
        class="tab-btn"
        class:active={activeTab === "POTENSI"}
        aria-selected={activeTab === "POTENSI"}
        onclick={() => handleTabChange("POTENSI")}
      >
        <span class="tab-icon">🧠</span>
        <span>Tes Potensi</span>
      </button>

      <button
        type="button"
        role="tab"
        class="tab-btn"
        class:active={activeTab === "TEKNIS"}
        aria-selected={activeTab === "TEKNIS"}
        onclick={() => handleTabChange("TEKNIS")}
      >
        <span class="tab-icon">⚙️</span>
        <span>Kompetensi Teknis</span>
      </button>
    </div>

    <!-- Filter Bar Dynamic Per Tab -->
    <div class="filter-bar">
      {#if activeTab === "MANAJERIAL"}
        <div class="filter-item">
          <label for="manajerial-jenis-filter" class="filter-label">Level Modul:</label>
          <select id="manajerial-jenis-filter" bind:value={selectedManajerialJenis} onchange={handleFilterChange} class="select-input">
            <option value="">Semua Level (L1 &amp; L2)</option>
            <option value="MANAJERIAL_L1">Level 1 (Pelaksana / Pengawas)</option>
            <option value="MANAJERIAL_L2">Level 2 (Administrator / JF Ahli Madya)</option>
          </select>
        </div>

        <div class="filter-item">
          <label for="comp-filter" class="filter-label">9 Dimensi PermenPANRB:</label>
          <select id="comp-filter" bind:value={selectedCompetencyId} onchange={handleFilterChange} class="select-input">
            <option value="">Semua Dimensi</option>
            {#each competencies as c}
              <option value={c.id}>{c.kode} - {c.nama}</option>
            {/each}
          </select>
        </div>

        <div class="filter-item">
          <label for="level-filter" class="filter-label">Target Level:</label>
          <select id="level-filter" bind:value={selectedTargetLevel} onchange={handleFilterChange} class="select-input">
            <option value="">Semua Level (1-5)</option>
            <option value="1">Level 1</option>
            <option value="2">Level 2</option>
            <option value="3">Level 3</option>
            <option value="4">Level 4</option>
            <option value="5">Level 5</option>
          </select>
        </div>
      {:else if activeTab === "POTENSI"}
        <div class="filter-item">
          <label for="potensi-tipe-filter" class="filter-label">Format Soal Potensi:</label>
          <select id="potensi-tipe-filter" bind:value={selectedPotensiTipeSoal} onchange={handleFilterChange} class="select-input">
            <option value="">Semua Format</option>
            <option value="MULTIPLE_CHOICE">Pilihan Ganda (1 Kunci Benar)</option>
            <option value="FORCED_CHOICE">Forced Choice (A vs B)</option>
            <option value="LIKERT">Skala Likert Bertingkat</option>
          </select>
        </div>

        <div class="filter-item">
          <label for="potensi-kat-filter" class="filter-label">Sub-Kategori Potensi:</label>
          <input
            id="potensi-kat-filter"
            type="text"
            placeholder="Logika, Verbal, Gaya Kerja..."
            bind:value={selectedKategoriPotensi}
            oninput={handleFilterChange}
            class="select-input"
          />
        </div>
      {:else if activeTab === "TEKNIS"}
        <div class="filter-item">
          <label for="teknis-rumpun-filter" class="filter-label">Rumpun Jabatan Teknis:</label>
          <input
            id="teknis-rumpun-filter"
            type="text"
            placeholder="Teknologi Informasi, Keuangan..."
            bind:value={selectedRumpunTeknis}
            oninput={handleFilterChange}
            class="select-input"
          />
        </div>
      {/if}

      <div class="filter-item search-item">
        <label for="search-input" class="filter-label">Pencarian Teks Soal:</label>
        <input
          id="search-input"
          type="search"
          placeholder="Kata kunci kasus / pertanyaan..."
          bind:value={searchQuery}
          oninput={handleFilterChange}
          class="search-input-field"
        />
      </div>
    </div>

    <!-- Questions List Stack -->
    {#if isLoading}
      <div class="loading-state">
        <span class="spinner" aria-hidden="true"></span>
        <span>Memuat butir soal...</span>
      </div>
    {:else if questions.length === 0}
      <div class="empty-state">
        <p>Belum ada butir soal yang sesuai pada kategori ini.</p>
        <Button variant="gold" size="sm" onclick={openCreateModal}>
          + Buat Soal Sekarang
        </Button>
      </div>
    {:else}
      <div class="questions-stack">
        {#each questions as q, index}
          <div class="question-card">
            <div class="q-header">
              <div class="q-meta">
                <span class="q-number">#{(currentPage - 1) * pageSize + index + 1} (ID: {q.id})</span>

                {#if q.jenis_tes}
                  <Badge variant="info" size="sm">
                    {q.jenis_tes === "MANAJERIAL_L1" ? "Manajerial L1" : q.jenis_tes === "MANAJERIAL_L2" ? "Manajerial L2" : q.jenis_tes === "POTENSI" ? "Potensi" : "Teknis"}
                  </Badge>
                {/if}

                {#if q.tipe_soal}
                  <Badge variant="default" size="sm">
                    {q.tipe_soal === "SJT" ? "SJT" : q.tipe_soal === "MULTIPLE_CHOICE" ? "Pilihan Ganda" : q.tipe_soal === "FORCED_CHOICE" ? "Forced Choice" : "Likert"}
                  </Badge>
                {/if}

                {#if q.competency}
                  <Badge variant="gold" size="sm">
                    {q.competency.kode} · {q.competency.nama}
                  </Badge>
                {/if}

                {#if q.kategori_potensi}
                  <Badge variant="warning" size="sm">
                    Kategori: {q.kategori_potensi}
                  </Badge>
                {/if}

                {#if q.rumpun_teknis}
                  <Badge variant="warning" size="sm">
                    Rumpun: {q.rumpun_teknis}
                  </Badge>
                {/if}

                {#if q.target_level}
                  <Badge variant="default" size="sm">
                    Level {q.target_level}
                  </Badge>
                {/if}
              </div>

              <div class="q-actions">
                <Button variant="outline" size="sm" onclick={() => openEditModal(q)}>
                  Ubah
                </Button>
                <Button variant="ghost" size="sm" onclick={() => handleDeleteQuestion(q)} class="btn-delete">
                  Hapus
                </Button>
              </div>
            </div>

            <p class="q-kasus">{q.skenario_kasus || q.kasus}</p>

            <!-- Render Opsi Jawaban Sesuai Tipe Soal -->
            {#if q.tipe_soal === "FORCED_CHOICE"}
              <div class="forced-choice-grid">
                {#each q.options as opt}
                  <div class="fc-card">
                    <span class="fc-label">Pernyataan {opt.label}</span>
                    <p class="fc-text">{opt.teks_opsi}</p>
                  </div>
                {/each}
              </div>
            {:else if q.tipe_soal === "MULTIPLE_CHOICE"}
              <div class="options-grid">
                {#each q.options as opt}
                  <div class="option-item" class:opt-correct={opt.is_correct}>
                    <div class="opt-left">
                      <span class="opt-label" class:label-correct={opt.is_correct}>{opt.label}</span>
                      <span class="opt-text">{opt.teks_opsi}</span>
                    </div>
                    <div class="opt-right">
                      {#if opt.is_correct}
                        <span class="correct-badge">✓ Kunci Benar (1 Poin)</span>
                      {:else}
                        <span class="bobot-badge">0 Poin</span>
                      {/if}
                    </div>
                  </div>
                {/each}
              </div>
            {:else}
              <!-- SJT atau LIKERT -->
              <div class="options-grid">
                {#each q.options as opt}
                  {@const optBobot = opt.bobot_nilai ?? opt.bobot}
                  <div class="option-item" class:opt-best={optBobot === 4 || optBobot === 5}>
                    <div class="opt-left">
                      <span class="opt-label">{opt.label}</span>
                      <span class="opt-text">{opt.teks_opsi}</span>
                    </div>
                    <div class="opt-right">
                      <span class="bobot-badge" class:bobot-4={optBobot === 4 || optBobot === 5}>
                        Bobot: {optBobot}
                      </span>
                    </div>
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        {/each}
      </div>

      <!-- Pagination Controls -->
      {#if totalQuestions > 0}
        <div class="pagination-bar">
          <div class="pagination-info">
            Menampilkan <strong>{Math.min((currentPage - 1) * pageSize + 1, totalQuestions)}</strong> - <strong>{Math.min(currentPage * pageSize, totalQuestions)}</strong> dari <strong>{totalQuestions}</strong> butir soal
          </div>

          <div class="pagination-actions">
            <div class="page-size-selector">
              <label for="page-size-select" class="page-size-label">Per halaman:</label>
              <select
                id="page-size-select"
                bind:value={pageSize}
                onchange={() => { currentPage = 1; loadData(1); }}
                class="select-input select-page-size"
              >
                <option value={5}>5 butir</option>
                <option value={10}>10 butir</option>
                <option value={15}>15 butir</option>
                <option value={20}>20 butir</option>
              </select>
            </div>

            <div class="page-nav-buttons">
              <button
                type="button"
                class="page-nav-btn"
                onclick={() => goToPage(currentPage - 1)}
                disabled={currentPage <= 1 || isLoading}
                aria-label="Halaman sebelumnya"
              >
                ← Sebelumnya
              </button>

              {#each Array.from({ length: totalPages }, (_, i) => i + 1) as p}
                <button
                  type="button"
                  class="page-num-btn"
                  class:active={p === currentPage}
                  onclick={() => goToPage(p)}
                  disabled={isLoading}
                >
                  {p}
                </button>
              {/each}

              <button
                type="button"
                class="page-nav-btn"
                onclick={() => goToPage(currentPage + 1)}
                disabled={currentPage >= totalPages || isLoading}
                aria-label="Halaman selanjutnya"
              >
                Selanjutnya →
              </button>
            </div>
          </div>
        </div>
      {/if}
    {/if}
  </Card>
</div>

<!-- Modal Tambah Butir Soal Baru -->
<Modal
  bind:isOpen={isCreateModalOpen}
  title={`Tambah Butir Soal: ${activeTab === "MANAJERIAL" ? "Manajerial & Sosio Kultural" : activeTab === "POTENSI" ? "Tes Potensi" : "Kompetensi Teknis"}`}
  size="lg"
>
  <form onsubmit={(e) => { e.preventDefault(); handleCreateQuestion(); }} class="modal-form">
    {#if activeTab === "MANAJERIAL"}
      <div class="form-row">
        <div class="form-group">
          <label for="modal-create-jenis" class="input-label">Tingkat Level Modul:</label>
          <select id="modal-create-jenis" bind:value={createJenisTes} class="select-input full-width">
            <option value="MANAJERIAL_L1">Level 1 (Pelaksana / Pengawas)</option>
            <option value="MANAJERIAL_L2">Level 2 (Administrator / JF Ahli Madya)</option>
          </select>
        </div>

        <div class="form-group">
          <label for="modal-create-target" class="input-label">Target Level (1-5):</label>
          <select id="modal-create-target" bind:value={createTargetLevel} class="select-input full-width">
            <option value={1}>Level 1</option>
            <option value={2}>Level 2</option>
            <option value={3}>Level 3</option>
            <option value={4}>Level 4</option>
            <option value={5}>Level 5</option>
          </select>
        </div>
      </div>

      <div class="form-group">
        <label for="modal-create-comp" class="input-label">Dimensi Kompetensi PermenPANRB 38/2017:</label>
        <select id="modal-create-comp" bind:value={createCompetencyId} class="select-input full-width">
          {#each competencies as c}
            <option value={c.id}>[{c.kategori}] {c.kode} - {c.nama}</option>
          {/each}
        </select>
      </div>
    {:else if activeTab === "POTENSI"}
      <div class="form-row">
        <div class="form-group">
          <label for="modal-potensi-tipe" class="input-label">Tipe / Format Soal Potensi:</label>
          <select
            id="modal-potensi-tipe"
            bind:value={createTipeSoal}
            onchange={() => setupOptionsForType(createTipeSoal)}
            class="select-input full-width"
          >
            <option value="MULTIPLE_CHOICE">Pilihan Ganda (1 Kunci Jawaban Benar)</option>
            <option value="FORCED_CHOICE">Forced Choice (Pilihan A vs B Kepribadian)</option>
            <option value="LIKERT">Skala Likert (Tingkat Persetujuan)</option>
          </select>
        </div>

        <div class="form-group">
          <label for="modal-potensi-kat" class="input-label">Sub-Kategori Potensi:</label>
          <input
            id="modal-potensi-kat"
            type="text"
            placeholder="Contoh: Logika, Verbal, Gaya Kerja..."
            bind:value={createKategoriPotensi}
            class="builder-input"
            required
          />
        </div>
      </div>
    {:else if activeTab === "TEKNIS"}
      <div class="form-group">
        <label for="modal-teknis-rumpun" class="input-label">Rumpun Jabatan / Keahlian Teknis:</label>
        <input
          id="modal-teknis-rumpun"
          type="text"
          placeholder="Contoh: Teknologi Informasi, Keuangan Daerah, Pengadaan Barang/Jasa..."
          bind:value={createRumpunTeknis}
          class="builder-input"
          required
        />
      </div>
    {/if}

    <div class="form-group">
      <label for="modal-create-kasus" class="input-label">Pertanyaan / Skenario Soal:</label>
      <textarea
        id="modal-create-kasus"
        rows="4"
        placeholder="Tuliskan teks instruksi, skenario kasus, atau pertanyaan secara lengkap..."
        bind:value={createKasus}
        class="textarea-input"
        required
      ></textarea>
    </div>

    <!-- Opsi Builder Dinamis -->
    <div class="options-builder">
      <div class="builder-header">
        <span class="builder-title">
          {#if createTipeSoal === "SJT"}
            Pilihan Respon &amp; Bobot Nilai (Wajib Unik 1, 2, 3, dan 4):
          {:else if createTipeSoal === "MULTIPLE_CHOICE"}
            Pilihan Respon (Pilih Radio Button untuk Menentukan Kunci Jawaban Benar):
          {:else if createTipeSoal === "FORCED_CHOICE"}
            Dua Opsi Pilihan (A vs B):
          {:else}
            Skala Likert Berbobot:
          {/if}
        </span>
      </div>

      {#each createOptions as opt, idx}
        <div class="option-builder-row">
          {#if createTipeSoal === "MULTIPLE_CHOICE"}
            <input
              type="radio"
              name="create-correct-opt"
              value={opt.label}
              checked={createCorrectOption === opt.label}
              onchange={() => (createCorrectOption = opt.label)}
              title="Tandai sebagai kunci jawaban benar"
              class="correct-radio"
            />
          {/if}

          <span class="builder-label">Opsi {opt.label}</span>
          <input
            type="text"
            placeholder={`Teks pilihan respons ${opt.label}...`}
            bind:value={opt.teks}
            class="builder-input"
            required
          />

          {#if createTipeSoal === "SJT"}
            <select bind:value={opt.bobot} class="builder-bobot">
              <option value={4}>Bobot 4 (Paling Efektif)</option>
              <option value={3}>Bobot 3</option>
              <option value={2}>Bobot 2</option>
              <option value={1}>Bobot 1 (Kurang Efektif)</option>
            </select>
          {:else if createTipeSoal === "LIKERT"}
            <input
              type="number"
              min="1"
              max="10"
              bind:value={opt.bobot}
              class="builder-bobot-num"
              title="Nilai poin skala"
            />
          {/if}
        </div>
      {/each}
    </div>
  </form>

  {#snippet footer()}
    <Button variant="secondary" onclick={() => (isCreateModalOpen = false)} disabled={isSubmitting}>
      Batal
    </Button>
    <Button variant="gold" onclick={handleCreateQuestion} isLoading={isSubmitting}>
      {isSubmitting ? "Menyimpan..." : "Simpan Butir Soal"}
    </Button>
  {/snippet}
</Modal>

<!-- Modal Edit Butir Soal -->
<Modal
  bind:isOpen={isEditModalOpen}
  title={`Ubah Butir Soal #${editingQuestion?.id || ""}`}
  size="lg"
>
  <form onsubmit={(e) => { e.preventDefault(); handleUpdateQuestion(); }} class="modal-form">
    {#if editJenisTes === "MANAJERIAL_L1" || editJenisTes === "MANAJERIAL_L2"}
      <div class="form-row">
        <div class="form-group">
          <label for="edit-modal-jenis" class="input-label">Tingkat Level Modul:</label>
          <select id="edit-modal-jenis" bind:value={editJenisTes} class="select-input full-width">
            <option value="MANAJERIAL_L1">Level 1 (Pelaksana / Pengawas)</option>
            <option value="MANAJERIAL_L2">Level 2 (Administrator / JF Ahli Madya)</option>
          </select>
        </div>

        <div class="form-group">
          <label for="edit-modal-target" class="input-label">Target Level (1-5):</label>
          <select id="edit-modal-target" bind:value={editTargetLevel} class="select-input full-width">
            <option value={1}>Level 1</option>
            <option value={2}>Level 2</option>
            <option value={3}>Level 3</option>
            <option value={4}>Level 4</option>
            <option value={5}>Level 5</option>
          </select>
        </div>
      </div>

      <div class="form-group">
        <label for="edit-modal-comp" class="input-label">Dimensi Kompetensi PermenPANRB 38/2017:</label>
        <select id="edit-modal-comp" bind:value={editCompetencyId} class="select-input full-width">
          {#each competencies as c}
            <option value={c.id}>[{c.kategori}] {c.kode} - {c.nama}</option>
          {/each}
        </select>
      </div>
    {:else if editJenisTes === "POTENSI"}
      <div class="form-group">
        <label for="edit-modal-potensi-kat" class="input-label">Sub-Kategori Potensi:</label>
        <input
          id="edit-modal-potensi-kat"
          type="text"
          placeholder="Logika, Verbal, dll."
          bind:value={editKategoriPotensi}
          class="builder-input"
          required
        />
      </div>
    {:else if editJenisTes === "TEKNIS"}
      <div class="form-group">
        <label for="edit-modal-teknis-rumpun" class="input-label">Rumpun Jabatan / Keahlian Teknis:</label>
        <input
          id="edit-modal-teknis-rumpun"
          type="text"
          bind:value={editRumpunTeknis}
          class="builder-input"
          required
        />
      </div>
    {/if}

    <div class="form-group">
      <label for="edit-modal-kasus" class="input-label">Pertanyaan / Skenario Soal:</label>
      <textarea
        id="edit-modal-kasus"
        rows="4"
        bind:value={editKasus}
        class="textarea-input"
        required
      ></textarea>
    </div>

    <!-- Edit Opsi Builder -->
    <div class="options-builder">
      <div class="builder-header">
        <span class="builder-title">Pilihan Respon &amp; Bobot:</span>
      </div>

      {#each editOptions as opt}
        <div class="option-builder-row">
          {#if editTipeSoal === "MULTIPLE_CHOICE"}
            <input
              type="radio"
              name="edit-correct-opt"
              value={opt.label}
              checked={editCorrectOption === opt.label}
              onchange={() => (editCorrectOption = opt.label)}
              title="Tandai sebagai kunci jawaban benar"
              class="correct-radio"
            />
          {/if}

          <span class="builder-label">Opsi {opt.label}</span>
          <input
            type="text"
            bind:value={opt.teks}
            class="builder-input"
            required
          />

          {#if editTipeSoal === "SJT"}
            <select bind:value={opt.bobot} class="builder-bobot">
              <option value={4}>Bobot 4</option>
              <option value={3}>Bobot 3</option>
              <option value={2}>Bobot 2</option>
              <option value={1}>Bobot 1</option>
            </select>
          {:else if editTipeSoal === "LIKERT"}
            <input
              type="number"
              min="1"
              max="10"
              bind:value={opt.bobot}
              class="builder-bobot-num"
            />
          {/if}
        </div>
      {/each}
    </div>
  </form>

  {#snippet footer()}
    <Button variant="secondary" onclick={() => (isEditModalOpen = false)} disabled={isSubmitting}>
      Batal
    </Button>
    <Button variant="gold" onclick={handleUpdateQuestion} isLoading={isSubmitting}>
      {isSubmitting ? "Menyimpan..." : "Simpan Perubahan"}
    </Button>
  {/snippet}
</Modal>

<style>
  .questions-page {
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

  /* Nav Tabs */
  .tabs-nav {
    display: flex;
    gap: var(--space-2);
    border-bottom: 2px solid var(--color-border-default);
    margin-bottom: var(--space-4);
    padding-bottom: 2px;
  }

  .tab-btn {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-4);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--color-text-muted);
    background: transparent;
    border: none;
    border-bottom: 3px solid transparent;
    cursor: pointer;
    transition: all var(--transition-fast);
  }

  .tab-btn:hover {
    color: var(--color-brand-primary);
    background-color: var(--color-bg-subtle);
    border-radius: var(--radius-sm) var(--radius-sm) 0 0;
  }

  .tab-btn.active {
    color: var(--color-brand-primary);
    border-bottom-color: var(--color-brand-accent);
    font-weight: var(--font-weight-bold);
  }

  .tab-icon {
    font-size: 16px;
  }

  /* Filter Bar */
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

  .select-input, .search-input-field {
    height: 38px;
    padding: 0 var(--space-3);
    font-size: var(--font-size-xs);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
    background-color: var(--color-bg-surface);
    color: var(--color-text-main);
  }

  .search-item {
    flex: 1 1 240px;
  }

  .search-input-field {
    width: 100%;
  }

  /* Question Cards */
  .questions-stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .question-card {
    padding: var(--space-4);
    border: 1px solid var(--color-border-default);
    border-radius: var(--radius-md);
    background-color: var(--color-bg-surface);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    transition: all var(--transition-fast);
  }

  .question-card:hover {
    border-color: var(--color-brand-accent-light);
    box-shadow: var(--shadow-sm);
  }

  .q-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    flex-wrap: wrap;
  }

  .q-meta {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    flex-wrap: wrap;
  }

  .q-number {
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-bold);
    color: var(--color-brand-primary);
  }

  .q-actions {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .q-kasus {
    font-size: var(--font-size-sm);
    color: var(--color-text-main);
    line-height: 1.6;
    background-color: var(--color-bg-subtle);
    padding: var(--space-3);
    border-radius: var(--radius-sm);
  }

  /* Options Layouts */
  .options-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-2);
  }

  .option-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border-default);
    border-radius: var(--radius-sm);
    font-size: var(--font-size-xs);
    background-color: var(--color-bg-surface);
  }

  .option-item.opt-best {
    border-color: var(--color-success-border);
    background-color: #f7fee7;
  }

  .option-item.opt-correct {
    border-color: #16a34a;
    background-color: #f0fdf4;
  }

  .opt-left {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .opt-label {
    font-weight: var(--font-weight-bold);
    color: var(--color-brand-primary);
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background-color: var(--color-bg-subtle);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    flex-shrink: 0;
  }

  .label-correct {
    background-color: #16a34a;
    color: #ffffff;
  }

  .opt-text {
    color: var(--color-text-main);
  }

  .bobot-badge {
    font-size: 10px;
    font-weight: var(--font-weight-bold);
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    background-color: var(--color-bg-subtle);
    color: var(--color-text-subtle);
    white-space: nowrap;
  }

  .bobot-4 {
    background-color: var(--color-success);
    color: #ffffff;
  }

  .correct-badge {
    font-size: 10px;
    font-weight: var(--font-weight-bold);
    padding: 2px 6px;
    border-radius: var(--radius-sm);
    background-color: #16a34a;
    color: #ffffff;
    white-space: nowrap;
  }

  /* Forced Choice Grid */
  .forced-choice-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-3);
  }

  .fc-card {
    padding: var(--space-3);
    border: 1px solid var(--color-brand-accent-light);
    border-radius: var(--radius-md);
    background-color: #fdfbf7;
  }

  .fc-label {
    display: block;
    font-size: 11px;
    font-weight: var(--font-weight-bold);
    color: var(--color-brand-primary);
    margin-bottom: 4px;
  }

  .fc-text {
    font-size: var(--font-size-xs);
    color: var(--color-text-main);
    line-height: 1.5;
  }

  /* Form & Modal */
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

  .textarea-input {
    width: 100%;
    padding: var(--space-3);
    font-family: var(--font-family-sans);
    font-size: var(--font-size-sm);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
    outline: none;
    resize: vertical;
  }

  .textarea-input:focus {
    border-color: var(--color-brand-accent);
    box-shadow: var(--focus-ring);
  }

  .options-builder {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin-top: var(--space-2);
  }

  .builder-header {
    margin-bottom: 4px;
  }

  .builder-title {
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-bold);
    color: var(--color-brand-primary);
  }

  .option-builder-row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .correct-radio {
    width: 18px;
    height: 18px;
    cursor: pointer;
    accent-color: #16a34a;
  }

  .builder-label {
    font-weight: var(--font-weight-bold);
    font-size: var(--font-size-xs);
    width: 50px;
  }

  .builder-input {
    flex: 1 1 auto;
    height: 38px;
    padding: 0 var(--space-3);
    font-size: var(--font-size-xs);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
  }

  .builder-bobot {
    height: 38px;
    padding: 0 var(--space-2);
    font-size: var(--font-size-xs);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
    background-color: var(--color-bg-surface);
  }

  .builder-bobot-num {
    width: 60px;
    height: 38px;
    padding: 0 var(--space-2);
    font-size: var(--font-size-xs);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
    text-align: center;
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

  .pagination-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: var(--space-4);
    margin-top: var(--space-6);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-default);
  }

  .pagination-info {
    font-size: var(--font-size-xs);
    color: var(--color-text-subtle);
  }

  .pagination-actions {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    flex-wrap: wrap;
  }

  .page-size-selector {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .page-size-label {
    font-size: var(--font-size-xs);
    color: var(--color-text-muted);
  }

  .select-page-size {
    height: 32px;
    padding: 0 var(--space-2);
    font-size: var(--font-size-xs);
  }

  .page-nav-buttons {
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }

  .page-nav-btn, .page-num-btn {
    height: 32px;
    padding: 0 var(--space-3);
    font-size: var(--font-size-xs);
    font-weight: var(--font-weight-medium);
    border: 1px solid var(--color-border-default);
    background-color: var(--color-bg-surface);
    color: var(--color-text-main);
    border-radius: var(--radius-sm);
    cursor: pointer;
    transition: all var(--transition-fast);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .page-num-btn {
    min-width: 32px;
    padding: 0 var(--space-2);
  }

  .page-nav-btn:hover:not(:disabled), .page-num-btn:hover:not(:disabled) {
    background-color: var(--color-bg-subtle);
    border-color: var(--color-brand-primary);
    color: var(--color-brand-primary);
  }

  .page-num-btn.active {
    background-color: var(--color-brand-primary);
    color: #ffffff;
    border-color: var(--color-brand-primary);
    font-weight: var(--font-weight-bold);
  }

  .page-nav-btn:disabled, .page-num-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  @media (max-width: 768px) {
    .options-grid, .forced-choice-grid {
      grid-template-columns: 1fr;
    }

    .pagination-bar {
      flex-direction: column;
      align-items: stretch;
      gap: var(--space-3);
    }

    .pagination-actions {
      justify-content: space-between;
    }
  }
</style>
