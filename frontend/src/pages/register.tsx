
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import AuthLayout from '../components/auth/AuthLayout';
import PasswordField from '../components/auth/PasswordField';
import styles from '../components/auth/AuthLayout.module.css';
import { api } from '../api/client';

export default function RegisterPage() {
  const router = useRouter();

  const [hoTen, setHoTen] = useState('');
  const [tenDangNhap, setTenDangNhap] = useState('');
  const [email, setEmail] = useState('');
  const [sdt, setSdt] = useState('');
  const [matKhau, setMatKhau] = useState('');
  const [xacNhanMatKhau, setXacNhanMatKhau] = useState('');
  const [confirmationTouched, setConfirmationTouched] = useState(false);
  const mismatch = confirmationTouched && xacNhanMatKhau !== matKhau;
  const confirmationError = mismatch ? 'Mật khẩu xác nhận không khớp. Vui lòng nhập lại.' : undefined;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setConfirmationTouched(true);

    if (matKhau !== xacNhanMatKhau) {
      return;
    }

    if (matKhau.length < 10) {
    setError('Mật khẩu cần ít nhất 10 ký tự');
    return;
    }

    setLoading(true);

    try {
      await api('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          hoTen,
          tenDangNhap,
          email,
          sdt,
          matKhau,
        }),
      });

      await router.push('/login?registered=1');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Đăng ký không thành công',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout mode="register">
      <form onSubmit={handleRegister} className={styles.form} aria-label="Đăng ký tài khoản">
        <div className={styles.field}>
          <label htmlFor="full-name">Họ và tên <span aria-hidden="true">*</span></label>
          <input id="full-name" required maxLength={100} autoComplete="name" value={hoTen}
            onChange={(event) => setHoTen(event.target.value)} placeholder="Nhập họ và tên" />
        </div>
        <div className={styles.field}>
          <label htmlFor="username">Tên đăng nhập <span aria-hidden="true">*</span></label>
          <input id="username" required minLength={3} maxLength={50} pattern="[a-zA-Z0-9_]+"
            title="Từ 3 đến 50 ký tự, chỉ dùng chữ không dấu, số và dấu gạch dưới"
            autoComplete="username" value={tenDangNhap}
            onChange={(event) => setTenDangNhap(event.target.value)} placeholder="Chọn tên đăng nhập" />
        </div>
        <div className={styles.field}>
          <label htmlFor="email">Email <span aria-hidden="true">*</span></label>
          <input id="email" required type="email" maxLength={150} autoComplete="email" value={email}
            onChange={(event) => setEmail(event.target.value)} placeholder="ban@email.com" />
        </div>
        <div className={styles.field}>
          <label htmlFor="phone">Số điện thoại <small>(không bắt buộc)</small></label>
          <input id="phone" type="tel" autoComplete="tel" inputMode="tel" value={sdt}
            onChange={(event) => setSdt(event.target.value)} placeholder="Nhập số điện thoại" />
        </div>
        <PasswordField id="password" label="Mật khẩu" value={matKhau}
          onChange={setMatKhau} autoComplete="new-password" minLength={10} />
        <PasswordField id="confirm-password" label="Xác nhận mật khẩu" value={xacNhanMatKhau}
          onChange={(value) => { setXacNhanMatKhau(value); setConfirmationTouched(true); }}
          autoComplete="new-password" minLength={10} error={confirmationError} />
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button type="submit" disabled={loading} className={styles.submit}>
          {loading ? 'Đang tạo tài khoản...' : 'Đăng ký'}
        </button>
      </form>
      <p className={styles.finePrint}>
        Tài khoản giúp bạn gửi yêu cầu hỗ trợ, theo dõi lịch chăm sóc<br />
        và quyền lợi bảo hành tại NHAI’s Green.
      </p>
      <p className={styles.switch}>
        Đã có tài khoản? <Link href="/login">Đăng nhập</Link>
      </p>
    </AuthLayout>
  );
}
