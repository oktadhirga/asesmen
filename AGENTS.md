# Workspace Rules — Sistem Asesmen ASN (PENTA+ Trenggalek)

Aturan wajib yang harus selalu diikuti AI saat mengerjakan pembaruan di repositori ini:

1. **Git Branching untuk Update Signifikan**:
   - Setiap kali akan menambahkan fitur baru, migrasi skema, atau perubahan yang cukup signifikan, **buat branch baru terlebih dahulu** dari `main` (misalnya `feat/...` atau `fix/...`) sebelum mulai mengedit kode.

2. **Pembaruan Dokumentasi TDD (`TDD_PLAN.md`)**:
   - Setiap kali ada penambahan fitur, perubahan arsitektur, atau perubahan kontrak API/skema database, **jangan lupa memperbarui `TDD_PLAN.md`** beserta unit/integration test yang relevan.

3. **Konfirmasi Push & Update `PROGRESS.md`**:
   - Setelah pembaruan selesai dan seluruh test/typecheck lulus, **selalu konfirmasi kepada user** apakah perubahan perlu di-push ke GitHub.
   - Jika user menyetujui untuk push ke GitHub:
     1. Perbarui `PROGRESS.md` dengan ringkasan pekerjaan yang telah diselesaikan.
     2. Merge / commit perubahan ke branch `main`.
     3. Lakukan `git push` ke remote repository GitHub.
