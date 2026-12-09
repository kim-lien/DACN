import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/router";
import { getUser, expireSession, hasValidSession } from "../api/client";
function subscribe(check: () => void) {
  const timer = window.setInterval(check, 15000);
  window.addEventListener("focus", check);
  window.addEventListener("storage", check);
  return () => {
    clearInterval(timer);
    window.removeEventListener("focus", check);
    window.removeEventListener("storage", check);
  };
}
function snapshot() {
  return hasValidSession() ? (sessionStorage.getItem("user") ?? "") : "";
}
export default function RoleGuard({
  children,
  allowedRoles,
}: {
  children: ReactNode;
  allowedRoles: string[];
}) {
  const router = useRouter(),
    roles = allowedRoles.join("|"),
    session = useSyncExternalStore(subscribe, snapshot, () => ""),
    user = session ? getUser() : null;
  useEffect(() => {
    const current = getUser();
    if (!current) {
      expireSession();
      return;
    }
    if (!roles.split("|").includes(current.TenVaiTro))
      void router.replace(
        current.TenVaiTro === "Quản trị viên"
          ? "/admin/support"
          : current.TenVaiTro === "Nhân viên"
            ? "/staff/support"
            : current.TenVaiTro==='Nhân viên giao nhận'?'/delivery/dashboard'
            : "/",
      );
  }, [router, roles, session]);
  return user && roles.split("|").includes(user.TenVaiTro) ? (
    <>{children}</>
  ) : (
    <div
      className="min-h-screen flex items-center justify-center"
      role="status"
    >
      Đang kiểm tra quyền truy cập...
    </div>
  );
}
