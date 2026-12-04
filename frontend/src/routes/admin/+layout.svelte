<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { auth } from "../../lib/stores/auth.svelte";
  import type { LayoutProps } from "./$types";

  let { children }: LayoutProps = $props();
  let isChecking = $state(true);
  let openDropdown = $state<string | null>(null);

  function toggleDropdown(name: string) {
    openDropdown = openDropdown === name ? null : name;
  }

  function closeDropdowns() {
    openDropdown = null;
  }

  function handleWindowClick(e: MouseEvent) {
    const target = e.target as HTMLElement | null;
    if (!target?.closest(".admin-dropdown")) {
      openDropdown = null;
    }
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      openDropdown = null;
    }
  }

  onMount(async () => {
    // Tunggu inisialisasi token auth
    if (auth.isLoading) {
      await auth.init();
    }
    isChecking = false;

    // Proteksi rute khusus Administrator / Asesor
    if (!auth.isAuthenticated || !auth.isAdmin) {
      window.location.href = "/login";
    }
  });

  const currentPath = $derived(page.url.pathname);
  const isDataMasterActive = $derived(
    currentPath.startsWith("/admin/users") ||
      currentPath.startsWith("/admin/unit-kerja") ||
      currentPath.startsWith("/admin/standards")
  );
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleWindowKeydown} />

