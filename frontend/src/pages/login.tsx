
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import AuthLayout from '../components/auth/AuthLayout';
import PasswordField from '../components/auth/PasswordField';
import styles from '../components/auth/AuthLayout.module.css';
import { api, LoginUser } from '../api/client';

type LoginResponse = {
  accessToken: string;
  user: LoginUser;
};

export default function LoginPage() {
  const router = useRouter();

  const [tenDangNhap, setTenDangNhap] = useState('');
  const [matKhau, setMatKhau] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const result = await api<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          tenDangNhap,
          matKhau,
        }),
      });

      sessionStorage.setItem('token', result.accessToken);
      sessionStorage.setItem('user', JSON.stringify(result.user));

     const back=typeof router.query.returnTo==='string'?router.query.returnTo:'';
     if(back.startsWith('/')&&!back.startsWith('//')&&!back.includes('\\')&&!back.startsWith('/login')) {await router.replace(back);}
     else if (result.user.TenVaiTro === 'Quản trị viên') {
  await router.replace('/admin/support');
} else if (result.user.TenVaiTro === 'Nhân viên') {
  await router.replace('/staff/support');
} else if(result.user.TenVaiTro==='Nhân viên giao nhận'){
  await router.replace('/delivery/dashboard');
} else {
  await router.replace('/');
}
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể đăng nhập',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout mode="login">
      <form onSubmit={handleLogin} className={styles.form} aria-label="Đăng nhập">
        {router.query.registered === '1' && (
          <p className={styles.notice} role="status">Đăng ký thành công. Bạn có thể đăng nhập ngay.</p>
        )}
        {router.query.expired === '1' && (
          <p className={styles.notice} role="status">Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.</p>
        )}
        <div className={styles.field}>
          <label htmlFor="username">Tên đăng nhập <span aria-hidden="true">*</span></label>
          <input id="username" type="text" autoComplete="username" required maxLength={50}
            value={tenDangNhap} onChange={(event) => setTenDangNhap(event.target.value)}
            placeholder="Nhập tên đăng nhập" />
        </div>
        <PasswordField id="password" label="Mật khẩu" value={matKhau}
          onChange={setMatKhau} autoComplete="current-password" />
        <div className={styles.forgot}>
          <Link href="/forgot-password">Quên mật khẩu?</Link>
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button type="submit" disabled={loading} className={styles.submit}>
          {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>
      <p className={styles.switch}>
        Chưa có tài khoản? <Link href="/register">Đăng ký ngay</Link>
      </p>
    </AuthLayout>
  );
}
