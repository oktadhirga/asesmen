import { Elysia, t } from "elysia";
import { TestModulesService } from "./test-modules.service";
import { authPlugin, requireAdmin } from "../auth/auth.guard";

export const testModulesRoute = new Elysia()
  .use(authPlugin)
  .group("/test-modules", (app) =>
    app
      .guard({
        beforeHandle: requireAdmin,
      })
      // 1. GET /api/test-modules (List & Filter)
      .get(
        "/",
        async ({ query }) => {
          const modules = await TestModulesService.listModules({
            jenis_tes: query.jenis_tes,
            target_level: query.target_level
              ? Number(query.target_level)
              : undefined,
          });

          return {
            success: true,
            data: modules,
          };
        },
        {
          query: t.Object({
            jenis_tes: t.Optional(t.String()),
            target_level: t.Optional(t.String()),
          }),
        }
      )

      // 2. GET /api/test-modules/:id (Detail Modul)
      .get(
        "/:id",
        async ({ params, set }) => {
          const mod = await TestModulesService.getModuleById(Number(params.id));
          if (!mod) {
            set.status = 404;
            return {
              success: false,
              message: "Modul tes tidak ditemukan",
            };
          }

          return {
            success: true,
            data: mod,
          };
        },
        {
          params: t.Object({
            id: t.String(),
          }),
        }
      )

      // 3. POST /api/test-modules (Buat Modul Kustom Baru)
      .post(
        "/",
        async ({ body, set }) => {
          try {
            const created = await TestModulesService.createModule({
              kode: body.kode,
              nama: body.nama,
              jenis_tes: body.jenis_tes as any,
              target_level: body.target_level,
              deskripsi: body.deskripsi,
              durasi_menit_default: body.durasi_menit_default,
            });

            set.status = 201;
            return {
              success: true,
              message: "Paket modul tes berhasil dibuat",
              data: created,
            };
          } catch (error: any) {
            set.status = 400;
            return {
              success: false,
              message: error.message || "Gagal membuat modul tes",
            };
          }
        },
        {
          body: t.Object({
            kode: t.String({ minLength: 3 }),
            nama: t.String({ minLength: 3 }),
            jenis_tes: t.Union([
              t.Literal("MANAJERIAL"),
              t.Literal("POTENSI"),
              t.Literal("TEKNIS"),
              t.Literal("MANAJERIAL_L1"),
              t.Literal("MANAJERIAL_L2"),
            ]),
            target_level: t.Optional(t.Nullable(t.Number())),
            deskripsi: t.Optional(t.Nullable(t.String())),
            durasi_menit_default: t.Optional(t.Number({ minimum: 5 })),
          }),
        }
      )

      // 4. PUT /api/test-modules/:id (Perbarui Modul)
      .put(
        "/:id",
        async ({ params, body, set }) => {
          try {
            const updated = await TestModulesService.updateModule(
              Number(params.id),
              {
                nama: body.nama,
                jenis_tes: body.jenis_tes as any,
                target_level: body.target_level,
                deskripsi: body.deskripsi,
                durasi_menit_default: body.durasi_menit_default,
              }
            );

            if (!updated) {
              set.status = 404;
              return {
                success: false,
                message: "Modul tes tidak ditemukan",
              };
            }

            return {
              success: true,
              message: "Paket modul tes berhasil diperbarui",
              data: updated,
            };
          } catch (error: any) {
            set.status = 400;
            return {
              success: false,
              message: error.message || "Gagal memperbarui modul tes",
            };
          }
        },
        {
          params: t.Object({
            id: t.String(),
          }),
          body: t.Object({
            nama: t.Optional(t.String({ minLength: 3 })),
            jenis_tes: t.Optional(
              t.Union([
                t.Literal("MANAJERIAL"),
                t.Literal("POTENSI"),
                t.Literal("TEKNIS"),
                t.Literal("MANAJERIAL_L1"),
                t.Literal("MANAJERIAL_L2"),
              ])
            ),
            target_level: t.Optional(t.Nullable(t.Number())),
            deskripsi: t.Optional(t.Nullable(t.String())),
            durasi_menit_default: t.Optional(t.Number({ minimum: 5 })),
          }),
        }
      )

      // 5. DELETE /api/test-modules/:id (Hapus Modul)
      .delete(
        "/:id",
        async ({ params, set }) => {
          const deleted = await TestModulesService.deleteModule(
            Number(params.id)
          );

          if (!deleted) {
            set.status = 404;
            return {
              success: false,
              message: "Modul tes tidak ditemukan",
            };
          }

          return {
            success: true,
            message: "Paket modul tes berhasil dihapus",
          };
        },
        {
          params: t.Object({
            id: t.String(),
          }),
        }
      )

      // 6. GET /api/test-modules/:id/questions (Daftar Butir Soal dalam Modul)
      .get(
        "/:id/questions",
        async ({ params }) => {
          const questionsList = await TestModulesService.getModuleQuestions(
            Number(params.id)
          );

          return {
            success: true,
            data: questionsList,
          };
        },
        {
          params: t.Object({
            id: t.String(),
          }),
        }
      )

      // 7. POST /api/test-modules/:id/questions (Rangkai / Assign Soal ke Modul)
      .post(
        "/:id/questions",
        async ({ params, body, set }) => {
          try {
            await TestModulesService.assignQuestionsToModule(
              Number(params.id),
              body.question_ids
            );

            return {
              success: true,
              message: "Butir soal berhasil dirangkai ke dalam modul tes",
            };
          } catch (err: any) {
            set.status = 400;
            return {
              success: false,
              message: err.message || "Gagal merangkai butir soal ke modul",
            };
          }
        },
        {
          params: t.Object({
            id: t.String(),
          }),
          body: t.Object({
            question_ids: t.Array(t.Number(), { minItems: 1 }),
          }),
        }
      )

      // 8. DELETE /api/test-modules/:id/questions/:questionId (Lepas Soal dari Modul)
      .delete(
        "/:id/questions/:questionId",
        async ({ params }) => {
          await TestModulesService.removeQuestionFromModule(
            Number(params.id),
            Number(params.questionId)
          );

          return {
            success: true,
            message: "Butir soal berhasil dilepas dari modul tes",
          };
        },
        {
          params: t.Object({
            id: t.String(),
            questionId: t.String(),
          }),
        }
      )

      // 9. PUT /api/test-modules/:id/questions/reorder (Urutkan Ulang Soal Modul)
      .put(
        "/:id/questions/reorder",
        async ({ params, body }) => {
          await TestModulesService.reorderModuleQuestions(
            Number(params.id),
            body.items
          );

          return {
            success: true,
            message: "Urutan soal berhasil diperbarui",
          };
        },
        {
          params: t.Object({
            id: t.String(),
          }),
          body: t.Object({
            items: t.Array(
              t.Object({
                question_id: t.Number(),
                nomor_urut: t.Number(),
              })
            ),
          }),
        }
      )
  );
