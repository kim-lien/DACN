import Head from "next/head";
import { useRouter } from "next/router";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../../api/client";
import ManagementLayout from "../../components/layout/ManagementLayout";
type Field = {
  key: string;
  label: string;
  type: string;
  required: boolean;
  options?: string[];
  ref?: string;
  min?: number;
  max?: number;
};
type Row = Record<string, string | number | null>;
type Data = {
  title: string;
  id: string;
  fields: Field[];
  readonly: string[];
  rows: Row[];
  count: number;
  page: number;
  refs: Record<string, { value: number; label: string }[]>;
};
const names: Record<string, string> = {
  SoLuongDangThue: "Đang thuê",
  SoLuongGiuCho: "Giữ chỗ",
  SoLuongKhaDung: "Có thể bán/thuê",
  Thang: "Tháng",
  DongTienRong: "Dòng tiền ròng",
  DoanhThu: "Doanh thu",
  TenSP: "Sản phẩm",
  TenKho: "Kho",
  TrangThai: "Trạng thái",
  SoLuong: "Số lượng",
};
function display(value: unknown) {
  if (value === null || value === undefined) return "—";
  if (typeof value === "number") return value.toLocaleString("vi-VN");
  return String(value);
}
function dateInput(value: unknown, type: string) {
  if (!value) return "";
  if (type === "date") return String(value).slice(0, 10);
  if (type === "datetime-local")
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .format(new Date(String(value)))
      .replace(" ", "T");
  return String(value);
}
export default function AdminSection() {
  const router=useRouter();
  return <AdminManager key={String(router.query.section??'')}/>;
}
function AdminManager() {
  const router = useRouter(),
    section =
      typeof router.query.section === "string" ? router.query.section : "";
  const [data, setData] = useState<Data | null>(null),
    [search, setSearch] = useState(""),
    [q, setQ] = useState(""),
    [page, setPage] = useState(1),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [edit, setEdit] = useState<Row | null | undefined>(),
    [form, setForm] = useState<Record<string, string | number>>({}),
    [busy, setBusy] = useState(false);
  const [report, setReport] = useState<Record<string, Row[]> | null>(null);
  const load = useCallback(() => {
    if (!section) return Promise.resolve();
    const task=section==='reports'?api<Record<string,Row[]>>('/admin/manage/reports').then(result=>{setReport(result);setData(null);}):api<Data>(`/admin/manage/${section}?q=${encodeURIComponent(q)}&page=${page}`).then(result=>{setData(result);setReport(null);});
    return task.then(()=>setError('')).catch(e=>setError(e instanceof Error?e.message:'Không tải được dữ liệu')).finally(()=>setLoading(false));
  }, [section, q, page]);
  useEffect(() => {
    void load();
  }, [load]);
  function open(row: Row | null) {
    if (!data) return;
    setEdit(row);
    setError("");
    setForm(
      Object.fromEntries(
        data.fields.map((f) => [
          f.key,
          f.type === "password"
            ? ""
            : f.type === "checkbox"
              ? Number(row?.[f.key] ?? 1)
              : f.type === "select"
                ? (row?.[f.key] ?? f.options?.[0] ?? "")
                : dateInput(row?.[f.key], f.type),
        ]),
      ),
    );
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!data || busy) return;
    setBusy(true);
    setError("");
    try {
      const body: Record<string, unknown> = { ...form };
      for (const f of data.fields) {
        if (f.type === "number")
          body[f.key] = form[f.key] === "" ? null : Number(form[f.key]);
        if (f.type === "password" && !form[f.key]) delete body[f.key];
        if (edit && f.key === "TenDangNhap") delete body[f.key];
      }
      await api(`/admin/manage/${section}${edit ? "/" + edit[data.id] : ""}`, {
        method: edit ? "PATCH" : "POST",
        body: JSON.stringify(body),
      });
      setEdit(undefined);
      setNotice("Đã lưu thay đổi.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được dữ liệu");
    } finally {
      setBusy(false);
    }
  }
  const columns = data
    ? [
        data.id,
        ...data.fields
          .filter(
            (f) =>
              !["password", "textarea"].includes(f.type) &&
              f.key !== "HinhAnh" &&
              f.key !== "TenDangNhap",
          )
          .map((f) => f.key),
        ...data.readonly,
      ]
    : [];
  return (
    <ManagementLayout role="admin" title={section==='reports'?'Báo cáo':data?.title??'Quản trị'}>
      <Head>
        <title>
          {section === "reports" ? "Báo cáo" : (data?.title ?? "Quản trị")} |
          NHAI’s Green
        </title>
      </Head>
      <main className="min-w-0 flex-1 px-5 py-8 text-[#294530]">
        <div className="manager-title">
          <p>Không gian quản trị / {data?.title ?? "Báo cáo"}</p>
          <h1>
            {section === "reports"
              ? "Báo cáo hoạt động"
              : (data?.title ?? "Quản lý dữ liệu")}
          </h1>
          <p>
            {section === "inventory"
              ? "Theo dõi lượng thực tế, giữ chỗ và cây đang thuê theo từng kho."
              : "Dữ liệu được cập nhật trực tiếp từ hệ thống."}
          </p>
        </div>
        {notice && (
          <p role="status" className="manager-notice">
            {notice}
          </p>
        )}
        {error && edit === undefined && (
          <p role="alert" className="manager-notice manager-error">
            {error} <button onClick={load}>Thử lại</button>
          </p>
        )}
        {section !== "reports" && (
          <form
            className="manager-card manager-toolbar"
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setQ(search);
            }}
          >
            <input
              aria-label="Tìm kiếm"
              className="manager-input"
              placeholder="Tìm mã, tên hoặc nội dung…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button className="manager-button">Tìm kiếm</button>
            <button type="button" className="manager-button" onClick={load}>
              Làm mới
            </button>
            <button
              type="button"
              disabled={!data}
              className="manager-button manager-primary"
              style={{ marginLeft: "auto" }}
              onClick={() => open(null)}
            >
              + Thêm mới
            </button>
          </form>
        )}
        {loading ? (
          <p role="status">Đang tải dữ liệu…</p>
        ) : report ? (
          <div className="manager-report">
            {Object.entries(report).map(([key, rows]) => (
              <section key={key} className="manager-card">
                <h2>
                  {
                    (
                      {
                        revenue: "Thu chi theo tháng",
                        stock: "Sản phẩm sắp hết",
                        tickets: "Tình trạng yêu cầu",
                      } as Record<string, string>
                    )[key]
                  }
                </h2>
                {key === "revenue" && (
                  <p className="text-sm text-gray-500 mb-4">
                    Doanh thu gồm tiền hàng, thuê, dịch vụ và bồi thường đã thu.
                    Dòng tiền ròng gồm cọc và các khoản hoàn đã xác nhận.
                  </p>
                )}
                {rows.length ? (
                  <div className="overflow-x-auto">
                    <table className="manager-table">
                      <thead>
                        <tr>
                          {Object.keys(rows[0]).map((k) => (
                            <th key={k}>{names[k] ?? k}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r, i) => (
                          <tr key={i}>
                            {Object.values(r).map((v, j) => (
                              <td key={j}>{display(v)}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p>Chưa có dữ liệu.</p>
                )}
              </section>
            ))}
          </div>
        ) : (
          data && (
            <div className="manager-card">
              <div className="overflow-x-auto">
                <table className="manager-table">
                  <thead>
                    <tr>
                      {columns.map((k) => (
                        <th key={k}>
                          {k === data.id
                            ? "Mã"
                            : (data.fields.find((f) => f.key === k)?.label ??
                              names[k] ??
                              k)}
                        </th>
                      ))}
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row) => (
                      <tr key={row[data.id]}>
                        {columns.map((k) => {
                          const field = data.fields.find((f) => f.key === k);
                          return (
                            <td key={k} title={String(row[k] ?? "")}>
                              {field?.type === "checkbox"
                                ? Number(row[k])
                                  ? "Có"
                                  : "Không"
                                : field?.ref
                                  ? (data.refs[field.ref]?.find(
                                      (r) => r.value === row[k],
                                    )?.label ?? display(row[k]))
                                  : display(row[k])}
                            </td>
                          );
                        })}
                        <td>
                          <button
                            className="manager-button"
                            onClick={() => open(row)}
                          >
                            Chỉnh sửa
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.rows.length && (
                  <p className="p-8 text-center text-gray-500">
                    Không có kết quả phù hợp.
                  </p>
                )}
              </div>
              <div className="manager-pagination">
                <span>
                  {data.count} kết quả · Trang {page}/
                  {Math.max(1, Math.ceil(data.count / 20))}
                </span>
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  ← Trước
                </button>
                <button
                  disabled={page * 20 >= data.count}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Sau →
                </button>
              </div>
            </div>
          )
        )}
        {edit !== undefined && data && (
          <div className="manager-overlay">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="editor-title"
              className="manager-panel"
            >
              <div className="flex justify-between">
                <h2 id="editor-title">
                  {edit ? "Chỉnh sửa" : "Thêm mới"} · {data.title}
                </h2>
                <button
                  aria-label="Đóng"
                  disabled={busy}
                  onClick={() => setEdit(undefined)}
                >
                  ✕
                </button>
              </div>
              <form className="manager-form" onSubmit={save}>
                {data.fields.map((field) => (
                  <label key={field.key}>
                    {field.label}
                    {field.required ? " *" : ""}
                    {field.type === "select" || field.ref ? (
                      <select
                        required={field.required}
                        disabled={
                          !!edit && section === "inventory" && !!field.ref
                        }
                        value={form[field.key] ?? ""}
                        onChange={(e) =>
                          setForm((v) => ({
                            ...v,
                            [field.key]: e.target.value,
                          }))
                        }
                      >
                        <option value="">Chọn…</option>
                        {field.ref
                          ? data.refs[field.ref]?.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))
                          : field.options?.map((o) => (
                              <option key={o}>{o}</option>
                            ))}
                      </select>
                    ) : field.type === "textarea" ? (
                      <textarea
                        value={form[field.key] ?? ""}
                        onChange={(e) =>
                          setForm((v) => ({
                            ...v,
                            [field.key]: e.target.value,
                          }))
                        }
                      />
                    ) : (
                      <input
                        type={field.type}
                        required={
                          field.type === "password"
                            ? !edit && ["customers", "staff", "delivery-staff"].includes(section)
                            : field.required &&
                              !(edit && field.key === "TenDangNhap")
                        }
                        disabled={!!edit && field.key === "TenDangNhap"}
                        min={field.min ?? 0}
                        max={field.max}
                        step={field.type === "number" ? "any" : undefined}
                        checked={
                          field.type === "checkbox"
                            ? !!form[field.key]
                            : undefined
                        }
                        value={
                          field.type === "checkbox"
                            ? undefined
                            : (form[field.key] ?? "")
                        }
                        onChange={(e) =>
                          setForm((v) => ({
                            ...v,
                            [field.key]:
                              field.type === "checkbox"
                                ? Number(e.target.checked)
                                : e.target.value,
                          }))
                        }
                      />
                    )}
                  </label>
                ))}
                {section === "inventory" && (
                  <label>
                    Lý do điều chỉnh *
                    <textarea
                      required
                      maxLength={500}
                      value={form.reason ?? ""}
                      onChange={(e) =>
                        setForm((v) => ({ ...v, reason: e.target.value }))
                      }
                    />
                  </label>
                )}
                {error && (
                  <p role="alert" className="manager-notice manager-error">
                    {error}
                  </p>
                )}
                <div className="manager-actions">
                  <button
                    type="button"
                    className="manager-button"
                    disabled={busy}
                    onClick={() => setEdit(undefined)}
                  >
                    Hủy
                  </button>
                  <button
                    className="manager-button manager-primary"
                    disabled={busy}
                  >
                    {busy ? "Đang lưu…" : "Lưu thay đổi"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
      </main>
    </ManagementLayout>
  );
}
