import { Elysia, t } from "elysia";
import { NormService } from "./norm.service";
import { authPlugin, requireAdmin, requireAuth } from "../auth/auth.guard";

export const normRoute = new Elysia()
  .use(authPlugin)
  .group("/norm", (app) =>
    app
      // GET /api/norm/config — Ambil parameter penormaan & level offsets
      .get(
        "/config",
        async ({ user, set }) => {
          const authErr = requireAuth({ user, set });
          if (authErr) return authErr;

          const config = await NormService.getNormConfig();
          return {
            success: true,
            data: {
              params: config.params,
              levelOffsets: config.levelOffsets,
            },
          };
        }
      )

      // PUT /api/norm/parameters — Update parameter penormaan (Admin)
      .put(
        "/parameters",
        async ({ body, user, set }) => {
          const adminErr = requireAdmin({ user, set });
          if (adminErr) return adminErr;

          const updated = await NormService.updateNormParameters(body);
          return {
            success: true,
            message: "Parameter penormaan berhasil diperbarui.",
            data: {
              params: updated.params,
              levelOffsets: updated.levelOffsets,
            },
          };
        },
        {
          body: t.Object({
            ambang_indikator: t.Optional(t.Number()),
            ambang_total_tinggi: t.Optional(t.Number()),
            ambang_total_sedang: t.Optional(t.Number()),
            skor_dasar: t.Optional(t.Number()),
            kenaikan_skor: t.Optional(t.Number()),
            min_indikator_memenuhi: t.Optional(t.Number()),
            skor_maks_indikator: t.Optional(t.Number()),
            skor_min_indikator: t.Optional(t.Number()),
            jpm_proyeksi_optimal: t.Optional(t.Number()),
            jpm_proyeksi_cukup: t.Optional(t.Number()),
            jpm_pengisian_ms: t.Optional(t.Number()),
            jpm_pengisian_mms: t.Optional(t.Number()),
          }),
        }
      )

      // PUT /api/norm/level-offsets — Update offset/pengali skor per level (Admin)
      .put(
        "/level-offsets",
        async ({ body, user, set }) => {
          const adminErr = requireAdmin({ user, set });
          if (adminErr) return adminErr;

          try {
            const updated = await NormService.updateLevelOffsets(body.offsets);
            return {
              success: true,
              message: "Aturan skor per level berhasil diperbarui.",
              data: {
                params: updated.params,
                levelOffsets: updated.levelOffsets,
              },
            };
          } catch (err: any) {
            set.status = 400;
            return { success: false, message: err.message };
          }
        },
        {
          body: t.Object({
            offsets: t.Array(
              t.Object({
                level: t.Number(),
                offset_dasar: t.Number(),
                pengali: t.Number(),
              })
            ),
          }),
        }
      )

      // GET /api/norm/libraries/:type — Daftar item library laporan (Admin)
      .get(
        "/libraries/:type",
        async ({ params, query, user, set }) => {
          const adminErr = requireAdmin({ user, set });
          if (adminErr) return adminErr;

          const type = params.type as "narasi_kb" | "gambaran" | "saran";
          if (!["narasi_kb", "gambaran", "saran"].includes(type)) {
            set.status = 400;
            return { success: false, message: "Tipe library tidak valid." };
          }

          const level = query.level ? Number(query.level) : 1;
          const items = await NormService.listLibraries(type, level);
          return {
            success: true,
            total: items.length,
            data: items,
          };
        }
      )

      // PUT /api/norm/libraries/:type/:id — Update item library laporan (Admin)
      .put(
        "/libraries/:type/:id",
        async ({ params, body, user, set }) => {
          const adminErr = requireAdmin({ user, set });
          if (adminErr) return adminErr;

          const type = params.type as "narasi_kb" | "gambaran" | "saran";
          if (!["narasi_kb", "gambaran", "saran"].includes(type)) {
            set.status = 400;
            return { success: false, message: "Tipe library tidak valid." };
          }

          const updated = await NormService.updateLibraryItem(
            type,
            Number(params.id),
            body as Record<string, any>
          );
          if (!updated) {
            set.status = 404;
            return { success: false, message: "Item library tidak ditemukan." };
          }

          return {
            success: true,
            message: "Item library berhasil diperbarui.",
            data: updated,
          };
        }
      )

      // GET /api/norm/validate-module/:moduleId — Validasi kelengkapan 81 soal SJT (27 indikator × 3 soal)
      .get(
        "/validate-module/:moduleId",
        async ({ params, user, set }) => {
          const adminErr = requireAdmin({ user, set });
          if (adminErr) return adminErr;

          try {
            const result = await NormService.validateSjtModuleCompleteness(
              Number(params.moduleId)
            );
            return {
              success: true,
              data: result,
            };
          } catch (err: any) {
            set.status = 404;
            return { success: false, message: err.message };
          }
        }
      )
  );
