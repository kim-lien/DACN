import Image from "next/image";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api } from "../../api/client";
export type Row = Record<string, string | number | boolean | null>;
export function useRemote<T>(path: string | null) {
  const [result, setResult] = useState<{
      path: string | null;
      revision: number;
      data: T | null;
      error: string;
    }>({ path: null, revision: -1, data: null, error: "" }),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    if (path)
      api<T>(path, { signal: controller.signal })
        .then((data) => {
          if (active) setResult({ path, revision, data, error: "" });
        })
        .catch((e) => {
          if (active)
            setResult((previous) => ({
              path,
              revision,
              data: previous.path === path ? previous.data : null,
              error: e instanceof Error ? e.message : "Không tải được dữ liệu",
            }));
        });
    return () => {
      active = false;
      controller.abort();
    };
  }, [path, revision]);
  const reload = useCallback(() => {
    setRevision((v) => v + 1);
  }, []);
  return {
    data: result.path === path ? result.data : null,
    error:
      result.path === path && result.revision === revision ? result.error : "",
    loading: !!path && (result.path !== path || result.revision !== revision),
    reload,
  };
}
export function dateTime(value: unknown, onlyDate = false) {
  if (!value) return "—";
  const text = String(value),
    date = new Date(
      /^\d{4}-\d{2}-\d{2}$/.test(text) ? text + "T00:00:00+07:00" : text,
    );
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(onlyDate ? {} : { hour: "2-digit", minute: "2-digit" }),
  }).format(date);
}
export function localInput(value: unknown) {
  if (!value) return "";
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
}
export function todayISO() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export function Status({ value }: { value: unknown }) {
  const text = String(value ?? "—");
  const mode = ["Thất bại", "Từ chối", "Ngừng sử dụng", "Đã hủy"].includes(text)
    ? "danger"
    : [
          "Chờ nhận",
          "Chờ xác nhận",
          "Chờ kiểm tra",
          "Chờ duyệt",
          "Bảo dưỡng",
          "Chờ nhận kho",
        ].includes(text)
      ? "warning"
      : ["Hoàn tất", "Đã trả", "Đã giao", "Trong kho", "Đã duyệt"].includes(
            text,
          )
        ? "success"
        : "info";
  return <span className={`ops-status ${mode}`}>{text}</span>;
}
export function Notice({
  error,
  children,
}: {
  error?: boolean;
  children: ReactNode;
}) {
  return (
    <p
      role={error ? "alert" : "status"}
      className={`ops-notice ${error ? "ops-error" : ""}`}
    >
      {children}
    </p>
  );
}
export function Panel({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <section className="ops-card">
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}
export function Modal({
  title,
  children,
  onClose,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="ops-dialog"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="ops-dialog-content">
        <header>
          <h2 id={id}>{title}</h2>
          <button
            type="button"
            disabled={busy}
            aria-label="Đóng"
            onClick={onClose}
          >
            ✕
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Timeline({ events }: { events: Row[] }) {
  return events.length ? (
    <ol className="ops-timeline">
      {events.map((event, i) => (
        <li key={String(event.MaLichSu ?? i)}>
          <strong>{String(event.NoiDung ?? "Cập nhật")}</strong>
          <small>
            {dateTime(event.ThoiGian)} · {event.HoTen ?? "Hệ thống"}
          </small>
        </li>
      ))}
    </ol>
  ) : (
    <p className="ops-muted">Chưa có lịch sử cập nhật.</p>
  );
}
export function DataTable({
  columns,
  rows,
  onRow,
}: {
  columns: { key: string; label: string; render?: (row: Row) => ReactNode }[];
  rows: Row[];
  onRow?: (row: Row) => void;
}) {
  return (
    <div className="ops-table-wrap">
      <table className="ops-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key}>{c.label}</th>
            ))}
            {onRow && <th>Thao tác</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <td key={c.key}>
                  {c.render ? c.render(row) : String(row[c.key] ?? "—")}
                </td>
              ))}
              {onRow && (
                <td>
                  <button className="ops-button" onClick={() => onRow(row)}>
                    Xem chi tiết
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="ops-empty">Không có dữ liệu phù hợp.</p>}
    </div>
  );
}
export async function photoData(file: File): Promise<string> {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 2097152
  )
    throw new Error("Chọn ảnh PNG, JPEG hoặc WebP tối đa 2 MB");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Không đọc được ảnh"));
    reader.readAsDataURL(file);
  });
}
export function Photos({
  endpoint,
  editable,
}: {
  endpoint: string;
  editable: boolean;
}) {
  const images =
      useRemote<{ MaAnh: number; dataUrl: string; ChuThich?: string }[]>(
        endpoint,
      ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function upload(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      await api(endpoint, {
        method: "POST",
        body: JSON.stringify({ dataUrl: await photoData(file) }),
      });
      images.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không gửi được ảnh");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ops-photos">
      {images.error && <Notice error>{images.error}</Notice>}
      {error && <Notice error>{error}</Notice>}
      <div className="ops-photo-grid">
        {images.data?.map((p) => (
          <a href={p.dataUrl} key={p.MaAnh} target="_blank" rel="noreferrer">
            <Image
              unoptimized
              src={p.dataUrl}
              alt={p.ChuThich || "Ảnh hiện trạng"}
              width={180}
              height={120}
            />
          </a>
        ))}
      </div>
      {editable && (
        <label className="ops-field">
          Ảnh hiện trạng (tối đa 2 MB)
          <input
            disabled={busy}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      )}
    </div>
  );
}
