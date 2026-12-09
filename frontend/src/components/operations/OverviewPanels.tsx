import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { api, API_URL } from "../../api/client";
import { formatMoney } from "../../lib/cart";
import MapView, { Coordinate, GeoPoint } from "../gis/MapView";
import LocationPicker from "../gis/LocationPicker";
import {
  DataTable,
  Notice,
  Panel,
  Row,
  Status,
  dateTime,
  useRemote,
  todayISO,
} from "./shared";
type Dashboard = {
  counts: Record<string, number>;
  personal: Record<string, number>;
  stock: Record<string, number> | null;
  care: Row[];
  tasks: Row[];
  appointments: Row[];
  expiring: Row[];
};
const countLabels: Record<string, string> = {
  customers: "Khách hàng",
  employees: "Nhân viên",
  products: "Sản phẩm",
  purchases: "Đơn mua",
  rentals: "Đơn thuê",
  tickets: "Yêu cầu đang mở",
  available: "Cây khả dụng",
  rented: "Cây đang thuê",
  maintenance: "Chờ kiểm tra/bảo dưỡng",
  reserved: "Cây giữ chỗ",
  assignedTasks: "Nhiệm vụ được giao",
  tasksToday: "Giao nhận hôm nay",
  inProgress: "Đang giao nhận",
  delivered: "Đã hoàn tất giao nhận",
  failed: "Giao nhận thất bại",
  pickups: "Cần thu hồi",
  careToday: "Chăm sóc hôm nay",
  careCompleted: "Đã chăm sóc",
  overdue: "Công việc quá hạn",
};
export function DashboardPanel({ role }: { role: string }) {
  const router = useRouter();
  const remote = useRemote<Dashboard>("/operations/dashboard");
  if (remote.error) return <Notice error>{remote.error}</Notice>;
  if (!remote.data) return <p role="status">Đang tải tổng quan…</p>;
  const d = remote.data,
    stats =
      role === "delivery"
        ? d.personal
        : {
            ...d.counts,
            ...(d.stock ?? {}),
            careToday: d.personal.careToday,
            overdue: d.personal.overdue,
          };
  return (
    <div className="ops-stack">
      <div className="ops-stats">
        {Object.entries(stats).map(([key, value]) => (
          <div className="ops-card" key={key}>
            <p className="ops-muted">{countLabels[key] ?? key}</p>
            <strong>{Number(value).toLocaleString("vi-VN")}</strong>
          </div>
        ))}
      </div>
      {role === "admin" && (
        <Panel title="Điều phối nhanh">
          <div className="ops-toolbar">
            <Link className="ops-button" href="/admin/delivery">
              Phân công giao nhận
            </Link>
            <Link className="ops-button" href="/admin/care">
              Lên lịch chăm sóc
            </Link>
            <Link className="ops-button" href="/admin/gis">
              Mở bản đồ vận hành
            </Link>
            <Link className="ops-button" href="/admin/reports">
              Xem báo cáo
            </Link>
          </div>
        </Panel>
      )}
      {role !== "delivery" && (
        <Panel title="Lịch chăm sóc sắp tới">
          <DataTable
            rows={d.care}
            columns={[
              { key: "MaDinhDanh", label: "Cây" },
              { key: "NoiDung", label: "Công việc" },
              {
                key: "NgayHen",
                label: "Thời gian",
                render: (r) => dateTime(r.NgayHen),
              },
              {
                key: "TrangThai",
                label: "Trạng thái",
                render: (r) => <Status value={r.TrangThai} />,
              },
            ]}
            onRow={() => {
              void router.push(
                `/${role === "customer" ? "customer" : role}/care`,
              );
            }}
          />
        </Panel>
      )}
      {(role === "delivery" || role === "admin") && (
        <Panel title="Nhiệm vụ giao nhận">
          <DataTable
            rows={d.tasks}
            columns={[
              { key: "MaCongViec", label: "Mã" },
              { key: "LoaiCongViec", label: "Loại công việc" },
              { key: "DiaChi", label: "Địa điểm" },
              {
                key: "NgayHen",
                label: "Lịch hẹn",
                render: (r) => dateTime(r.NgayHen),
              },
              {
                key: "TrangThai",
                label: "Trạng thái",
                render: (r) => <Status value={r.TrangThai} />,
              },
            ]}
            onRow={(r) => {
              window.location.href =
                role === "admin"
                  ? "/admin/delivery?id=" + r.MaCongViec
                  : "/delivery/tasks?id=" + r.MaCongViec;
            }}
          />
        </Panel>
      )}
      {role !== "delivery" && (
        <Panel title="Đơn thuê sắp/hết hạn">
          <DataTable
            rows={d.expiring}
            columns={[
              { key: "MaDT", label: "Đơn thuê" },
              { key: "TenKhachHang", label: "Khách hàng" },
              {
                key: "NgayKetThuc",
                label: "Ngày hết hạn",
                render: (r) => dateTime(r.NgayKetThuc, true),
              },
              {
                key: "TrangThai",
                label: "Trạng thái",
                render: (r) => <Status value={r.TrangThai} />,
              },
            ]}
            onRow={(r) => {
              window.location.href =
                role === "customer"
                  ? "/customer/rentals?id=" + r.MaDT
                  : `/${role}/rentals-detail?id=${r.MaDT}`;
            }}
          />
        </Panel>
      )}
      {d.appointments.length > 0 && (
        <Panel title="Lịch hẹn hỗ trợ/bảo hành">
          <DataTable
            rows={d.appointments}
            columns={[
              { key: "TieuDe", label: "Yêu cầu" },
              {
                key: "NgayHen",
                label: "Ngày hẹn",
                render: (r) => dateTime(r.NgayHen),
              },
              {
                key: "TrangThai",
                label: "Trạng thái",
                render: (r) => <Status value={r.TrangThai} />,
              },
            ]}
          />
        </Panel>
      )}
    </div>
  );
}
export function NotificationsPanel() {
  const remote = useRemote<{ unread: number; items: Row[] }>(
      "/operations/notifications",
    ),
    [error, setError] = useState("");
  async function read(id?: string | number) {
    try {
      await api("/operations/notifications/" + (id ?? "read-all"), {
        method: "PATCH",
      });
      remote.reload();
      window.dispatchEvent(new Event("nhai-notifications"));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Không cập nhật được thông báo",
      );
    }
  }
  return (
    <Panel>
      <div className="ops-toolbar">
        <p>{remote.data?.unread ?? 0} thông báo chưa đọc</p>
        <button className="ops-button" onClick={() => void read()}>
          Đánh dấu tất cả đã đọc
        </button>
        <button className="ops-button" onClick={remote.reload}>
          Làm mới
        </button>
      </div>
      {(remote.error || error) && (
        <Notice error>{remote.error || error}</Notice>
      )}
      <div className="ops-notification-list">
        {remote.data?.items.map((n) => (
          <article
            className={n.DaDoc ? "" : "unread"}
            key={String(n.MaThongBao)}
          >
            <div>
              <Link
                href={String(n.LienKet)}
                onClick={() => void read(String(n.MaThongBao))}
              >
                {String(n.TieuDe)}
              </Link>
              <p>{String(n.NoiDung)}</p>
              <small>{dateTime(n.NgayTao)}</small>
            </div>
            {!n.DaDoc && (
              <button
                className="ops-button"
                onClick={() => void read(String(n.MaThongBao))}
              >
                Đã đọc
              </button>
            )}
          </article>
        ))}
      </div>
      {remote.loading && <p>Đang tải…</p>}
      {remote.data && !remote.data.items.length && (
        <p className="ops-empty">Bạn chưa có thông báo.</p>
      )}
    </Panel>
  );
}
type Report = {
  from: string;
  to: string;
  counts: Record<string, number>;
  monthly: Row[];
  regions: Row[];
  tickets: Row[];
};
export function ReportsPanel() {
  const [from, setFrom] = useState(todayISO().slice(0, 4) + "-01-01"),
    [to, setTo] = useState(todayISO()),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [kind, setKind] = useState("monthly");
  const remote = useRemote<Report>("/operations/reports" + query);
  async function download() {
    setError("");
    try {
      const response = await fetch(
        API_URL +
          "/operations/reports/export" +
          (query || "?") +
          (query ? "&" : "") +
          "kind=" +
          kind,
        {
          headers: {
            Authorization: "Bearer " + sessionStorage.getItem("token"),
          },
        },
      );
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message ?? "Không xuất được báo cáo");
      }
      const url = URL.createObjectURL(await response.blob()),
        link = document.createElement("a");
      link.href = url;
      link.download = "bao-cao-" + kind + ".csv";
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không xuất được báo cáo");
    }
  }
  const labels: Record<string, string> = {
    DonMua: "Đơn mua",
    DonThue: "Đơn thuê",
    ChamSocHoanTat: "Chăm sóc hoàn tất",
    ChamSocQuaHan: "Chăm sóc quá hạn",
    GiaoNhanQuaHan: "Giao nhận quá hạn",
    CayDangThue: "Cây đang thuê",
    TongCay: "Tổng cây thuộc kho",
    TyLeSuDung: "Tỷ lệ sử dụng (%)",
  };
  const rows = remote.data?.monthly ?? [],
    maximum = Math.max(
      1,
      ...rows.map((r) => Number(r.DoanhThuBan) + Number(r.DoanhThuThue)),
    );
  return (
    <div className="ops-stack">
      <form
        className="ops-card ops-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery("?from=" + from + "&to=" + to);
        }}
      >
        <label className="ops-field">
          Từ ngày
          <input
            className="ops-input"
            required
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="ops-field">
          Đến ngày
          <input
            className="ops-input"
            required
            type="date"
            min={from}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <button className="ops-button ops-primary">Xem báo cáo</button>
        <select
          className="ops-input"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          aria-label="Loại xuất CSV"
        >
          <option value="monthly">Thu chi theo tháng</option>
          <option value="summary">Tổng hợp</option>
          <option value="regions">Khu vực</option>
          <option value="tickets">Hậu mãi</option>
        </select>
        <button type="button" className="ops-button" onClick={download}>
          Xuất CSV
        </button>
      </form>
      {(remote.error || error) && (
        <Notice error>{remote.error || error}</Notice>
      )}
      {remote.loading && <p>Đang tính báo cáo…</p>}
      {remote.data && (
        <>
          <div className="ops-stats">
            {Object.entries(remote.data.counts).map(([k, v]) => (
              <div key={k} className="ops-card">
                <p className="ops-muted">{labels[k] ?? k}</p>
                <strong>{Number(v).toLocaleString("vi-VN")}</strong>
              </div>
            ))}
          </div>
          <Panel title="Doanh thu mua và thuê theo tháng">
            <p className="ops-muted">
              Doanh thu đã thu, trừ hoàn tiền. Tiền cọc được thể hiện trong dòng
              tiền, không tính vào doanh thu. Chỉ số tồn kho và công việc quá
              hạn là tình trạng hiện tại.
            </p>
            <div
              className="ops-chart"
              role="img"
              aria-label="Biểu đồ doanh thu mua và thuê theo tháng"
            >
              {rows.map((r) => (
                <div key={String(r.Thang)}>
                  <span>{String(r.Thang)}</span>
                  <div className="ops-chart-track">
                    <i
                      style={{
                        width: `${(Math.max(0, Number(r.DoanhThuBan)) / maximum) * 100}%`,
                      }}
                      title={"Bán: " + formatMoney(Number(r.DoanhThuBan))}
                    />
                    <i
                      className="rental"
                      style={{
                        width: `${(Math.max(0, Number(r.DoanhThuThue)) / maximum) * 100}%`,
                      }}
                      title={"Thuê: " + formatMoney(Number(r.DoanhThuThue))}
                    />
                  </div>
                  <strong>
                    {formatMoney(
                      Number(r.DoanhThuBan) + Number(r.DoanhThuThue),
                    )}
                  </strong>
                </div>
              ))}
            </div>
            <p className="ops-muted">
              ■ Bán cây ·{" "}
              <span style={{ color: "#98b792" }}>
                ■ Thuê, dịch vụ và bồi thường
              </span>
            </p>
            <DataTable
              rows={rows}
              columns={[
                { key: "Thang", label: "Tháng" },
                {
                  key: "DoanhThuBan",
                  label: "Doanh thu bán",
                  render: (r) => formatMoney(Number(r.DoanhThuBan)),
                },
                {
                  key: "DoanhThuThue",
                  label: "Doanh thu thuê/dịch vụ",
                  render: (r) => formatMoney(Number(r.DoanhThuThue)),
                },
                {
                  key: "DongTienRong",
                  label: "Dòng tiền ròng",
                  render: (r) => formatMoney(Number(r.DongTienRong)),
                },
              ]}
            />
          </Panel>
          <Panel title="Cây đang thuê theo khu vực">
            <DataTable
              rows={remote.data.regions}
              columns={[
                { key: "KhuVuc", label: "Khu vực" },
                { key: "SoDonThue", label: "Đơn đang thuê" },
                { key: "SoCay", label: "Số cây" },
              ]}
            />
          </Panel>
          <Panel title="Yêu cầu hậu mãi và SLA">
            <DataTable
              rows={remote.data.tickets}
              columns={[
                { key: "NhomYeuCau", label: "Nhóm" },
                { key: "TrangThai", label: "Trạng thái" },
                { key: "SoLuong", label: "Số yêu cầu" },
                { key: "QuaHan", label: "Vi phạm SLA" },
              ]}
            />
          </Panel>
        </>
      )}
    </div>
  );
}
export function GisPanel({ role }: { role: string }) {
  const [q, setQ] = useState(""),
    [kind, setKind] = useState(""),
    [date, setDate] = useState(""),
    [state, setState] = useState(""),
    [radius, setRadius] = useState("10"),
    [nearby, setNearby] = useState(false),
    [center, setCenter] = useState<Coordinate | null>(null),
    [query, setQuery] = useState(""),
    [selectedId, setSelectedId] = useState<string | null>(null),
    [error, setError] = useState("");
  const remote = useRemote<{
    points: GeoPoint[];
    areas: Record<string, number>;
  }>("/operations/gis" + query);
  function submit(e: FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (kind) params.set("kind", kind);
    if (date) params.set("date", date);
    if (state) params.set("state", state);
    if (nearby) {
      if (!center) {
        setError("Nhấn bản đồ để chọn tâm tìm kiếm.");
        return;
      }
      params.set("lat", String(center.lat));
      params.set("lng", String(center.lng));
      params.set("radius", radius);
    }
    setError("");
    setQuery("?" + params.toString());
  }
  const data = remote.data?.points ?? [];
  const selected = data.find((point) => point.id === selectedId) ?? null;
  return (
    <div className="ops-stack">
      <form className="ops-card ops-filter-grid" onSubmit={submit}>
        <label className="ops-field">
          Tìm mã cây, địa chỉ, khu vực
          <input
            className="ops-input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Mã cây, tên khách, tỉnh/thành…"
          />
        </label>
        <label className="ops-field">
          Loại địa điểm
          <select
            className="ops-input"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            <option value="">Tất cả</option>
            {[
              "Cửa hàng",
              "Địa chỉ",
              "Cây đang thuê",
              "Kho và bảo dưỡng",
              "Giao hàng mua",
              "Giao cây thuê",
              "Thu hồi cây",
              "Chăm sóc",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label className="ops-field">
          Ngày
          <input
            className="ops-input"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="ops-field">
          Trạng thái
          <select
            className="ops-input"
            value={state}
            onChange={(e) => setState(e.target.value)}
          >
            <option value="">Tất cả</option>
            {[
              "Chờ nhận",
              "Đã nhận",
              "Đang thực hiện",
              "Hoàn tất",
              "Thất bại",
              "Chờ xác nhận",
              "Đã xác nhận",
              "Đang thuê",
              "Chờ trả cây",
              "Đã hủy",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label className="ops-check">
          <input
            type="checkbox"
            checked={nearby}
            onChange={(e) => setNearby(e.target.checked)}
          />
          Tìm theo bán kính
        </label>
        <label className="ops-field">
          Bán kính (km)
          <input
            className="ops-input"
            type="number"
            min={0.1}
            max={500}
            step="0.1"
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
          />
        </label>
        <button className="ops-button ops-primary">Áp dụng bộ lọc</button>
        <button type="button" className="ops-button" onClick={remote.reload}>
          Làm mới
        </button>
      </form>
      {(error || remote.error) && (
        <Notice error>{error || remote.error}</Notice>
      )}
      <Panel title="Bản đồ vận hành">
        <p className="ops-muted">
          {data.length} điểm có tọa độ.{" "}
          {nearby
            ? "Nhấn bản đồ để chọn tâm, rồi áp dụng bộ lọc."
            : "Chọn địa điểm trong danh sách để xem vị trí và chỉ đường."}
        </p>
        <MapView
          points={data}
          value={nearby ? center : selected}
          onSelect={nearby ? (p) => setCenter(p) : undefined}
          height={460}
        />
        {selected && (
          <div className="ops-toolbar">
            <strong>{selected.label}</strong>
            <a
              className="ops-button"
              target="_blank"
              rel="noreferrer"
              href={`https://www.google.com/maps/dir/?api=1&destination=${selected.lat},${selected.lng}`}
            >
              Mở chỉ đường ↗
            </a>
            {selected.link && (
              <Link className="ops-button" href={selected.link}>
                Xem hồ sơ
              </Link>
            )}
          </div>
        )}
        {nearby && center && (
          <p className="ops-muted">
            Tâm: {center.lat}, {center.lng} · Các điểm được sắp xếp theo khoảng
            cách đường chim bay, không phải chiều dài tuyến đường.
          </p>
        )}
      </Panel>
      {role === "admin" &&
        selected &&
        /^(rental|address)-\d+$/.test(selected.id) && (
          <LocationCoordinates
            key={selected.id}
            selected={selected}
            onSaved={remote.reload}
          />
        )}
      <Panel title="Danh sách địa điểm">
        <DataTable
          rows={data as unknown as Row[]}
          columns={[
            { key: "kind", label: "Loại" },
            { key: "label", label: "Thông tin" },
            { key: "address", label: "Địa chỉ" },
            {
              key: "status",
              label: "Trạng thái",
              render: (r) => <Status value={r.status} />,
            },
            {
              key: "distance",
              label: "Khoảng cách",
              render: (r) =>
                r.distance !== undefined
                  ? Number(r.distance).toFixed(2) + " km"
                  : "—",
            },
          ]}
          onRow={(r) => setSelectedId(String(r.id))}
        />
      </Panel>
      {remote.data && Object.keys(remote.data.areas).length > 0 && (
        <Panel title="Số cây đang thuê theo địa điểm">
          <div className="ops-stats">
            {Object.entries(remote.data.areas).map(([area, count]) => (
              <div key={area}>
                <p>{area}</p>
                <strong>{count} cây</strong>
              </div>
            ))}
          </div>
        </Panel>
      )}
      {role === "admin" && <WarehouseLocations />}
      {role === "customer" && (
        <Link className="ops-button" href="/customer/addresses">
          Quản lý địa chỉ và tọa độ
        </Link>
      )}
    </div>
  );
}
function LocationCoordinates({
  selected,
  onSaved,
}: {
  selected: GeoPoint;
  onSaved: () => void;
}) {
  const [point, setPoint] = useState<Coordinate | null>({
      lat: selected.lat,
      lng: selected.lng,
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  async function save() {
    if (!point) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const [kind, id] = selected.id.split("-");
      await api(`/operations/locations/${kind}/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ kinhDo: point.lng, viDo: point.lat }),
      });
      setSaved(true);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được tọa độ");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title={"Chỉnh tọa độ · " + selected.label}>
      <LocationPicker value={point} onChange={setPoint} />
      <button
        className="ops-button ops-primary"
        disabled={busy || !point}
        onClick={save}
      >
        Lưu tọa độ
      </button>
      {error && <Notice error>{error}</Notice>}
      {saved && <Notice>Đã cập nhật tọa độ.</Notice>}
    </Panel>
  );
}
function WarehouseLocations() {
  const remote = useRemote<
      {
        MaKho: number;
        TenKho: string;
        DiaChi: string;
        KinhDo: number | null;
        ViDo: number | null;
      }[]
    >("/catalog/stores"),
    [id, setId] = useState(0),
    [point, setPoint] = useState<Coordinate | null>(null),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function save() {
    if (!id || !point) return;
    setBusy(true);
    setError("");
    try {
      await api("/admin/manage/warehouses/" + id, {
        method: "PATCH",
        body: JSON.stringify({ KinhDo: point.lng, ViDo: point.lat }),
      });
      setMessage("Đã lưu vị trí kho/cửa hàng. Làm mới bản đồ để xem điểm.");
      remote.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được vị trí");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="Cập nhật vị trí kho/cửa hàng">
      <label className="ops-field">
        Kho/cửa hàng
        <select
          className="ops-input"
          value={id || ""}
          onChange={(e) => {
            const id = Number(e.target.value),
              store = remote.data?.find((s) => s.MaKho === id);
            setId(id);
            setPoint(
              store && store.KinhDo !== null && store.ViDo !== null
                ? { lng: Number(store.KinhDo), lat: Number(store.ViDo) }
                : null,
            );
          }}
        >
          <option value="">Chọn kho</option>
          {remote.data?.map((s) => (
            <option key={s.MaKho} value={s.MaKho}>
              {s.TenKho} · {s.DiaChi}
            </option>
          ))}
        </select>
      </label>
      {id > 0 && (
        <>
          <LocationPicker key={id} value={point} onChange={setPoint} />
          <button
            className="ops-button ops-primary"
            disabled={busy || !point}
            onClick={save}
          >
            Lưu vị trí cửa hàng
          </button>
        </>
      )}
      {error && <Notice error>{error}</Notice>}
      {message && <Notice>{message}</Notice>}
    </Panel>
  );
}
export function StoreMap() {
  const remote = useRemote<
    {
      MaKho: number;
      TenKho: string;
      DiaChi: string;
      KinhDo: number | null;
      ViDo: number | null;
    }[]
  >("/catalog/stores");
  const stores = remote.data ?? [],
    points = stores
      .filter((s) => s.KinhDo !== null && s.ViDo !== null)
      .map((s) => ({
        id: String(s.MaKho),
        label: s.TenKho,
        address: s.DiaChi,
        lat: Number(s.ViDo),
        lng: Number(s.KinhDo),
      }));
  return (
    <section className="mx-auto max-w-7xl px-5 py-10">
      <h2 className="text-2xl font-semibold mb-5 text-[#315b3d]">
        Ghé thăm cửa hàng
      </h2>
      {points.length ? (
        <MapView points={points} />
      ) : (
        <p className="text-gray-500">
          Vị trí bản đồ đang được cập nhật. Bạn có thể xem địa chỉ và mở chỉ
          đường bên dưới.
        </p>
      )}
      <div className="ops-location-cards">
        {stores.map((s) => (
          <article className="ops-card" key={s.MaKho}>
            <h3>{s.TenKho}</h3>
            <p>{s.DiaChi}</p>
            <a
              className="ops-button"
              target="_blank"
              rel="noreferrer"
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(s.KinhDo !== null && s.ViDo !== null ? s.ViDo + "," + s.KinhDo : s.DiaChi)}`}
            >
              Chỉ đường đến cửa hàng ↗
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
