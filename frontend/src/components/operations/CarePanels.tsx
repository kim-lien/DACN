import { useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import { api } from "../../api/client";
import { formatMoney } from "../../lib/cart";
import MapView from "../gis/MapView";
import {
  DataTable,
  Modal,
  Notice,
  Panel,
  Row,
  Status,
  Timeline,
  dateTime,
  localInput,
  useRemote,
} from "./shared";
import ScheduleCalendar, { dayOf } from "./ScheduleCalendar";
type Detail = { care: Row; history: Row[] };
export function CarePanel({ role }: { role: string }) {
  const router = useRouter(),
    remote = useRemote<Row[]>("/operations/care"),
    [date, setDate] = useState(""),
    [state, setState] = useState(""),
    [selected, setSelected] = useState<number | null>(null),
    [creating, setCreating] = useState(false),
    id = selected ?? Number(router.query.id ?? 0),
    rows = (remote.data ?? []).filter(
      (r) =>
        (!date || dayOf(r.NgayHen) === date) &&
        (!state || r.TrangThai === state),
    );
  return (
    <div className="ops-stack">
      <div className="ops-card ops-toolbar">
        <label className="ops-field">
          Ngày chăm sóc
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
              "Chờ xác nhận",
              "Đã xác nhận",
              "Đang thực hiện",
              "Hoàn tất",
              "Đã hủy",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <button className="ops-button" onClick={remote.reload}>
          Làm mới
        </button>
        {role === "admin" && (
          <button
            className="ops-button ops-primary"
            onClick={() => setCreating(true)}
          >
            + Lên lịch chăm sóc
          </button>
        )}
      </div>
      {remote.error && <Notice error>{remote.error}</Notice>}
      <Panel title="Lịch chăm sóc">
        <ScheduleCalendar
          rows={remote.data ?? []}
          date={date}
          onDate={setDate}
        />
      </Panel>
      <Panel title="Công việc chăm sóc">
        {remote.loading ? (
          <p>Đang tải…</p>
        ) : (
          <DataTable
            rows={rows}
            columns={[
              { key: "MaLichCS", label: "Mã" },
              { key: "MaDinhDanh", label: "Mã cây" },
              { key: "NoiDung", label: "Công việc" },
              { key: "TenNhanVien", label: "Phụ trách" },
              { key: "DiaChi", label: "Địa điểm" },
              {
                key: "NgayHen",
                label: "Lịch hẹn",
                render: (r) => dateTime(r.NgayHen),
              },
              {
                key: "PhiDuKien",
                label: "Phí dự kiến",
                render: (r) => formatMoney(Number(r.PhiDuKien)),
              },
              {
                key: "TrangThai",
                label: "Trạng thái",
                render: (r) => <Status value={r.TrangThai} />,
              },
            ]}
            onRow={(r) => setSelected(Number(r.MaLichCS))}
          />
        )}
      </Panel>
      {creating && (
        <CareForm
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            remote.reload();
          }}
        />
      )}
      {id > 0 && (
        <CareEditor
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
function CareForm({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const employees = useRemote<Row[]>("/operations/employees"),
    assets = useRemote<Row[]>("/operations/assets"),
    [assetId, setAssetId] = useState(""),
    [worker, setWorker] = useState(""),
    [when, setWhen] = useState(""),
    [content, setContent] = useState(""),
    [fee, setFee] = useState("0"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/operations/care", {
        method: "POST",
        body: JSON.stringify({
          maCay: Number(assetId),
          maNV: Number(worker),
          ngayHen: when,
          noiDung: content,
          phiDuKien: Number(fee),
        }),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tạo được lịch");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Lên lịch chăm sóc" onClose={onClose} busy={busy}>
      <form className="ops-form" onSubmit={save}>
        <label>
          Cây cụ thể *
          <select
            className="ops-input"
            required
            value={assetId}
            onChange={(e) => setAssetId(e.target.value)}
          >
            <option value="">Chọn mã cây</option>
            {assets.data
              ?.filter(
                (r) =>
                  ![
                    "Đã bán",
                    "Đã loại",
                    "Giữ chỗ",
                    "Đang giao",
                    "Đang thu hồi",
                    "Chờ nhận kho",
                  ].includes(String(r.TrangThai)),
              )
              .map((r) => (
                <option key={String(r.MaCay)} value={String(r.MaCay)}>
                  {r.MaDinhDanh} · {r.TenSP} · {r.TrangThai}
                </option>
              ))}
          </select>
        </label>
        <label>
          Nhân viên chăm sóc *
          <select
            className="ops-input"
            required
            value={worker}
            onChange={(e) => setWorker(e.target.value)}
          >
            <option value="">Chọn nhân viên</option>
            {employees.data
              ?.filter((r) => r.TenVaiTro === "Nhân viên")
              .map((r) => (
                <option key={String(r.MaNV)} value={String(r.MaNV)}>
                  {r.HoTen} · {r.DangPhuTrach} việc
                </option>
              ))}
          </select>
        </label>
        <label>
          Ngày giờ chăm sóc *
          <input
            className="ops-input"
            required
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </label>
        <label>
          Nội dung công việc *
          <textarea
            className="ops-input"
            required
            maxLength={1000}
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Kiểm tra độ ẩm, tưới nước, cắt tỉa…"
          />
        </label>
        <label>
          Phí dự kiến (đ)
          <input
            className="ops-input"
            required
            type="number"
            min={0}
            max={1000000000000}
            value={fee}
            onChange={(e) => setFee(e.target.value)}
          />
        </label>
        <p className="ops-muted">
          Địa điểm lấy từ đơn thuê hoặc kho của cây. Dịch vụ nằm trong gói đã
          trả phí nên để 0; chỉ nhập phí bổ sung khi cần khách xác nhận.
        </p>
        {(error || assets.error || employees.error) && (
          <Notice error>{error || assets.error || employees.error}</Notice>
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
          <button className="ops-button ops-primary" disabled={busy}>
            Tạo lịch
          </button>
        </div>
      </form>
    </Modal>
  );
}
function CareEditor({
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
  const remote = useRemote<Detail>("/operations/care/" + id),
    employees = useRemote<Row[]>(
      role === "admin" ? "/operations/employees" : null,
    ),
    [result, setResult] = useState(""),
    [condition, setCondition] = useState(""),
    [when, setWhen] = useState(""),
    [worker, setWorker] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  async function act(body: object, suffix = "") {
    setBusy(true);
    setError("");
    try {
      await api("/operations/care/" + id + suffix, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      setMessage("Đã cập nhật lịch chăm sóc.");
      remote.reload();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không cập nhật được lịch");
    } finally {
      setBusy(false);
    }
  }
  const care = remote.data?.care,
    transitions: Record<string, string> = {
      "Chờ xác nhận": "Đã xác nhận",
      "Đã xác nhận": "Đang thực hiện",
      "Đang thực hiện": "Hoàn tất",
    },
    next = care ? transitions[String(care.TrangThai)] : null;
  return (
    <Modal title={"Chăm sóc #" + id} onClose={onClose} busy={busy}>
      {(remote.error || error) && (
        <Notice error>{remote.error || error}</Notice>
      )}
      {message && <Notice>{message}</Notice>}
      {care ? (
        <div className="ops-stack">
          <Panel title={String(care.MaDinhDanh)}>
            {!care.MaDT && (
              <p className="ops-muted">
                Khi bắt đầu chăm sóc, cây trong kho được chuyển sang bảo dưỡng
                và chưa thể cho thuê. Sau khi hoàn tất, kiểm tra và xác nhận đủ
                điều kiện tại mục Mã cây &amp; hiện trạng để đưa cây trở lại sử
                dụng.
              </p>
            )}
            <Status value={care.TrangThai} />
            <dl className="ops-facts">
              <div>
                <dt>Lịch hẹn</dt>
                <dd>{dateTime(care.NgayHen)}</dd>
              </div>
              <div>
                <dt>Đơn thuê</dt>
                <dd>{care.MaDT ? "#" + care.MaDT : "Chăm sóc trong kho"}</dd>
              </div>
              <div>
                <dt>Công việc</dt>
                <dd>{String(care.NoiDung)}</dd>
              </div>
              <div>
                <dt>Phí dự kiến</dt>
                <dd>{formatMoney(Number(care.PhiDuKien))}</dd>
              </div>
              <div>
                <dt>Khách xác nhận phí</dt>
                <dd>{care.KhachDongYPhi ? "Đã xác nhận" : "Chưa xác nhận"}</dd>
              </div>
              <div>
                <dt>Phí thực tế</dt>
                <dd>{formatMoney(Number(care.PhiThucTe))}</dd>
              </div>
            </dl>
            {care.KetQua && (
              <p>
                <strong>Kết quả:</strong> {String(care.KetQua)}
              </p>
            )}
          </Panel>
          <Panel title="Địa điểm thực hiện">
            <p>{care.DiaChi || "Chưa cập nhật địa điểm."}</p>
            {care.KinhDo != null && care.ViDo != null && (
              <>
                <MapView
                  height={230}
                  points={[
                    {
                      id: String(id),
                      label: String(care.MaDinhDanh),
                      address: String(care.DiaChi ?? ""),
                      lng: Number(care.KinhDo),
                      lat: Number(care.ViDo),
                    },
                  ]}
                />
                <a
                  className="ops-button"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://www.google.com/maps/dir/?api=1&destination=${care.ViDo},${care.KinhDo}`}
                >
                  Mở chỉ đường ↗
                </a>
              </>
            )}
          </Panel>
          {role === "customer" && care.TrangThai === "Chờ xác nhận" && (
            <Panel title="Xác nhận lịch và phí">
              <p>
                Chi phí dự kiến:{" "}
                <strong>{formatMoney(Number(care.PhiDuKien))}</strong>. Chỉ phát
                sinh giao dịch khi công việc hoàn tất.
              </p>
              <div className="ops-actions">
                <button
                  disabled={busy}
                  className="ops-button"
                  onClick={() => {
                    if (window.confirm("Từ chối và hủy lịch chăm sóc này?"))
                      void act({ agree: false }, "/consent");
                  }}
                >
                  Từ chối lịch
                </button>
                <button
                  disabled={busy}
                  className="ops-button ops-primary"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Đồng ý lịch chăm sóc và phí " +
                          formatMoney(Number(care.PhiDuKien)) +
                          "?",
                      )
                    )
                      void act({ agree: true }, "/consent");
                  }}
                >
                  Đồng ý lịch và phí
                </button>
              </div>
            </Panel>
          )}
          {role !== "customer" &&
            !["Hoàn tất", "Đã hủy"].includes(String(care.TrangThai)) && (
              <Panel title="Cập nhật công việc">
                <div className="ops-form">
                  <label>
                    Kết quả thực hiện hoặc lý do hủy
                    <textarea
                      className="ops-input"
                      maxLength={3000}
                      rows={3}
                      value={result}
                      onChange={(e) => setResult(e.target.value)}
                    />
                  </label>
                  <label>
                    Hiện trạng cây sau chăm sóc
                    <textarea
                      className="ops-input"
                      maxLength={2000}
                      value={condition}
                      onChange={(e) => setCondition(e.target.value)}
                    />
                  </label>
                  <p className="ops-muted">
                    Phí thực tế bằng phí khách đã xác nhận; không tự ý tăng phí
                    khi hoàn tất.
                  </p>
                  <div className="ops-actions">
                    <button
                      disabled={busy}
                      className="ops-button"
                      onClick={() => {
                        if (window.confirm("Hủy lịch chăm sóc này?"))
                          void act({ trangThai: "Đã hủy", ketQua: result });
                      }}
                    >
                      Hủy lịch
                    </button>
                    {next && (
                      <button
                        disabled={busy}
                        className="ops-button ops-primary"
                        onClick={() => {
                          if (
                            window.confirm(
                              "Xác nhận chuyển lịch sang " + next + "?",
                            )
                          )
                            void act({
                              trangThai: next,
                              ketQua: result,
                              tinhTrang: condition,
                            });
                        }}
                      >
                        {next === "Đã xác nhận"
                          ? "Xác nhận lịch"
                          : next === "Đang thực hiện"
                            ? "Bắt đầu thực hiện"
                            : "Hoàn tất chăm sóc"}
                      </button>
                    )}
                  </div>
                </div>
              </Panel>
            )}
          {role === "admin" &&
            ["Chờ xác nhận", "Đã xác nhận"].includes(
              String(care.TrangThai),
            ) && (
              <Panel title="Điều chỉnh lịch và phân công">
                <form
                  className="ops-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void act({
                      ngayHen: when || localInput(care.NgayHen),
                      maNV: worker ? Number(worker) : Number(care.MaNV),
                    });
                  }}
                >
                  <label>
                    Ngày giờ mới
                    <input
                      className="ops-input"
                      type="datetime-local"
                      required
                      value={when || localInput(care.NgayHen)}
                      onChange={(e) => setWhen(e.target.value)}
                    />
                  </label>
                  <label>
                    Nhân viên
                    <select
                      className="ops-input"
                      value={worker || String(care.MaNV)}
                      onChange={(e) => setWorker(e.target.value)}
                    >
                      {employees.data
                        ?.filter((r) => r.TenVaiTro === "Nhân viên")
                        .map((r) => (
                          <option key={String(r.MaNV)} value={String(r.MaNV)}>
                            {r.HoTen}
                          </option>
                        ))}
                    </select>
                  </label>
                  <p className="ops-muted">
                    Khách sẽ cần xác nhận lại sau khi đổi lịch.
                  </p>
                  <button disabled={busy} className="ops-button">
                    Lưu lịch mới
                  </button>
                </form>
              </Panel>
            )}
          <Panel title="Lịch sử chăm sóc">
            <Timeline events={remote.data?.history ?? []} />
          </Panel>
        </div>
      ) : (
        <p>Đang tải lịch…</p>
      )}
    </Modal>
  );
}
