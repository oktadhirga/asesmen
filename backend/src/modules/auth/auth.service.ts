import { db } from "../../db/connection";
import { users, jenjangJabatan } from "../../db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

export interface SafeUser {
  id: number;
  nip: string;
  nama: string;
  gelar_depan?: string | null;
  gelar_belakang?: string | null;
  email: string | null;
  role: "ADMIN" | "PESERTA";
  jabatan: string | null;
  instansi: string | null;
  unit_kerja: string | null;
  unit_kerja_id?: string | null;
  jenjang_jabatan?: string | null;
  jenjang_jabatan_id?: number | null;
  created_at: Date | null;
}

export function sanitizeUser(user: any): SafeUser {
  const { password_hash, ...safe } = user;
  return safe;
}

const USER_SELECT_FIELDS = {
  id: users.id,
  nip: users.nip,
  nama: users.nama,
  gelar_depan: users.gelar_depan,
  gelar_belakang: users.gelar_belakang,
  email: users.email,
  password_hash: users.password_hash,
  role: users.role,
  jabatan: users.jabatan,
  instansi: users.instansi,
  unit_kerja: users.unit_kerja,
  unit_kerja_id: users.unit_kerja_id,
  jenjang_jabatan_id: users.jenjang_jabatan_id,
  jenjang_jabatan: jenjangJabatan.kode,
  created_at: users.created_at,
};

export interface GoogleTokenInfo {
  email: string;
  email_verified: boolean;
  aud: string;
  sub: string;
  name?: string;
}

export class AuthService {
  static async validateCredentials(nip: string, password: string): Promise<SafeUser> {
    const cleanNip = nip.trim();

    const foundUsers = await db
      .select(USER_SELECT_FIELDS)
      .from(users)
      .leftJoin(jenjangJabatan, eq(users.jenjang_jabatan_id, jenjangJabatan.id))
      .where(eq(users.nip, cleanNip))
      .limit(1);

    if (foundUsers.length === 0) {
      throw new Error("NIP tidak ditemukan dalam sistem");
    }

    const user = foundUsers[0]!;
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      throw new Error("Password yang dimasukkan salah");
    }

    return sanitizeUser(user);
  }

  /**
   * Memverifikasi Google ID Token menggunakan endpoint tokeninfo resmi Google
   */
  static async verifyGoogleIdToken(idToken: string): Promise<GoogleTokenInfo> {
    const expectedClientId = process.env.GOOGLE_CLIENT_ID;
    if (!expectedClientId) {
      throw new Error("Konfigurasi GOOGLE_CLIENT_ID belum diatur di server.");
    }

    const response = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      {
        method: "GET",
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!response.ok) {
      throw new Error("Token Google tidak valid atau sudah kedaluwarsa.");
    }

    const payload = (await response.json()) as Record<string, any>;
    if (payload.aud !== expectedClientId) {
      throw new Error("Token Google tidak ditujukan untuk aplikasi ini.");
    }

    const isVerified = payload.email_verified === true || payload.email_verified === "true";
    if (!isVerified || !payload.email) {
      throw new Error("Email akun Google Anda belum terverifikasi.");
    }

    return {
      email: String(payload.email).trim().toLowerCase(),
      email_verified: true,
      aud: String(payload.aud),
      sub: String(payload.sub || ""),
      name: payload.name ? String(payload.name) : undefined,
    };
  }

  /**
   * Login SSO menggunakan Google ID Token
   */
  static async loginWithGoogle(idToken: string): Promise<SafeUser> {
    const googleInfo = await this.verifyGoogleIdToken(idToken);

    const foundUsers = await db
      .select(USER_SELECT_FIELDS)
      .from(users)
      .leftJoin(jenjangJabatan, eq(users.jenjang_jabatan_id, jenjangJabatan.id))
      .where(eq(users.email, googleInfo.email))
      .limit(2);

    if (foundUsers.length === 0) {
      throw new Error(
        `Email ${googleInfo.email} belum terdaftar di sistem asesmen. Silakan hubungi Admin atau masuk menggunakan NIP.`
      );
    }

    if (foundUsers.length > 1) {
      throw new Error(
        "Email terdaftar pada lebih dari 1 akun. Silakan masuk menggunakan NIP dan password Anda."
      );
    }

    return sanitizeUser(foundUsers[0]!);
  }

  static async getUserById(id: number): Promise<SafeUser | null> {
    const foundUsers = await db
      .select(USER_SELECT_FIELDS)
      .from(users)
      .leftJoin(jenjangJabatan, eq(users.jenjang_jabatan_id, jenjangJabatan.id))
      .where(eq(users.id, id))
      .limit(1);

    if (foundUsers.length === 0) {
      return null;
    }

    return sanitizeUser(foundUsers[0]!);
  }
}
