import { Elysia, t } from "elysia";
import { QuestionsService } from "./questions.service";
import { authPlugin, requireAdmin } from "../auth/auth.guard";

export const questionsRoute = new Elysia()
  .use(authPlugin)
  .group("/questions", (app) =>
    app
      .guard({
        beforeHandle: requireAdmin,
      })
      // 1. GET /api/questions (List, Filter, Search & Pagination)
      .get(
        "/",
        async ({ query }) => {
          const result = await QuestionsService.listQuestions({
            page: query.page ? Number(query.page) : 1,
            limit: query.limit ? Number(query.limit) : 10,
            test_module_id: query.test_module_id
              ? Number(query.test_module_id)
              : undefined,
            competency_id: query.competency_id
              ? Number(query.competency_id)
              : undefined,
            jenis_tes: query.jenis_tes,
            tipe_soal: query.tipe_soal,
            kategori_potensi: query.kategori_potensi,
            rumpun_teknis: query.rumpun_teknis,
            target_level: query.target_level
              ? Number(query.target_level)
              : undefined,
            search: query.search,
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
            test_module_id: t.Optional(t.String()),
            competency_id: t.Optional(t.String()),
            jenis_tes: t.Optional(t.String()),
            tipe_soal: t.Optional(t.String()),
            kategori_potensi: t.Optional(t.String()),
            rumpun_teknis: t.Optional(t.String()),
            target_level: t.Optional(t.String()),
            search: t.Optional(t.String()),
          }),
        }
      )

      // 2. GET /api/questions/:id (Detail Soal & Opsi)
      .get(
        "/:id",
        async ({ params, set }) => {
          const question = await QuestionsService.getQuestionById(
            Number(params.id)
          );

          if (!question) {
            set.status = 404;
            return {
              success: false,
              message: "Soal tidak ditemukan",
            };
          }

          return {
            success: true,
            data: question,
          };
        },
        {
          params: t.Object({
            id: t.String(),
          }),
        }
      )

      // 3. POST /api/questions (Tambah Soal Baru Multi-Format)
      .post(
        "/",
        async ({ body, set }) => {
          try {
            const newQuestion = await QuestionsService.createQuestion({
              test_module_id: body.test_module_id
                ? Number(body.test_module_id)
                : undefined,
              competency_id: body.competency_id
                ? Number(body.competency_id)
                : undefined,
              indicator_id: body.indicator_id
                ? Number(body.indicator_id)
                : undefined,
              jenis_tes: body.jenis_tes as any,
              tipe_soal: body.tipe_soal as any,
              kategori_potensi: body.kategori_potensi,
              rumpun_teknis: body.rumpun_teknis,
              kode_soal: body.kode_soal,
              skenario_kasus: body.skenario_kasus,
              target_level: body.target_level ? Number(body.target_level) : 1,
              options: body.options,
            });

            set.status = 201;
            return {
              success: true,
              message: "Soal berhasil ditambahkan",
              data: newQuestion,
            };
          } catch (error: any) {
            set.status = 400;
            return {
              success: false,
              message: error.message || "Gagal menambahkan soal",
            };
          }
        },
        {
          body: t.Object({
            test_module_id: t.Optional(t.Number()),
            competency_id: t.Optional(t.Number()),
            indicator_id: t.Optional(t.Nullable(t.Number())),
            jenis_tes: t.Optional(t.String()),
            tipe_soal: t.Optional(t.String()),
            kategori_potensi: t.Optional(t.String()),
            rumpun_teknis: t.Optional(t.String()),
            kode_soal: t.Optional(t.String()),
            skenario_kasus: t.String({
              minLength: 5,
              error: "Skenario kasus wajib diisi minimal 5 karakter",
            }),
            target_level: t.Optional(t.Number()),
            options: t.Array(
              t.Object({
                label: t.String({ minLength: 1, maxLength: 5 }),
                teks_opsi: t.String({ minLength: 1 }),
                bobot_nilai: t.Optional(t.Number()),
                is_correct: t.Optional(t.Boolean()),
              }),
              { minItems: 2 }
            ),
          }),
        }
      )

      // 4. PUT /api/questions/:id (Perbarui Soal & Opsi)
      .put(
        "/:id",
        async ({ params, body, set }) => {
          try {
            const updated = await QuestionsService.updateQuestion(
              Number(params.id),
              {
                test_module_id: body.test_module_id
                  ? Number(body.test_module_id)
                  : undefined,
                competency_id: body.competency_id
                  ? Number(body.competency_id)
                  : undefined,
                indicator_id:
                  body.indicator_id !== undefined
                    ? body.indicator_id === null
                      ? null
                      : Number(body.indicator_id)
                    : undefined,
                jenis_tes: body.jenis_tes as any,
                tipe_soal: body.tipe_soal as any,
                kategori_potensi: body.kategori_potensi,
                rumpun_teknis: body.rumpun_teknis,
                kode_soal: body.kode_soal,
                skenario_kasus: body.skenario_kasus,
                target_level: body.target_level
                  ? Number(body.target_level)
                  : undefined,
                options: body.options,
              }
            );

            if (!updated) {
              set.status = 404;
              return {
                success: false,
                message: "Soal tidak ditemukan",
              };
            }

            return {
              success: true,
              message: "Soal berhasil diperbarui",
              data: updated,
            };
          } catch (error: any) {
            set.status = 400;
            return {
              success: false,
              message: error.message || "Gagal memperbarui soal",
            };
          }
        },
        {
          params: t.Object({
            id: t.String(),
          }),
          body: t.Object({
            test_module_id: t.Optional(t.Number()),
            competency_id: t.Optional(t.Number()),
            indicator_id: t.Optional(t.Nullable(t.Number())),
            jenis_tes: t.Optional(t.String()),
            tipe_soal: t.Optional(t.String()),
            kategori_potensi: t.Optional(t.String()),
            rumpun_teknis: t.Optional(t.String()),
            kode_soal: t.Optional(t.String()),
            skenario_kasus: t.Optional(t.String({ minLength: 5 })),
            target_level: t.Optional(t.Number()),
            options: t.Optional(
              t.Array(
                t.Object({
                  label: t.String({ minLength: 1, maxLength: 5 }),
                  teks_opsi: t.String({ minLength: 1 }),
                  bobot_nilai: t.Optional(t.Number()),
                  is_correct: t.Optional(t.Boolean()),
                }),
                { minItems: 2 }
              )
            ),
          }),
        }
      )

      // 5. DELETE /api/questions/:id (Hapus Soal)
      .delete(
        "/:id",
        async ({ params, set }) => {
          const deleted = await QuestionsService.deleteQuestion(
            Number(params.id)
          );

          if (!deleted) {
            set.status = 404;
            return {
              success: false,
              message: "Soal tidak ditemukan",
            };
          }

          return {
            success: true,
            message: "Soal berhasil dihapus",
          };
        },
        {
          params: t.Object({
            id: t.String(),
          }),
        }
      )
  );
