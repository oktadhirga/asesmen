import { Elysia, t } from "elysia";
import { ReportsService } from "./reports.service";
import { PdfGeneratorService } from "./pdf-generator.service";
import { authPlugin, requireAdmin, requireAuth } from "../auth/auth.guard";

export const reportsRoute = new Elysia()
  .use(authPlugin)
  .group("/reports", (app) =>
    app
      // 1. GET /api/reports/participant/:participantId (Laporan Individu & Radar Chart)
      .get(
        "/participant/:participantId",
        async ({ params, user, set }) => {
          if (!user) {
            set.status = 401;
            return { success: false, message: "Token autentikasi tidak ditemukan" };
          }

          try {
            const data = await ReportsService.getParticipantReport(
              user,
              Number(params.participantId)
            );

            return {
              success: true,
              data,
            };
          } catch (error: any) {
            const msg = error.message || "Gagal mengambil laporan peserta";
            set.status = msg.includes("Akses ditolak") ? 403 : 400;
            return {
              success: false,
              message: msg,
            };
          }
        },
        {
          beforeHandle: requireAuth,
          params: t.Object({
            participantId: t.String(),
          }),
        }
      )

      // 2. GET /api/reports/session/:sessionId (Rekapitulasi Nilai Sesi — Khusus Admin)
      .get(
        "/session/:sessionId",
        async ({ params, set }) => {
          try {
            const data = await ReportsService.getSessionReport(
              Number(params.sessionId)
            );

            return {
              success: true,
              data,
            };
          } catch (error: any) {
            set.status = 400;
            return {
              success: false,
              message: error.message || "Gagal mengambil rekapitulasi sesi",
            };
          }
        },
        {
          beforeHandle: requireAdmin,
          params: t.Object({
            sessionId: t.String(),
          }),
        }
      )

      // 3. POST /api/reports/participant/:participantId/recalculate (Hitung Ulang JPM — Khusus Admin)
      .post(
        "/participant/:participantId/recalculate",
        async ({ params, set }) => {
          try {
            const data = await ReportsService.calculateParticipantReport(
              Number(params.participantId)
            );

            return {
              success: true,
              message: "Kalkulasi ulang nilai JPM berhasil diperbarui.",
              data,
            };
          } catch (error: any) {
            set.status = 400;
            return {
              success: false,
              message: error.message || "Gagal menghitung ulang nilai",
            };
          }
        },
        {
          beforeHandle: requireAdmin,
          params: t.Object({
            participantId: t.String(),
          }),
        }
      )

      // 4. POST /api/reports/participant/:participantId/approve (Approve/Rilis Hasil Peserta — Admin)
      .post(
        "/participant/:participantId/approve",
        async ({ params, body, set }) => {
          try {
            const approve = body?.approve !== undefined ? Boolean(body.approve) : true;
            const data = await ReportsService.approveParticipant(
              Number(params.participantId),
              approve
            );
            return {
              success: true,
              message: approve
                ? "Hasil asesmen peserta telah disetujui dan dirilis."
                : "Persetujuan hasil asesmen peserta dibatalkan.",
              data,
            };
          } catch (error: any) {
            set.status = 400;
            return {
              success: false,
              message: error.message || "Gagal memperbarui status persetujuan.",
            };
          }
        },
        {
          beforeHandle: requireAdmin,
          params: t.Object({
            participantId: t.String(),
          }),
          body: t.Optional(
            t.Object({
              approve: t.Optional(t.Boolean()),
            })
          ),
        }
      )

      // 5. POST /api/reports/session/:sessionId/approve-all (Approve Semua Peserta Selesai di Sesi — Admin)
      .post(
        "/session/:sessionId/approve-all",
        async ({ params, set }) => {
          try {
            const data = await ReportsService.approveSessionAll(
              Number(params.sessionId)
            );
            return {
              success: true,
              message: `${data.total_approved} hasil peserta berhasil disetujui dan dirilis.`,
              data,
            };
          } catch (error: any) {
            set.status = 400;
            return {
              success: false,
              message: error.message || "Gagal menyetujui hasil sesi.",
            };
          }
        },
        {
          beforeHandle: requireAdmin,
          params: t.Object({
            sessionId: t.String(),
          }),
        }
      )

      // 6. GET /api/reports/participant/:participantId/answers (Rincian Jawaban Peserta — Admin)
      .get(
        "/participant/:participantId/answers",
        async ({ params, set }) => {
          try {
            const data = await ReportsService.getParticipantAnswersDetail(
              Number(params.participantId)
            );
            return {
              success: true,
              data,
            };
          } catch (error: any) {
            set.status = 400;
            return {
              success: false,
              message: error.message || "Gagal memuat rincian jawaban peserta.",
            };
          }
        },
        {
          beforeHandle: requireAdmin,
          params: t.Object({
            participantId: t.String(),
          }),
        }
      )

      // 7. GET /api/reports/session/:sessionId/export-scores (Rekap Nilai Lengkap 9 Dimensi — Admin)
      .get(
        "/session/:sessionId/export-scores",
        async ({ params, set }) => {
          try {
            const data = await ReportsService.getSessionScoresExport(
              Number(params.sessionId)
            );
            return {
              success: true,
              data,
            };
          } catch (error: any) {
            set.status = 400;
            return {
              success: false,
              message: error.message || "Gagal mengekspor rekap nilai sesi.",
            };
          }
        },
        {
          beforeHandle: requireAdmin,
          params: t.Object({
            sessionId: t.String(),
          }),
        }
      )

      // 8. GET /api/reports/participant/:participantId/pdf (Generate PDF Resmi Siap Arsip & TTE)
      .get(
        "/participant/:participantId/pdf",
        async ({ params, user, set }) => {
          if (!user) {
            set.status = 401;
            return { success: false, message: "Token autentikasi tidak ditemukan" };
          }

          try {
            const report = await ReportsService.getParticipantReport(
              user,
              Number(params.participantId)
            );
            const pdfBuffer = await PdfGeneratorService.generateParticipantReportPdf(report);
            const safeNip = String(report.participant?.nip || params.participantId).replace(/[^a-zA-Z0-9_-]/g, "");
            const filename = `Laporan_Kompetensi_${safeNip}.pdf`;

            return new Response(new Uint8Array(pdfBuffer), {
              status: 200,
              headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": `attachment; filename="${filename}"`,
                "Content-Length": String(pdfBuffer.length),
              },
            });
          } catch (error: any) {
            const msg = error.message || "Gagal membuat PDF laporan peserta";
            set.status = msg.includes("Akses ditolak") ? 403 : 400;
            return {
              success: false,
              message: msg,
            };
          }
        },
        {
          beforeHandle: requireAuth,
          params: t.Object({
            participantId: t.String(),
          }),
        }
      )
  );
