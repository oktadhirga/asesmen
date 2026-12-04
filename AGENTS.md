# Workspace Rules — Sistem Asesmen ASN (PENTA+ Trenggalek)

Aturan wajib yang harus selalu diikuti AI saat mengerjakan pembaruan di repositori ini:

1. **Git Branching untuk Update Signifikan**:
   - Setiap kali akan menambahkan fitur baru, migrasi skema, atau perubahan yang cukup signifikan, **buat branch baru terlebih dahulu** dari `main` (misalnya `feat/...` atau `fix/...`) sebelum mulai mengedit kode.

2. **Pembaruan Dokumentasi TDD (`TDD_PLAN.md`)**:
   - Setiap kali ada penambahan fitur, perubahan arsitektur, atau perubahan kontrak API/skema database, **jangan lupa memperbarui `TDD_PLAN.md`** beserta unit/integration test yang relevan.

3. **Code Review Sebelum Merge ke `main`**:
   - Sebelum melakukan merge perubahan dari branch fitur/perbaikan ke branch `main`, **wajib melakukan code review** terlebih dahulu (memeriksa diff, kualitas kode, keamanan, tipe data, dan kelulusan test/typecheck) serta memperbaiki temuan jika ada.

4. **Konfirmasi Push & Update `PROGRESS.md`**:
   - Setelah pembaruan selesai dan seluruh test/typecheck lulus, **selalu konfirmasi kepada user** apakah perubahan perlu di-push ke GitHub.
   - Jika user menyetujui untuk push ke GitHub:
     1. Lakukan **code review** atas seluruh perubahan pada branch terkait.
     2. Perbarui `PROGRESS.md` dengan ringkasan pekerjaan yang telah diselesaikan.
     3. Merge / commit perubahan ke branch `main`.
     4. Lakukan `git push` ke remote repository GitHub.
