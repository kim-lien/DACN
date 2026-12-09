import type { ReactNode } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import Header from "../Header";
import Footer from "../Footer";
import RoleGuard from "../RoleGuard";
const links = [
  ["/customer/my-orders", "Đơn hàng"],
  ["/customer/rentals", "Cây đang thuê"],
  ["/customer/care", "Lịch chăm sóc"],
  ["/customer/locations", "Bản đồ"],
  ["/customer/addresses", "Địa chỉ"],
  ["/customer/after-sales", "Hỗ trợ"],
  ["/customer/notifications", "Thông báo"],
  ["/customer/profile", "Hồ sơ"],
];
export default function CustomerLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <RoleGuard allowedRoles={["Khách hàng"]}>
      <Head>
        <title>{title} | NHAI’s Green</title>
      </Head>
      <div className="min-h-screen bg-[#f8faf5] text-[#294530]">
        <Header />
        <main className="mx-auto max-w-7xl px-5 py-8">
          <nav className="ops-customer-nav" aria-label="Tài khoản khách hàng">
            {links.map(([href, label]) => (
              <Link
                href={href}
                key={href}
                aria-current={
                  router.asPath.split("?")[0] === href ? "page" : undefined
                }
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="ops-title">
            <h1>{title}</h1>
          </div>
          {children}
        </main>
        <Footer />
      </div>
    </RoleGuard>
  );
}
