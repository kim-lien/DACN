import type { ReactNode } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import Header from '../Header';
import Footer from '../Footer';
import styles from './AuthLayout.module.css';

type Props = {
  mode: 'login' | 'register';
  children: ReactNode;
};

export default function AuthLayout({ mode, children }: Props) {
  const registering = mode === 'register';

  return (
    <div className={styles.site}>
      <Head>
        <title>{registering ? 'Đăng ký' : 'Đăng nhập'} | NHAI&apos;s Green</title>
        <meta name="description" content="Đồng hành cùng NHAI's Green. Theo dõi yêu cầu, lịch chăm sóc và bảo hành cho cây của bạn." />
      </Head>
      <Header />
      <main className={styles.page}>
        <div className={styles.shell}>
          <aside className={styles.brandPanel} aria-label="NHAI's Green">
            <Link href="/" className={styles.brand} aria-label="NHAI's Green — về trang chủ">
              <strong>NHAI’s Green</strong>
              <span>CỔNG HẬU MÃI &amp; BẢO HÀNH</span>
            </Link>
            <div className={styles.brandStory}>
              <span className={styles.tag}>ĐỒNG HÀNH CÙNG SẮC XANH</span>
              <h2>{registering ? <>Một tài khoản.<br />Trọn vẹn an tâm.</> : <>Chào mừng trở lại.<br />Tiếp nối sắc xanh.</>}</h2>
              <p>Theo dõi yêu cầu, lịch chăm sóc và bảo hành<br className={styles.desktopBreak} /> cho mọi đơn mua, thuê cây của bạn.</p>
              <ol className={styles.benefits}>
                <li><span>01</span>Tiếp nhận từ mọi kênh</li>
                <li><span>02</span>Tiến độ minh bạch, dễ theo dõi</li>
                <li><span>03</span>Chăm sóc tận tâm, đúng hẹn</li>
              </ol>
            </div>
            <p className={styles.brandFooter}>MUA CÂY&nbsp; / &nbsp;THUÊ CÂY&nbsp; / &nbsp;CHĂM SÓC</p>
          </aside>
          <section className={styles.content} aria-labelledby="auth-title">
            <span className={styles.language}>Tiếng Việt</span>
            <div className={styles.formArea}>
              <header className={styles.heading}>
                <p>{registering ? 'BẮT ĐẦU CÙNG NHAI’S GREEN' : 'KẾT NỐI CÙNG NHAI’S GREEN'}</p>
                <h1 id="auth-title">{registering ? 'Tạo tài khoản mới' : 'Đăng nhập tài khoản'}</h1>
                <span>{registering ? 'Đăng ký để gửi và theo dõi yêu cầu hỗ trợ.' : 'Đăng nhập để tiếp tục chăm sóc không gian xanh.'}</span>
              </header>
              {children}
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
