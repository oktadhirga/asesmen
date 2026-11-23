import { Elysia, t } from "elysia";
import { UsersService } from "./users.service";
import { authPlugin, requireAdmin } from "../auth/auth.guard";

export const usersRoute = new Elysia()
  .use(authPlugin)
  .group("/users", (app) =>
    app
      .guard({
        beforeHandle: requireAdmin,
      })
      // 1. GET /api/users (List, Search & Filter)
      .get(
        "/",
        async ({ query }) => {
          const result = await UsersService.listUsers({
            page: query.page ? Number(query.page) : 1,
            limit: query.limit ? Number(query.limit) : 10,
            search: query.search,
            role: query.role as any,
            jenjang_jabatan: query.jenjang_jabatan as any,
            jenjang_jabatan_id: query.jenjang_jabatan_id
              ? Number(query.jenjang_jabatan_id)
              : undefined,
            unit_kerja_id: query.unit_kerja_id,
          });

          return {
            success: true,
            data: result.data,
            pagination: result.pagination,
          };
        },
        {
          query: t.Object({
            page: t.Optional(t.String()),
            limit: t.Optional(t.String()),
            search: t.Optional(t.String()),
            role: t.Optional(
              t.Union([t.Literal("ADMIN"), t.Literal("PESERTA")])
            ),
            jenjang_jabatan: t.Optional(t.String()),
            jenjang_jabatan_id: t.Optional(t.String()),
            unit_kerja_id: t.Optional(t.String()),
          }),
        }
      )

      // 2. GET /api/users/:id (Detail Pengguna)
      .get(
        "/:id",
        async ({ params, set }) => {
          const user = await UsersService.getUserById(Number(params.id));
          if (!user) {
            set.status = 404;
            return {
              success: false,
              message: "Pengguna tidak ditemukan",
            };
          }

          return {
            success: true,
            data: user,
          };
        },
        {
          params: t.Object({
            id: t.String(),
          }),
        }
      )

      // 3. POST /api/users (Tambah ASN / Asesor Baru)
      .post(
        "/",
        async ({ body, set }) => {
          try {
            const newUser = await UsersService.createUser({
              nip: body.nip,
              nama: body.nama,
              gelar_depan: body.gelar_depan,
              gelar_belakang: body.gelar_belakang,
              email: body.email,
              password: body.password,
              role: body.role,
              jabatan: body.jabatan,
              instansi: body.instansi,
              unit_kerja: body.unit_kerja,
              jenjang_jabatan: body.jenjang_jabatan,
              jenjang_jabatan_id:
                body.jenjang_jabatan_id !== undefined
                  ? body.jenjang_jabatan_id === null
                    ? null
                    : Number(body.jenjang_jabatan_id)
                  : undefined,
            });

            set.status = 201;
            return {
              success: true,
              message: "Pengguna berhasil ditambahkan",
              data: newUser,
            };
          } catch (error: any) {
            set.status = 400;
            return {
              success: false,
              message: error.message || "Gagal menambahkan pengguna",
            };
          }
        },
        {
          body: t.Object({
            nip: t.String({ minLength: 5, error: "NIP wajib diisi minimal 5 karakter" }),
            nama: t.String({ minLength: 1, error: "Nama wajib diisi" }),
            gelar_depan: t.Optional(t.Nullable(t.String())),
            gelar_belakang: t.Optional(t.Nullable(t.String())),
            email: t.Optional(t.String()),
            password: t.Optional(t.String()),
            role: t.Optional(
              t.Union([t.Literal("ADMIN"), t.Literal("PESERTA")])
            ),
            jabatan: t.Optional(t.String()),
            instansi: t.Optional(t.String()),
            unit_kerja: t.Optional(t.String()),
            unit_kerja_id: t.Optional(t.Nullable(t.String())),
            jenjang_jabatan_id: t.Optional(t.Nullable(t.Number())),
            jenjang_jabatan: t.Optional(t.Nullable(t.String())),
          }),
        }
      )

      // 4. PUT /api/users/:id (Perbarui Data Pegawai)
      .put(
        "/:id",
        async ({ params, body, user, set }) => {
          try {
            const targetId = Number(params.id);
            if (user && user.id === targetId && body.role && body.role !== "ADMIN") {
              set.status = 400;
              return {
                success: false,
                message: "Anda tidak dapat menurunkan role akun Anda sendiri menjadi Peserta demi keamanan",
              };
            }

            const updated = await UsersService.updateUser(
              targetId,
              {
                ...body,
                jenjang_jabatan_id:
                  body.jenjang_jabatan_id !== undefined
                    ? body.jenjang_jabatan_id === null
                      ? null
                      : Number(body.jenjang_jabatan_id)
                    : undefined,
              }
            );

            if (!updated) {
              set.status = 404;
              return {
                success: false,
                message: "Pengguna tidak ditemukan",
              };
            }

            return {
              success: true,
              message: "Data pengguna berhasil diperbarui",
              data: updated,
            };
          } catch (error: any) {
            set.status = 400;
            return {
              success: false,
              message: error.message || "Gagal memperbarui pengguna",
            };
          }
        },
        {
          params: t.Object({
            id: t.String(),
          }),
          body: t.Object({
            nip: t.Optional(t.String()),
            nama: t.Optional(t.String()),
            gelar_depan: t.Optional(t.Nullable(t.String())),
            gelar_belakang: t.Optional(t.Nullable(t.String())),
            email: t.Optional(t.String()),
            password: t.Optional(t.String()),
            role: t.Optional(
              t.Union([t.Literal("ADMIN"), t.Literal("PESERTA")])
            ),
            jabatan: t.Optional(t.String()),
            instansi: t.Optional(t.String()),
            unit_kerja: t.Optional(t.String()),
            unit_kerja_id: t.Optional(t.Nullable(t.String())),
            jenjang_jabatan_id: t.Optional(t.Nullable(t.Number())),
            jenjang_jabatan: t.Optional(t.Nullable(t.String())),
          }),
        }
      )

      // 5. DELETE /api/users/:id (Hapus Pegawai)
      .delete(
        "/:id",
        async ({ params, user, set }) => {
          const targetId = Number(params.id);

          // Cegah admin menghapus dirinya sendiri
          if (user && user.id === targetId) {
            set.status = 400;
            return {
              success: false,
              message: "Tidak dapat menghapus akun Anda sendiri",
            };
          }

          const deleted = await UsersService.deleteUser(targetId);
          if (!deleted) {
            set.status = 404;
            return {
              success: false,
              message: "Pengguna tidak ditemukan",
            };
          }

          return {
            success: true,
            message: "Pengguna berhasil dihapus",
          };
        },
        {
          params: t.Object({
            id: t.String(),
          }),
        }
      )
  );
