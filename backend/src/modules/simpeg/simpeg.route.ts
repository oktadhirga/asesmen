import { Elysia, t } from "elysia";
import { SimpegService } from "./simpeg.service";
import { authPlugin, requireAdmin } from "../auth/auth.guard";
import { db } from "../../db/connection";
import { jenjangJabatan } from "../../db/schema";

export const simpegRoute = new Elysia()
  .use(authPlugin)
  .group("/simpeg", (app) =>
    app
      .guard({
        beforeHandle: requireAdmin,
      })
      .get(
        "/preview",
        async ({ query, set }) => {
          try {
            const page = query.page ? Number(query.page) : 1;
            const limit = query.limit ? Number(query.limit) : 10;
            const rawList = await SimpegService.fetchFromSimpeg({ page, limit });

            const jenjangList = await db
              .select({
                id: jenjangJabatan.id,
                kode: jenjangJabatan.kode,
                nama: jenjangJabatan.nama,
              })
              .from(jenjangJabatan);

            const preview = rawList.map((p) => ({
              ...p,
              nama_terformat: SimpegService.formatNamaLengkap(p),
              unit_kerja_terformat: SimpegService.extractUnitKerja(p),
              jenjang_terpetakan: SimpegService.mapToJenjangJabatan(p, jenjangList),
            }));

            return {
              success: true,
              data: preview,
            };
          } catch (err: any) {
            set.status = 500;
            return {
              success: false,
              message: err.message,
            };
          }
        },
        {
          query: t.Object({
            page: t.Optional(t.String()),
            limit: t.Optional(t.String()),
          }),
        }
      )
      .post(
        "/sync",
        async ({ body, set }) => {
          try {
            let pegawaiList: any[] = [];

            if (body && Array.isArray((body as any).mockData) && (body as any).mockData.length > 0) {
              pegawaiList = (body as any).mockData;
            } else {
              const page = body && (body as any).page ? Number((body as any).page) : 1;
              const limit = body && (body as any).limit ? Number((body as any).limit) : 50;
              pegawaiList = await SimpegService.fetchFromSimpeg({ page, limit });
            }

            const result = await SimpegService.syncBatchPegawai(pegawaiList);

            return {
              success: true,
              message: `Sinkronisasi SIMPEG selesai: ${result.inserted} baru ditambahkan, ${result.updated} diperbarui, ${result.skipped} dilewati.`,
              data: result,
            };
          } catch (err: any) {
            set.status = 500;
            return {
              success: false,
              message: err.message,
            };
          }
        },
        {
          body: t.Optional(
            t.Object({
              page: t.Optional(t.Number()),
              limit: t.Optional(t.Number()),
              mockData: t.Optional(t.Array(t.Any())),
            })
          ),
        }
      )
  );
