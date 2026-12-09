import { useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import { api } from "../../api/client";
import MapView, { Coordinate, MapRoute } from "../gis/MapView";
import LocationPicker from "../gis/LocationPicker";
import {
  DataTable,
  Modal,
  Notice,
  Panel,
  Photos,
  Row,
  Status,
  Timeline,
  dateTime,
  localInput,
  useRemote,
} from "./shared";
import ScheduleCalendar, { dayOf } from "./ScheduleCalendar";
type TaskDetail = { task: Row; assets: Row[]; history: Row[] };
export function TasksPanel({
  role,
  history = false,
}: {
  role: string;
  history?: boolean;
}) {
  const router = useRouter(),
    remote = useRemote<Row[]>("/operations/tasks"),
    [date, setDate] = useState(""),
    [state, setState] = useState(""),
    [search, setSearch] = useState(""),
    [selected, setSelected] = useState<number | null>(null),
    [creating, setCreating] = useState(false);
  const id = selected ?? Number(router.query.id ?? 0),
    all = remote.data ?? [],
    ended = ["Hoàn tất", "Thất bại", "Đã hủy"],
    rows = all.filter(
      (r) =>
        (!history || ended.includes(String(r.TrangThai))) &&
        (!date || dayOf(r.NgayHen) === date) &&
        (!state || r.TrangThai === state) &&
        (!search ||
          [
            r.MaCongViec,
            r.MaDH,
            r.MaDT,
            r.TenKhachHang,
            r.DiaChi,
            r.LoaiCongViec,
          ]
            .join(" ")
            .toLocaleLowerCase("vi")
            .includes(search.toLocaleLowerCase("vi"))),
    );
  return (
    <div className="ops-stack">
      <div className="ops-card ops-toolbar">
        <input
          className="ops-input"
          aria-label="Tìm công việc giao nhận"
          placeholder="Mã việc, khách hàng, địa chỉ…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="ops-input"
          aria-label="Trạng thái giao nhận"
          value={state}
          onChange={(e) => setState(e.target.value)}
        >
          <option value="">Tất cả trạng thái</option>
          {["Chờ nhận", "Đã nhận", "Đang thực hiện", ...ended].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <input
          className="ops-input"
          aria-label="Ngày giao nhận"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <button className="ops-button" onClick={remote.reload}>
          Làm mới
        </button>
        {role === "admin" && (
          <button
            className="ops-button ops-primary"
            onClick={() => setCreating(true)}
          >
            + Phân công giao nhận
          </button>
        )}
      </div>
      {remote.error && <Notice error>{remote.error}</Notice>}
      {!history && (
        <Panel title="Lịch giao và thu hồi">
          <ScheduleCalendar rows={all} date={date} onDate={setDate} />
        </Panel>
      )}
      <Panel title={history ? "Lịch sử giao nhận" : "Công việc giao nhận"}>
        {remote.loading ? (
          <p>Đang tải…</p>
        ) : (
          <DataTable
            rows={rows}
            columns={[
              { key: "MaCongViec", label: "Mã" },
              { key: "LoaiCongViec", label: "Công việc" },
              {
                key: "MaDH",
                label: "Đơn liên quan",
                render: (r) => (r.MaDH ? "Mua #" + r.MaDH : "Thuê #" + r.MaDT),
              },
              { key: "TenKhachHang", label: "Khách hàng" },
              { key: "DiaChi", label: "Địa chỉ" },
              { key: "TenNhanVien", label: "Giao nhận" },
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
            onRow={(r) => setSelected(Number(r.MaCongViec))}
          />
        )}
      </Panel>
      {creating && (
        <TaskForm
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            remote.reload();
          }}
        />
      )}
      {id > 0 && (
        <TaskEditor
          key={id}
          id={id}
          role={role}
          onClose={() => setSelected(0)}
          onChanged={remote.reload}
        />
      )}
    </div>
  );
}
function TaskForm({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const employees = useRemote<Row[]>("/operations/employees"),
    purchases = useRemote<Row[]>("/operations/orders"),
    rentals = useRemote<Row[]>("/operations/rentals"),
    [kind, setKind] = useState("Giao hàng mua"),
    [orderId, setOrderId] = useState(""),
    [worker, setWorker] = useState(""),
    [when, setWhen] = useState(""),
    [note, setNote] = useState(""),
    [point, setPoint] = useState<Coordinate | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const orders =
    (kind === "Giao hàng mua" ? purchases.data : rentals.data)?.filter((r) =>
      (kind === "Giao hàng mua"
        ? ["Đang chuẩn bị", "Đang giao"]
        : kind === "Giao cây thuê"
          ? ["Đã xác nhận"]
          : ["Đang thuê", "Chờ trả cây"]
      ).includes(String(r.TrangThai)),
    ) ?? [];
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!point) {
      setError("Chọn vị trí giao/thu hồi trên bản đồ.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api("/operations/tasks", {
        method: "POST",
        body: JSON.stringify({
          ...(kind === "Giao hàng mua"
            ? { maDH: Number(orderId) }
            : { maDT: Number(orderId) }),
          loaiCongViec: kind,
          maNV: Number(worker),
          ngayHen: when,
          ghiChu: note,
          kinhDo: point.lng,
          viDo: point.lat,
        }),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tạo được công việc");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Phân công giao nhận" onClose={onClose} busy={busy}>
      <form className="ops-form" onSubmit={save}>
        <label>
          Loại công việc
          <select
            className="ops-input"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              setOrderId("");
              setPoint(null);
            }}
          >
            {["Giao hàng mua", "Giao cây thuê", "Thu hồi cây"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Đơn hàng *
          <select
            className="ops-input"
            required
            value={orderId}
            onChange={(e) => {
              setOrderId(e.target.value);
              const row = orders.find(
                (r) => Number(r.MaDH ?? r.MaDT) === Number(e.target.value),
              );
              setPoint(
                row && row.KinhDo !== null && row.ViDo !== null
                  ? { lng: Number(row.KinhDo), lat: Number(row.ViDo) }
                  : null,
              );
            }}
          >
            <option value="">Chọn đơn đã sẵn sàng</option>
            {orders.map((r) => (
              <option
                key={String(r.MaDH ?? r.MaDT)}
                value={String(r.MaDH ?? r.MaDT)}
              >
                #{r.MaDH ?? r.MaDT} · {r.TenKhachHang} · {r.TrangThai}
              </option>
            ))}
          </select>
        </label>
        {!orders.length && (
          <p className="ops-muted">
            Chuẩn bị đơn mua hoặc xác nhận đơn thuê trước khi phân công. Đơn thu
            hồi cần đang thuê/chờ trả.
          </p>
        )}
        <label>
          Nhân viên giao nhận *
          <select
            className="ops-input"
            required
            value={worker}
            onChange={(e) => setWorker(e.target.value)}
          >
            <option value="">Chọn nhân viên</option>
            {employees.data
              ?.filter((r) => r.TenVaiTro === "Nhân viên giao nhận")
              .map((r) => (
                <option key={String(r.MaNV)} value={String(r.MaNV)}>
                  {r.HoTen} · {r.DangPhuTrach} việc
                </option>
              ))}
          </select>
        </label>
        <label>
          Ngày giờ hẹn *
          <input
            className="ops-input"
            type="datetime-local"
            required
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </label>
        <label>
          Ghi chú
          <textarea
            className="ops-input"
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <div>
          <p className="ops-muted">
            Địa chỉ giao nhận lấy trực tiếp từ hồ sơ/địa chỉ khách hàng đã lưu:
          </p>
          <p className="font-semibold">
            {orders.find(
              (r) => Number(r.MaDH ?? r.MaDT) === Number(orderId),
            )?.DiaChiChiTiet ||
              "Chọn đơn để hiển thị địa chỉ"}
          </p>
          {point && (
            <MapView
              value={point}
              height={330}
            />
          )}
        </div>
        {error && <Notice error>{error}</Notice>}
        {(employees.error || purchases.error || rentals.error) && (
          <Notice error>
            {employees.error || purchases.error || rentals.error}
          </Notice>
        )}
        <div className="ops-actions">
          <button
            type="button"
            className="ops-button"
            disabled={busy}
            onClick={onClose}
          >
            Hủy
          </button>
          <button
            className="ops-button ops-primary"
            disabled={busy || !orderId || !worker}
          >
            {busy ? "Đang lưu…" : "Phân công"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function TaskEditor({
  id,
  role,
  onClose,
  onChanged,
}: {
  id: number;
  role: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const remote = useRemote<TaskDetail>("/operations/tasks/" + id),
    employees = useRemote<Row[]>(
      role === "admin" ? "/operations/employees" : null,
    ),
    [result, setResult] = useState(""),
    [checks, setChecks] = useState<Record<string, string>>({}),
    [when, setWhen] = useState(""),
    [worker, setWorker] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [route, setRoute] = useState<MapRoute | null>(null),
    [routing, setRouting] = useState(false);
  async function findRoute(destination: Coordinate) {
    setRouting(true);
    setError("");
    setRoute(null);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 30000,
        }),
      );
      const origin = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      };
      const response = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`,
        { signal: AbortSignal.timeout(15000) },
      );
      const data = await response.json() as {
        code: string;
        routes?: { distance: number; duration: number; geometry: { coordinates: number[][] } }[];
      };
      if (!response.ok || data.code !== "Ok" || !data.routes?.length)
        throw new Error("Không tìm thấy tuyến đường.");
      const selected = data.routes[0];
      setRoute({
        coordinates: selected.geometry.coordinates.map(([lng, lat]) => ({ lng, lat })),
        distance: selected.distance,
        duration: selected.duration,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể tính tuyến đường.");
    } finally {
      setRouting(false);
    }
  }
  async function act(body: object) {
    setBusy(true);
    setError("");
    try {
      await api("/operations/tasks/" + id, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      setMessage("Đã cập nhật công việc.");
      remote.reload();
      onChanged();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Không cập nhật được công việc",
      );
    } finally {
      setBusy(false);
    }
  }
  const task = remote.data?.task,
    allowed: Record<string, string[]> = {
      "Chờ nhận": ["Đã nhận"],
      "Đã nhận": ["Đang thực hiện"],
      "Đang thực hiện": ["Hoàn tất", "Thất bại"],
    },
    canEdit = role === "admin" || role === "delivery";
  return (
    <Modal title={"Giao nhận #" + id} onClose={onClose} busy={busy}>
      {(remote.error || error) && (
        <Notice error>{remote.error || error}</Notice>
      )}
      {message && <Notice>{message}</Notice>}
      {task ? (
        <div className="ops-stack">
          <Panel title={String(task.LoaiCongViec)}>
            <Status value={task.TrangThai} />
            <dl className="ops-facts">
              <div>
                <dt>Khách hàng</dt>
                <dd>{String(task.TenKhachHang)}</dd>
              </div>
              <div>
                <dt>Người nhận</dt>
                <dd>{String(task.TenNguoiNhan)}</dd>
              </div>
              <div>
                <dt>Điện thoại</dt>
                <dd>
                  <a href={"tel:" + task.SDT}>{String(task.SDT)}</a>
                </dd>
              </div>
              <div>
                <dt>Lịch hẹn</dt>
                <dd>{dateTime(task.NgayHen)}</dd>
              </div>
              <div>
                <dt>Địa chỉ</dt>
                <dd>{String(task.DiaChi)}</dd>
              </div>
              <div>
                <dt>Hoàn thành</dt>
                <dd>{dateTime(task.NgayHoanTat)}</dd>
              </div>
            </dl>
            {task.KinhDo !== null && task.ViDo !== null && (
              <>
                <MapView
                  height={250}
                  route={route}
                  points={[
                    {
                      id: String(id),
                      label: String(task.LoaiCongViec),
                      address: String(task.DiaChi),
                      lat: Number(task.ViDo),
                      lng: Number(task.KinhDo),
                    },
                  ]}
                />
                <button
                  type="button"
                  className="ops-button"
                  disabled={routing}
                  onClick={() =>
                    void findRoute({
                      lat: Number(task.ViDo),
                      lng: Number(task.KinhDo),
                    })
                  }
                >
                  {routing
                    ? "Đang tìm tuyến đường…"
                    : "Chỉ đường trong hệ thống"}
                </button>
                {route && (
                  <p className="ops-muted">
                    Khoảng cách {(route.distance / 1000).toFixed(2)} km ·
                    {" "}{Math.ceil(route.duration / 60)} phút dự kiến
                  </p>
                )}
              </>
            )}
            {task.GhiChu && <p>{String(task.GhiChu)}</p>}
            {task.KetQua && (
              <p>
                <strong>Kết quả:</strong> {String(task.KetQua)}
              </p>
            )}
          </Panel>
          <Panel title="Cây bàn giao/thu hồi">
            <DataTable
              rows={remote.data?.assets ?? []}
              columns={[
                { key: "MaDinhDanh", label: "Mã cây" },
                { key: "TenSP", label: "Sản phẩm" },
                { key: "TinhTrang", label: "Hiện trạng" },
              ]}
            />
            {canEdit &&
              task.TrangThai === "Đang thực hiện" &&
              task.MaDT &&
              remote.data?.assets.map((asset) => (
                <label className="ops-field" key={String(asset.MaCay)}>
                  Hiện trạng {asset.MaDinhDanh} *
                  <input
                    className="ops-input"
                    required
                    maxLength={500}
                    value={checks[String(asset.MaCay)] ?? ""}
                    placeholder="Ghi nhận tình trạng cây thực tế…"
                    onChange={(e) =>
                      setChecks((v) => ({
                        ...v,
                        [String(asset.MaCay)]: e.target.value,
                      }))
                    }
                  />
                </label>
              ))}
          </Panel>
          {canEdit && (
            <Panel title="Cập nhật giao nhận">
              <label className="ops-field">
                Kết quả hoặc lý do
                <textarea
                  className="ops-input"
                  rows={3}
                  maxLength={2000}
                  value={result}
                  onChange={(e) => setResult(e.target.value)}
                  placeholder="Ghi nhận kết quả giao nhận; nhập lý do nếu thất bại/hủy…"
                />
              </label>
              <div className="ops-actions">
                {(allowed[String(task.TrangThai)] ?? []).map((state) => (
                  <button
                    type="button"
                    className={
                      "ops-button " +
                      (state === "Thất bại" ? "" : "ops-primary")
                    }
                    key={state}
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Xác nhận chuyển công việc sang " + state + "?",
                        )
                      )
                        void act({
                          trangThai: state,
                          ketQua: result,
                          kiemTra: remote.data?.assets.map((a) => ({
                            maCay: Number(a.MaCay),
                            tinhTrang: checks[String(a.MaCay)] ?? "",
                          })),
                        });
                    }}
                  >
                    {state === "Đã nhận"
                      ? "Nhận nhiệm vụ"
                      : state === "Đang thực hiện"
                        ? "Bắt đầu giao nhận"
                        : state === "Hoàn tất"
                          ? "Xác nhận hoàn tất"
                          : "Ghi nhận thất bại"}
                  </button>
                ))}
                {role === "admin" &&
                  ["Chờ nhận", "Đã nhận"].includes(String(task.TrangThai)) && (
                    <button
                      className="ops-button"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm("Hủy nhiệm vụ giao nhận này?"))
                          void act({ trangThai: "Đã hủy", ketQua: result });
                      }}
                    >
                      Hủy nhiệm vụ
                    </button>
                  )}
              </div>
            </Panel>
          )}
          {role === "admin" && task.TrangThai === "Chờ nhận" && (
            <Panel title="Điều chỉnh lịch/phân công">
              <form
                className="ops-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void act({
                    maNV: worker ? Number(worker) : Number(task.MaNV),
                    ngayHen: when || localInput(task.NgayHen),
                  });
                }}
              >
                <label>
                  Nhân viên
                  <select
                    className="ops-input"
                    value={worker || String(task.MaNV)}
                    onChange={(e) => setWorker(e.target.value)}
                  >
                    {employees.data
                      ?.filter((r) => r.TenVaiTro === "Nhân viên giao nhận")
                      .map((r) => (
                        <option key={String(r.MaNV)} value={String(r.MaNV)}>
                          {r.HoTen}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Ngày giờ
                  <input
                    className="ops-input"
                    type="datetime-local"
                    required
                    value={when || localInput(task.NgayHen)}
                    onChange={(e) => setWhen(e.target.value)}
                  />
                </label>
                <button className="ops-button" disabled={busy}>
                  Lưu điều chỉnh
                </button>
              </form>
            </Panel>
          )}
          <Panel title="Hình ảnh bàn giao">
            <Photos
              endpoint={`/operations/tasks/${id}/photos`}
              editable={
                canEdit &&
                ["Đã nhận", "Đang thực hiện", "Hoàn tất", "Thất bại"].includes(
                  String(task.TrangThai),
                )
              }
            />
          </Panel>
          <Panel title="Lịch sử giao nhận">
            <Timeline events={remote.data?.history ?? []} />
          </Panel>
        </div>
      ) : (
        <p>Đang tải công việc…</p>
      )}
    </Modal>
  );
}
