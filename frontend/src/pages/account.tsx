import { useState, type FormEvent } from "react";
import Head from "next/head";
import Link from "next/link";
import Header from "../components/Header";
import Footer from "../components/Footer";
import RoleGuard from "../components/RoleGuard";
import { api, getUser, logout } from "../api/client";
import {
  Notice,
  Panel,
  todayISO,
  useRemote,
} from "../components/operations/shared";
type Profile = {
  HoTen: string;
  Email: string;
  SDT: string | null;
  TenDangNhap: string;
  TenVaiTro: string;
  NgaySinh: string | null;
  GioiTinh: string | null;
};
export default function AccountPage() {
  return (
    <RoleGuard
      allowedRoles={[
        "Khách hàng",
        "Quản trị viên",
        "Nhân viên",
        "Nhân viên giao nhận",
      ]}
    >
      <AccountContent />
    </RoleGuard>
  );
}
function AccountContent() {
  const remote = useRemote<Profile>("/account");
  return (
    <>
      <Head>
        <title>Hồ sơ cá nhân | NHAI’s Green</title>
      </Head>
      <div className="min-h-screen bg-[#f8faf5] text-[#294530]">
        <Header />
        <main className="mx-auto max-w-5xl px-5 py-10">
          <div className="ops-title">
            <h1>Hồ sơ cá nhân</h1>
            <p>Cập nhật thông tin liên hệ và bảo vệ tài khoản của bạn.</p>
          </div>
          {remote.error && <Notice error>{remote.error}</Notice>}
          {remote.data ? (
            <div className="ops-two-columns">
              <ProfileForm profile={remote.data} onSaved={remote.reload} />
              <PasswordForm />
            </div>
          ) : (
            <p>Đang tải hồ sơ…</p>
          )}
          {remote.data?.TenVaiTro === "Khách hàng" && (
            <div className="ops-toolbar mt-6">
              <Link className="ops-button" href="/customer/addresses">
                Quản lý địa chỉ
              </Link>
              <Link className="ops-button" href="/customer/rentals">
                Cây đang thuê
              </Link>
              <Link className="ops-button" href="/customer/notifications">
                Thông báo
              </Link>
              <Link className="ops-button" href="/customer/after-sales">
                Yêu cầu hỗ trợ
              </Link>
            </div>
          )}
        </main>
        <Footer />
      </div>
    </>
  );
}
function ProfileForm({
  profile,
  onSaved,
}: {
  profile: Profile;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
      hoTen: profile.HoTen,
      email: profile.Email,
      sdt: profile.SDT ?? "",
      ngaySinh: profile.NgaySinh?.slice(0, 10) ?? "",
      gioiTinh: profile.GioiTinh ?? "",
    }),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/account", { method: "PATCH", body: JSON.stringify(form) });
      const user = getUser();
      if (user) {
        sessionStorage.setItem(
          "user",
          JSON.stringify({ ...user, HoTen: form.hoTen, Email: form.email }),
        );
        window.dispatchEvent(new Event("storage"));
      }
      setMessage("Đã cập nhật hồ sơ.");
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không cập nhật được hồ sơ");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="Thông tin của tôi">
      <p className="ops-muted">
        {profile.TenDangNhap} · {profile.TenVaiTro}
      </p>
      <form className="ops-form" onSubmit={save}>
        <label>
          Họ tên *
          <input
            className="ops-input"
            required
            maxLength={100}
            value={form.hoTen}
            onChange={(e) => setForm((v) => ({ ...v, hoTen: e.target.value }))}
          />
        </label>
        <label>
          Email *
          <input
            className="ops-input"
            type="email"
            required
            maxLength={150}
            value={form.email}
            onChange={(e) => setForm((v) => ({ ...v, email: e.target.value }))}
          />
        </label>
        <label>
          Điện thoại
          <input
            className="ops-input"
            type="tel"
            pattern="0[0-9]{9}"
            value={form.sdt}
            onChange={(e) => setForm((v) => ({ ...v, sdt: e.target.value }))}
          />
        </label>
        {profile.TenVaiTro === "Khách hàng" && (
          <>
            <label>
              Ngày sinh
              <input
                className="ops-input"
                type="date"
                max={todayISO()}
                value={form.ngaySinh}
                onChange={(e) =>
                  setForm((v) => ({ ...v, ngaySinh: e.target.value }))
                }
              />
            </label>
            <label>
              Giới tính
              <select
                className="ops-input"
                value={form.gioiTinh}
                onChange={(e) =>
                  setForm((v) => ({ ...v, gioiTinh: e.target.value }))
                }
              >
                <option value="">Chưa chọn</option>
                {["Nam", "Nữ", "Khác"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {error && <Notice error>{error}</Notice>}
        {message && <Notice>{message}</Notice>}
        <button className="ops-button ops-primary" disabled={busy}>
          {busy ? "Đang lưu…" : "Lưu thông tin"}
        </button>
      </form>
    </Panel>
  );
}
function PasswordForm() {
  const [old, setOld] = useState(""),
    [next, setNext] = useState(""),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    if (next !== confirm) {
      setError("Mật khẩu xác nhận không khớp.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api("/account/password", {
        method: "PATCH",
        body: JSON.stringify({ matKhauCu: old, matKhauMoi: next }),
      });
      logout();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không đổi được mật khẩu");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="Đổi mật khẩu">
      <p className="ops-muted">
        Sau khi đổi, các phiên đăng nhập cũ hết hiệu lực. Bạn cần đăng nhập lại.
      </p>
      <form className="ops-form" onSubmit={save}>
        <label>
          Mật khẩu hiện tại
          <input
            className="ops-input"
            required
            type="password"
            autoComplete="current-password"
            value={old}
            onChange={(e) => setOld(e.target.value)}
          />
        </label>
        <label>
          Mật khẩu mới
          <input
            className="ops-input"
            required
            type="password"
            autoComplete="new-password"
            minLength={10}
            maxLength={72}
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </label>
        <label>
          Nhập lại mật khẩu mới
          <input
            className="ops-input"
            required
            type="password"
            autoComplete="new-password"
            minLength={10}
            maxLength={72}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </label>
        {error && <Notice error>{error}</Notice>}
        <button className="ops-button ops-primary" disabled={busy}>
          Đổi mật khẩu
        </button>
      </form>
    </Panel>
  );
}