{#if isChecking || auth.isLoading}
  <div class="admin-loading-screen container">
    <span class="spinner-large" aria-hidden="true"></span>
    <p>Memverifikasi hak akses Administrator...</p>
  </div>
{:else if auth.isAuthenticated && auth.isAdmin}
  <div class="admin-layout-container container">
    <!-- Sub-Navbar / Breadcrumb Admin Menu -->
    <header class="admin-subnav glass-panel">
      <div class="admin-title-area">
        <span class="admin-badge">PANEL ADMINISTRATOR</span>
        <h2 class="admin-portal-title">Pusat Manajemen Asesmen PENTA+</h2>
      </div>

      <nav class="admin-menu" aria-label="Menu Administrator">
        <a
          href="/admin/dashboard"
          class="admin-tab"
          class:is-active={currentPath === "/admin/dashboard"}
          onclick={closeDropdowns}
        >
          Dashboard
        </a>
        <a
          href="/admin/sessions"
          class="admin-tab"
          class:is-active={currentPath.startsWith("/admin/sessions")}
          onclick={closeDropdowns}
        >
          Sesi &amp; Proctoring
        </a>
        <a
          href="/admin/questions"
          class="admin-tab"
          class:is-active={currentPath.startsWith("/admin/questions")}
          onclick={closeDropdowns}
        >
          Bank Soal &amp; Modul
        </a>
        <a
          href="/admin/norm"
          class="admin-tab"
          class:is-active={currentPath.startsWith("/admin/norm")}
          onclick={closeDropdowns}
        >
          Penormaan &amp; Library
        </a>
        <a
          href="/admin/reports"
          class="admin-tab"
          class:is-active={currentPath.startsWith("/admin/reports")}
          onclick={closeDropdowns}
        >
          Laporan
        </a>

        <div class="admin-dropdown">
          <button
            type="button"
            class="admin-tab admin-dropdown-trigger"
            class:is-active={isDataMasterActive}
            aria-expanded={openDropdown === "master"}
            aria-haspopup="menu"
            onclick={() => toggleDropdown("master")}
          >
            <span>Data Master</span>
            <span class="chevron" class:rotated={openDropdown === "master"} aria-hidden="true">▾</span>
          </button>

          {#if openDropdown === "master"}
            <div class="admin-dropdown-menu" role="menu">
              <a
                href="/admin/users"
                class="admin-dropdown-item"
                class:is-active={currentPath.startsWith("/admin/users")}
                role="menuitem"
                onclick={closeDropdowns}
              >
                Pegawai ASN
              </a>
              <a
                href="/admin/unit-kerja"
                class="admin-dropdown-item"
                class:is-active={currentPath.startsWith("/admin/unit-kerja")}
                role="menuitem"
                onclick={closeDropdowns}
              >
                Unit Kerja
              </a>
              <a
                href="/admin/standards"
                class="admin-dropdown-item"
                class:is-active={currentPath.startsWith("/admin/standards")}
                role="menuitem"
                onclick={closeDropdowns}
              >
                Kamus &amp; Standar ASN
              </a>
            </div>
          {/if}
        </div>
      </nav>
    </header>

    <div class="admin-page-body">
      {@render children()}
    </div>
  </div>
{/if}

<style>
  .admin-loading-screen {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 50vh;
    gap: var(--space-4);
    color: var(--color-text-muted);
    font-size: var(--font-size-sm);
  }

  .spinner-large {
    width: 36px;
    height: 36px;
    border: 3px solid var(--color-border-strong);
    border-top-color: var(--color-brand-primary);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  .admin-layout-container {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .admin-subnav {
    position: relative;
    z-index: 40;
    overflow: visible;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--space-4) var(--space-6);
    flex-wrap: wrap;
    gap: var(--space-4);
  }

  .admin-title-area {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .admin-badge {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--color-gold-dark);
  }

  .admin-portal-title {
    font-size: var(--font-size-lg);
    font-weight: var(--font-weight-bold);
    color: var(--color-brand-primary);
  }

  .admin-menu {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    flex-wrap: wrap;
  }

  .admin-tab {
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--color-text-muted);
    padding: var(--space-2) var(--space-4);
    border-radius: var(--radius-md);
    text-decoration: none;
    transition: all var(--transition-fast);
    background-color: var(--color-bg-subtle);
    border: 1px solid var(--color-border-default);
  }

  .admin-tab:hover {
    color: var(--color-brand-primary);
    background-color: var(--color-bg-surface);
    border-color: var(--color-brand-accent-light);
    transform: translateY(-1px);
    text-decoration: none;
  }

  .admin-tab.is-active {
    background-color: var(--color-brand-primary);
    color: #ffffff;
    border-color: var(--color-brand-primary);
    font-weight: var(--font-weight-bold);
    box-shadow: 0 2px 4px rgba(10, 37, 64, 0.15);
    position: relative;
  }

  .admin-tab.is-active:hover {
    background-color: var(--color-brand-primary);
    color: #ffffff;
    border-color: var(--color-brand-primary);
    transform: none;
  }

  .admin-tab.is-active::after {
    content: "";
    position: absolute;
    bottom: -1px;
    left: 20%;
    right: 20%;
    height: 2px;
    background-color: var(--color-gold);
    border-radius: var(--radius-full);
  }

  .admin-dropdown {
    position: relative;
  }

  .admin-dropdown-trigger {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    cursor: pointer;
    font-family: inherit;
  }

  .chevron {
    font-size: 0.75rem;
    transition: transform var(--transition-fast);
  }

  .chevron.rotated {
    transform: rotate(180deg);
  }

  .admin-dropdown-menu {
    position: absolute;
    top: calc(100% + 6px);
    right: 0;
    min-width: 210px;
    background-color: var(--color-bg-surface);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-lg, 0 10px 25px rgba(10, 37, 64, 0.14));
    padding: 0.35rem;
    display: flex;
    flex-direction: column;
    gap: 2px;
    z-index: 50;
  }

  .admin-dropdown-item {
    display: block;
    padding: 0.55rem 0.85rem;
    border-radius: var(--radius-sm);
    font-size: var(--font-size-sm);
    font-weight: var(--font-weight-medium);
    color: var(--color-text-secondary);
    text-decoration: none;
    transition: background-color var(--transition-fast), color var(--transition-fast);
  }

  .admin-dropdown-item:hover {
    background-color: var(--color-bg-subtle);
    color: var(--color-brand-primary);
    text-decoration: none;
  }

  .admin-dropdown-item.is-active {
    background-color: var(--color-brand-primary);
    color: #ffffff;
    font-weight: var(--font-weight-bold);
  }

  .admin-page-body {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  @media (max-width: 768px) {
    .admin-subnav {
      flex-direction: column;
      align-items: flex-start;
    }
  }
</style>
