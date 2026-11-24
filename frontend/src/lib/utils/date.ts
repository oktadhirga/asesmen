/**
 * Utility Penanganan Waktu & Zona Waktu WIB (Asia/Jakarta / UTC+7)
 * Sistem Asesmen ASN (PENTA+) — Pemerintah Kabupaten Trenggalek
 */

export const WIB_TIMEZONE = "Asia/Jakarta";

/**
 * Mengonversi Date atau ISO string ke format nilai string untuk <input type="datetime-local">
 * yang merepresentasikan waktu lokal WIB (Asia/Jakarta): "YYYY-MM-DDTHH:mm".
 */
export function toWibDateTimeLocalInput(
  dateInput: Date | string | null | undefined
): string {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return "";

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: WIB_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(d);
  const getPart = (type: string) =>
    parts.find((p) => p.type === type)?.value || "";
  const year = getPart("year");
  const month = getPart("month");
  const day = getPart("day");
  let hour = getPart("hour");
  if (hour === "24") hour = "00";
  const minute = getPart("minute");

  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/**
 * Mengonversi nilai dari <input type="datetime-local"> ("YYYY-MM-DDTHH:mm")
 * menjadi ISO 8601 string dengan asumsi zona waktu input adalah WIB (UTC+7).
 */
export function wibLocalInputToIso(datetimeLocalValue: string): string {
  if (!datetimeLocalValue || !datetimeLocalValue.trim()) return "";
  const trimmed = datetimeLocalValue.trim();

  // Jika input dalam format "YYYY-MM-DDTHH:mm"
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}:00+07:00`).toISOString();
  }

  // Jika input dalam format "YYYY-MM-DDTHH:mm:ss"
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}+07:00`).toISOString();
  }

  const d = new Date(trimmed);
  return isNaN(d.getTime()) ? "" : d.toISOString();
}

/**
 * Memformat tanggal ke string representasi WIB yang ramah pengguna
 * Contoh output: "24 Nov 2026, 11.00 WIB"
 */
export function formatWibDateTime(
  dateInput: Date | string | null | undefined,
  options?: {
    withSeconds?: boolean;
    withDayName?: boolean;
  }
): string {
  if (!dateInput) return "-";
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return "-";

  const formatted = d.toLocaleString("id-ID", {
    timeZone: WIB_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: options?.withSeconds ? "2-digit" : undefined,
    weekday: options?.withDayName ? "long" : undefined,
  });

  return `${formatted} WIB`;
}

/**
 * Mengambil waktu saat ini dalam format jam WIB: "HH:mm:ss WIB"
 */
export function getWibCurrentTime(): string {
  const now = new Date();
  return (
    now.toLocaleTimeString("id-ID", {
      timeZone: WIB_TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }) + " WIB"
  );
}
