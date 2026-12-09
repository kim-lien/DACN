export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export type LoginUser = {
  MaNguoiDung: number;
  HoTen: string;
  TenDangNhap: string;
  Email: string;
  TenVaiTro: string;
  MaKH: number | null;
  MaNV: number | null;
};

export function getUser(): LoginUser | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    if (!hasValidSession()) return null;
    const value = sessionStorage.getItem("user");
    return value ? (JSON.parse(value) as LoginUser) : null;
  } catch {
    return null;
  }
}

export function hasValidSession(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const token = sessionStorage.getItem("token");
    if (!token) return false;
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    return typeof payload.exp === "number" && payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export function expireSession(): void {
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("user");
  const back = window.location.pathname + window.location.search;
  if (window.location.pathname !== "/login")
    window.location.replace(
      "/login?expired=1&returnTo=" + encodeURIComponent(back),
    );
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export function logout(): void {
  sessionStorage.removeItem("token");
  sessionStorage.removeItem("user");
  window.location.replace("/login");
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token =
    typeof window !== "undefined" ? sessionStorage.getItem("token") : null;

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    if (
      response.status === 401 &&
      token &&
      !path.startsWith("/auth/") &&
      !options.signal?.aborted &&
      sessionStorage.getItem("token") === token
    )
      expireSession();
    const message = result?.message;

    throw new ApiError(
      Array.isArray(message)
        ? message.join(", ")
        : typeof message === "string"
          ? message
          : `Lỗi HTTP ${response.status}`,
      response.status,
    );
  }

  return result as T;
}
