import { useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { api } from "../../api/client";
import { formatMoney } from "../../lib/cart";
import RentalSettlementPanel from "../RentalSettlementPanel";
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
  useRemote,
} from "./shared";
type RentalDetail = { order: Row; items: Row[]; history: Row[] };
type ExtensionQuote = {
  ngayCu: string;
  ngayMoi: string;
  soNgay: number;
  tienBoSung: number;
};
export function CustomerRentalsPanel() {
  const remote = useRemote<Row[]>("/operations/rentals"),
    router = useRouter(),
    [state, setState] = useState(""),
    [selected, setSelected] = useState<number | null>(null),
    id = selected ?? Number(router.query.id ?? 0),
    rows = (remote.data ?? []).filter((r) => !state || r.TrangThai === state);
  return (
    <div className="ops-stack">
      <div className="ops-card ops-toolbar">
        <label className="ops-field">
          Trạng thái thuê
          <select
            className="ops-input"
            value={state}
            onChange={(e) => setState(e.target.value)}
          >
            <option value="">Tất cả đơn thuê</option>
            {[
              "Chờ xác nhận",
              "Đã xác nhận",
              "Đang thuê",
              "Chờ trả cây",
              "Đã trả",
              "Đã hủy",
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button className="ops-button" onClick={remote.reload}>
          Làm mới
        </button>
        <Link className="ops-button" href="/customer/care">
          Lịch chăm sóc
        </Link>
        <Link className="ops-button" href="/customer/locations">
          Vị trí sử dụng
        </Link>
      </div>
      {remote.error && <Notice error>{remote.error}</Notice>}
      <div className="ops-location-cards">
        {rows.map((r) => (
          <Panel key={String(r.MaDT)} title={"Đơn thuê #" + r.MaDT}>
            <Status value={r.TrangThai} />
            <p>{String(r.Cay ?? "")}</p>
            <dl className="ops-facts">
              <div>
                <dt>Thời gian thuê</dt>
                <dd>
                  {dateTime(r.NgayBatDau, true)} –{" "}
                  {dateTime(r.NgayKetThuc, true)}
                </dd>
              </div>
              <div>
                <dt>Thời gian còn lại</dt>
                <dd>{r.QuaHan ? "Đã quá hạn" : r.SoNgayConLai + " ngày"}</dd>
              </div>
              <div>
                <dt>Địa điểm</dt>
                <dd>
                  {String(r.DiaChiChiTiet)}, {String(r.TinhThanh)}
                </dd>
              </div>
              <div>
                <dt>Quyết toán</dt>
                <dd>{String(r.TrangThaiQuyetToan)}</dd>
              </div>
            </dl>
            <button
              className="ops-button ops-primary"
              onClick={() => setSelected(Number(r.MaDT))}
            >
              Xem cây, chăm sóc và gia hạn
            </button>
          </Panel>
        ))}
      </div>
      {remote.data && !rows.length && <Panel>Chưa có đơn thuê phù hợp.</Panel>}
      {id > 0 && (
        <CustomerRentalDetail key={id} id={id} onClose={() => setSelected(0)} />
      )}
    </div>
  );
}
function CustomerRentalDetail({
  id,
  onClose,
}: {
  id: number;
  onClose: () => void;
}) {
  const remote = useRemote<RentalDetail>("/operations/rentals/" + id),
    care = useRemote<Row[]>("/operations/care"),
    tasks = useRemote<Row[]>("/operations/tasks"),
    extensions = useRemote<Row[]>("/operations/extensions");
  const d = remote.data;
  return (
    <Modal title={"Hồ sơ thuê #" + id} onClose={onClose}>
      {remote.error && <Notice error>{remote.error}</Notice>}
      {d ? (
        <div className="ops-stack">
          <Panel title="Địa điểm và thời hạn">
            <Status value={d.order.TrangThai} />
            <p>
              {dateTime(d.order.NgayBatDau, true)} –{" "}
              {dateTime(d.order.NgayKetThuc, true)}
            </p>
            <p>
              {String(d.order.DiaChiChiTiet)}, {String(d.order.TinhThanh)}
            </p>
            {d.order.KinhDo !== null && d.order.ViDo !== null && (
              <MapView
                height={230}
                points={[
                  {
                    id: String(id),
                    label: "Địa điểm sử dụng cây thuê",
                    address: String(d.order.DiaChiChiTiet),
                    lng: Number(d.order.KinhDo),
                    lat: Number(d.order.ViDo),
                  },
                ]}
              />
            )}
          </Panel>
          <Panel title="Cây thuê và tình trạng">
            <DataTable
              rows={d.items}
              columns={[
                { key: "MaCayThucTe", label: "Mã cây" },
                { key: "TenSP", label: "Cây" },
                {
                  key: "TrangThaiCay",
                  label: "Tình trạng xử lý",
                  render: (r) => (
                    <Status value={r.TrangThaiCay ?? d.order.TrangThai} />
                  ),
                },
                { key: "TinhTrangKhiGiao", label: "Khi bàn giao" },
                { key: "TinhTrangHienTai", label: "Hiện trạng cập nhật" },
                { key: "TinhTrangKhiTra", label: "Khi thu hồi" },
                {
                  key: "GiaThueTheoNgay",
                  label: "Giá/ngày",
                  render: (r) => formatMoney(Number(r.GiaThueTheoNgay)),
                },
              ]}
            />
          </Panel>
          {d.order.TrangThai === "Đang thuê" && (
            <ExtensionForm
              id={id}
              currentEnd={String(d.order.NgayKetThuc)}
              onSaved={extensions.reload}
            />
          )}
          <Panel title="Yêu cầu gia hạn">
            <DataTable
              rows={(extensions.data ?? []).filter((r) => r.MaDT === id)}
              columns={[
                {
                  key: "NgayKetThucMoi",
                  label: "Đến ngày",
                  render: (r) => dateTime(r.NgayKetThucMoi, true),
                },
                {
                  key: "TienBoSung",
                  label: "Phí bổ sung",
                  render: (r) => formatMoney(Number(r.TienBoSung)),
                },
                {
                  key: "TrangThai",
                  label: "Trạng thái",
                  render: (r) => <Status value={r.TrangThai} />,
                },
                { key: "LyDo", label: "Phản hồi" },
              ]}
            />
          </Panel>
          <Panel title="Lịch chăm sóc và công việc đã thực hiện">
            <DataTable
              rows={(care.data ?? []).filter((r) => r.MaDT === id)}
              columns={[
                { key: "MaDinhDanh", label: "Mã cây" },
                { key: "NoiDung", label: "Công việc" },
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
                { key: "KetQua", label: "Kết quả" },
              ]}
            />
            <Link className="ops-button mt-3" href="/customer/care">
              Xác nhận lịch hoặc xem chi tiết
            </Link>
          </Panel>
          <Panel title="Theo dõi giao và thu hồi">
            <DataTable
              rows={(tasks.data ?? []).filter((r) => r.MaDT === id)}
              columns={[
                { key: "LoaiCongViec", label: "Công việc" },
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
                { key: "KetQua", label: "Kết quả" },
              ]}
            />
          </Panel>
          <RentalSettlementPanel id={id} role="customer" />
          <Panel title="Lịch sử đơn thuê">
            <Timeline events={d.history} />
          </Panel>
        </div>
      ) : (
        <p>Đang tải hồ sơ…</p>
      )}
    </Modal>
  );
}
function ExtensionForm({
  id,
  currentEnd,
  onSaved,
}: {
  id: number;
  currentEnd: string;
  onSaved: () => void;
}) {
  const [end, setEnd] = useState(""),
    [quote, setQuote] = useState<ExtensionQuote | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  async function preview(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setQuote(
        await api(`/operations/rentals/${id}/extension-quote`, {
          method: "POST",
          body: JSON.stringify({ ngayKetThucMoi: end }),
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tính được phí");
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    if (!quote || quote.ngayMoi !== end) return;
    setBusy(true);
    setError("");
    try {
      await api(`/operations/rentals/${id}/extensions`, {
        method: "POST",
        body: JSON.stringify({
          ngayKetThucMoi: end,
          tienDaXacNhan: quote.tienBoSung,
        }),
      });
      setMessage(
        "Đã gửi yêu cầu gia hạn. Phí bổ sung chỉ được lập sau khi quản trị viên duyệt.",
      );
      setQuote(null);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không gửi được yêu cầu");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="Yêu cầu gia hạn thuê">
      <p className="ops-muted">
        Hạn hiện tại: {dateTime(currentEnd, true)}. Bạn cần xác nhận phí và chờ
        cửa hàng duyệt.
      </p>
      <form className="ops-form" onSubmit={preview}>
        <label>
          Ngày kết thúc mới *
          <input
            className="ops-input"
            required
            type="date"
            min={new Date(Date.parse(currentEnd) + 86400000)
              .toISOString()
              .slice(0, 10)}
            value={end}
            onChange={(e) => {
              setEnd(e.target.value);
              setQuote(null);
              setMessage("");
            }}
          />
        </label>
        <button className="ops-button" disabled={busy || !end}>
          Xem phí gia hạn
        </button>
      </form>
      {quote && (
        <div className="ops-notice">
          <p>
            Gia hạn {quote.soNgay} ngày · Phí bổ sung{" "}
            <strong>{formatMoney(quote.tienBoSung)}</strong>
          </p>
          <button
            className="ops-button ops-primary"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  "Đồng ý gửi yêu cầu gia hạn với phí " +
                    formatMoney(quote.tienBoSung) +
                    "?",
                )
              )
                void send();
            }}
          >
            Đồng ý phí và gửi yêu cầu
          </button>
        </div>
      )}
      {error && <Notice error>{error}</Notice>}
      {message && <Notice>{message}</Notice>}
    </Panel>
  );
}
export function ExtensionsPanel() {
  const remote = useRemote<Row[]>("/operations/extensions"),
    router = useRouter(),
    [state, setState] = useState("Chờ duyệt"),
    [chosen, setChosen] = useState<number | null>(null),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const id = chosen ?? Number(router.query.id ?? 0),
    row = remote.data?.find((r) => r.MaGiaHan === id);
  async function review(agree: boolean) {
    if (!row) return;
    setBusy(true);
    setError("");
    try {
      await api("/operations/extensions/" + row.MaGiaHan, {
        method: "PATCH",
        body: JSON.stringify({ agree, lyDo: reason }),
      });
      setChosen(0);
      remote.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không xử lý được yêu cầu");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ops-stack">
      <div className="ops-card ops-toolbar">
        <select
          className="ops-input"
          value={state}
          onChange={(e) => setState(e.target.value)}
          aria-label="Trạng thái gia hạn"
        >
          <option value="">Tất cả trạng thái</option>
          {["Chờ duyệt", "Đã duyệt", "Từ chối", "Đã hủy"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button className="ops-button" onClick={remote.reload}>
          Làm mới
        </button>
      </div>
      {remote.error && <Notice error>{remote.error}</Notice>}
      <Panel title="Yêu cầu gia hạn thuê">
        <DataTable
          rows={(remote.data ?? []).filter(
            (r) => !state || r.TrangThai === state,
          )}
          columns={[
            { key: "MaGiaHan", label: "Mã" },
            { key: "MaDT", label: "Đơn thuê" },
            { key: "TenKhachHang", label: "Khách hàng" },
            {
              key: "NgayKetThucCu",
              label: "Hạn cũ",
              render: (r) => dateTime(r.NgayKetThucCu, true),
            },
            {
              key: "NgayKetThucMoi",
              label: "Đề nghị đến",
              render: (r) => dateTime(r.NgayKetThucMoi, true),
            },
            {
              key: "TienBoSung",
              label: "Phí bổ sung",
              render: (r) => formatMoney(Number(r.TienBoSung)),
            },
            {
              key: "TrangThai",
              label: "Trạng thái",
              render: (r) => <Status value={r.TrangThai} />,
            },
          ]}
          onRow={(r) => {
            setChosen(Number(r.MaGiaHan));
            setReason("");
            setError("");
          }}
        />
      </Panel>
      {row && (
        <Modal
          title={"Yêu cầu gia hạn #" + row.MaGiaHan}
          onClose={() => setChosen(0)}
          busy={busy}
        >
          <div className="ops-stack">
            <p>
              Đơn #{row.MaDT} · {row.TenKhachHang}
            </p>
            <p>
              {dateTime(row.NgayKetThucCu, true)} →{" "}
              {dateTime(row.NgayKetThucMoi, true)}
            </p>
            <p>
              Khách đã xác nhận phí bổ sung:{" "}
              <strong>{formatMoney(Number(row.TienBoSung))}</strong>
            </p>
            <Status value={row.TrangThai} />
            {row.LyDo && <p>{String(row.LyDo)}</p>}
            {row.TrangThai === "Chờ duyệt" && (
              <>
                <label className="ops-field">
                  Lý do/ghi chú
                  <textarea
                    className="ops-input"
                    maxLength={1000}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <p className="ops-muted">
                  Duyệt sẽ đổi hạn thuê, lập khoản tiền thuê bổ sung và hủy
                  nhiệm vụ thu hồi chưa nhận để lên lịch lại.
                </p>
                <div className="ops-actions">
                  <button
                    className="ops-button"
                    disabled={busy || !reason.trim()}
                    onClick={() => void review(false)}
                  >
                    Từ chối
                  </button>
                  <button
                    className="ops-button ops-primary"
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Duyệt gia hạn và lập khoản thu bổ sung?",
                        )
                      )
                        void review(true);
                    }}
                  >
                    Duyệt gia hạn
                  </button>
                </div>
              </>
            )}
            {error && <Notice error>{error}</Notice>}
          </div>
        </Modal>
      )}
    </div>
  );
}
export function RentalLocationTools({ id }: { id: number }) {
  const remote = useRemote<Row[]>("/operations/rentals/" + id + "/addresses"),
    [selected, setSelected] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  async function save() {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await api(`/operations/rentals/${id}/location`, {
        method: "PATCH",
        body: JSON.stringify({ maDiaChi: Number(selected) }),
      });
      setMessage(
        "Đã cập nhật địa điểm sử dụng và lịch giao nhận chưa nhận. Làm mới hồ sơ để xem vị trí.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không cập nhật được địa điểm");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="ops-card">
      <summary>Điều chỉnh địa điểm sử dụng cây thuê</summary>
      <div className="ops-form">
        <label>
          Địa chỉ khách hàng có tọa độ
          <select
            className="ops-input"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">Chọn địa chỉ</option>
            {remote.data
              ?.filter((a) => a.KinhDo !== null && a.ViDo !== null)
              .map((a) => (
                <option key={String(a.MaDiaChi)} value={String(a.MaDiaChi)}>
                  {a.DiaChiChiTiet} · {a.TinhThanh}
                </option>
              ))}
          </select>
        </label>
        <button
          className="ops-button"
          disabled={busy || !selected}
          onClick={save}
        >
          Cập nhật địa điểm
        </button>
        {(remote.error || error) && (
          <Notice error>{remote.error || error}</Notice>
        )}
        {message && <Notice>{message}</Notice>}
      </div>
    </details>
  );
}
