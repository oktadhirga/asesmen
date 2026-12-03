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
        "/status",
        async () => {
          const info = await SimpegService.getSimpegInfo();
          return {
            success: true,
            data: info,
          };
        }
      )
      .get(
        "/preview",
        async ({ query, set }) => {
          try {
            const page = query.page ? Number(query.page) : 1;
            const limit = query.limit ? Number(query.limit) : 10;
            const fetchRes = await SimpegService.fetchFromSimpeg({ page, limit });
            const rawList = fetchRes.items;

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
              total_available: fetchRes.total_count,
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
            let totalAvailable = 0;

            if (body && Array.isArray((body as any).mockData) && (body as any).mockData.length > 0) {
              pegawaiList = (body as any).mockData;
              totalAvailable = pegawaiList.length;
            } else {
              const page = body && (body as any).page ? Number((body as any).page) : 1;
              const limit = body && (body as any).limit ? Number((body as any).limit) : 50;
              const offset =
                body && (body as any).offset !== undefined
                  ? Number((body as any).offset)
                  : undefined;
              const fetchRes = await SimpegService.fetchFromSimpeg({ page, limit, offset });
              pegawaiList = fetchRes.items;
              totalAvailable = fetchRes.total_count;
            }

            const result = await SimpegService.syncBatchPegawai(pegawaiList);

            return {
              success: true,
              message: `Sinkronisasi SIMPEG selesai: ${result.inserted} baru ditambahkan, ${result.updated} diperbarui, ${result.skipped} dilewati.`,
              data: {
                ...result,
                total_available: totalAvailable,
              },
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
              offset: t.Optional(t.Number()),
              mockData: t.Optional(t.Array(t.Any())),
            })
          ),
        }
      )
      .get(
        "/unit-kerja",
        async ({ query, set }) => {
          try {
            const page = query.page ? Number(query.page) : 1;
            const limit = query.limit ? Number(query.limit) : 50;
            const search = query.search;

            const res = await SimpegService.listUnitKerja({
              page,
              limit,
              search,
            });

            return {
              success: true,
              data: res.data,
              pagination: {
                total: res.total,
                page,
                limit,
                totalPages: Math.ceil(res.total / limit),
              },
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
            search: t.Optional(t.String()),
          }),
        }
      )
      .post(
        "/unit-kerja/sync",
        async ({ body, set }) => {
          try {
            const mockData = body && (body as any).mockData;
            const res = await SimpegService.syncAllUnitKerja(mockData);

            return {
              success: true,
              message: `Sinkronisasi Unit Kerja selesai: ${res.inserted} baru ditambahkan, ${res.updated} diperbarui.`,
              data: res,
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
              mockData: t.Optional(t.Array(t.Any())),
            })
          ),
        }
      )
  );
