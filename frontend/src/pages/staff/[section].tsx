import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { api } from "../../api/client";
import ManagementLayout from "../../components/layout/ManagementLayout";
const labels: Record<string, string> = {
  MaSP: "Mã sản phẩm",
  TenSP: "Sản phẩm",
  TenKho: "Kho",
  SoLuongTon: "Tổng kho",
  SoLuongDangThue: "Đang thuê",
  SoLuongGiuCho: "Giữ chỗ",
  SoLuongKhaDung: "Khả dụng",
  MaKH: "Mã khách",
  HoTen: "Khách hàng",
  SDT: "Điện thoại",
  Email: "Email",
};
export default function StaffDirectory() {
  const {query}=useRouter();
  return <StaffDirectoryContent key={String(query.section??'')}/>;
}
function StaffDirectoryContent() {
  const { query } = useRouter(),
    section = String(query.section ?? ""),
    title =
      section === "inventory" ? "Kiểm tra tồn kho" : "Khách hàng phụ trách";
  const [rows, setRows] = useState<Record<string, string | number>[]>([]),
    [search, setSearch] = useState(""),
    [q, setQ] = useState(""),
    [error, setError] = useState(""),
    [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    if (["inventory", "customers"].includes(section))
      api<Record<string, string | number>[]>(
        `/staff/directory/${section}?q=${encodeURIComponent(q)}`,
      )
        .then((data) => {
          if (active) {
            setRows(data);
            setError("");
            setLoaded(true);
          }
        })
        .catch((e) => {
          if (active) {
            setError(e instanceof Error ? e.message : "Không tải được dữ liệu");
            setLoaded(true);
          }
        });
    return () => {
      active = false;
    };
  }, [section, q]);
  return (
    <ManagementLayout role="staff" title={title}>
      <Head>
        <title>{title} | NHAI’s Green</title>
      </Head>
      <main className="min-w-0 flex-1 px-5 py-8 text-[#294530]">
        <div className="manager-title">
          <h1>{title}</h1>
          <p>
            {section === "inventory"
              ? "Số cây khả dụng đã trừ cây đang thuê và giữ chỗ."
              : "Thông tin khách hàng từ các yêu cầu và đơn được phân công cho bạn."}
          </p>
        </div>
        <form
          className="manager-card manager-toolbar"
          onSubmit={(e) => {
            e.preventDefault();
            setQ(search);
          }}
        >
          <input
            className="manager-input"
            aria-label="Tìm kiếm"
            placeholder="Tìm tên hoặc số điện thoại…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button className="manager-button">Tìm kiếm</button>
        </form>
        {error && (
          <p role="alert" className="manager-notice manager-error">
            {error}
          </p>
        )}
        {!loaded ? (
          <p>Đang tải…</p>
        ) : (
          <div className="manager-card overflow-x-auto">
            {rows.length ? (
              <table className="manager-table">
                <thead>
                  <tr>
                    {Object.keys(rows[0]).map((k) => (
                      <th key={k}>{labels[k] ?? k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i}>
                      {Object.entries(row).map(([k, v]) => (
                        <td key={k}>{v ?? "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="p-8 text-center text-gray-500">
                Không có dữ liệu phù hợp.
              </p>
            )}
          </div>
        )}
      </main>
    </ManagementLayout>
  );
}
