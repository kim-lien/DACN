import { useState, type FormEvent } from "react";
import { api } from "../../api/client";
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
  useRemote,
} from "./shared";
type AssetDetail = { asset: Row; history: Row[] };
export function AssetsPanel() {
  const [search, setSearch] = useState(""),
    [q, setQ] = useState(""),
    [state, setState] = useState(""),
    [id, setId] = useState(0);
  const remote = useRemote<Row[]>(
    "/operations/assets?q=" +
      encodeURIComponent(q) +
      "&state=" +
      encodeURIComponent(state),
  );
  return (
    <div className="ops-stack">
      <form
        className="ops-card ops-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(search);
        }}
      >
        <input
          className="ops-input"
          placeholder="Tìm mã cây, sản phẩm, kho…"
          aria-label="Tìm mã cây"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="ops-input"
          aria-label="Lọc tình trạng cây"
          value={state}
          onChange={(e) => setState(e.target.value)}
        >
          <option value="">Tất cả trạng thái</option>
          {[
            "Trong kho",
            "Giữ chỗ",
            "Đang giao",
            "Đang thuê",
            "Đang thu hồi",
            "Chờ nhận kho",
            "Chờ kiểm tra",
            "Bảo dưỡng",
            "Ngừng sử dụng",
            "Đã bán",
            "Đã loại",
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button className="ops-button ops-primary">Tìm kiếm</button>
        <button type="button" className="ops-button" onClick={remote.reload}>
          Làm mới
        </button>
      </form>
      {remote.error && <Notice error>{remote.error}</Notice>}
      <Panel title="Danh sách cây có mã định danh">
        <p className="ops-muted">
          Mã cây được giữ nguyên qua các lần thuê. Cây chờ kiểm tra hoặc bảo
          dưỡng không tính vào tồn khả dụng.
        </p>
        {remote.loading ? (
          <p>Đang tải…</p>
        ) : (
          <DataTable
            rows={remote.data ?? []}
            columns={[
              { key: "MaDinhDanh", label: "Mã cây" },
              { key: "TenSP", label: "Sản phẩm" },
              { key: "TenKho", label: "Kho" },
              {
                key: "TrangThai",
                label: "Trạng thái",
                render: (r) => <Status value={r.TrangThai} />,
              },
              { key: "TinhTrang", label: "Hiện trạng" },
              { key: "MaDT", label: "Đơn đang thuê" },
              {
                key: "NgayCapNhat",
                label: "Cập nhật",
                render: (r) => dateTime(r.NgayCapNhat),
              },
            ]}
            onRow={(r) => setId(Number(r.MaCay))}
          />
        )}
      </Panel>
      {id > 0 && (
        <AssetEditor
          key={id}
          id={id}
          onClose={() => setId(0)}
          onChanged={remote.reload}
        />
      )}
    </div>
  );
}
function AssetEditor({
  id,
  onClose,
  onChanged,
}: {
  id: number;
  onClose: () => void;
  onChanged: () => void;
}) {
  const remote = useRemote<AssetDetail>("/operations/assets/" + id);
  return (
    <Modal
      title={String(remote.data?.asset.MaDinhDanh ?? "Hồ sơ cây")}
      onClose={onClose}
    >
      {remote.error && <Notice error>{remote.error}</Notice>}
      {remote.data ? (
        <div className="ops-stack">
          <div>
            <h3>
              {String(remote.data.asset.TenSP)} ·{" "}
              {String(remote.data.asset.TenKho)}
            </h3>
            <Status value={remote.data.asset.TrangThai} />
            <p className="ops-muted">
              {String(remote.data.asset.TinhTrang ?? "")}
            </p>
          </div>
          <HealthForm
            asset={remote.data.asset}
            onSaved={() => {
              remote.reload();
              onChanged();
            }}
          />
          <Panel title="Ảnh kiểm tra">
            <Photos
              endpoint={`/operations/assets/${id}/photos`}
              editable={
                !["Đã bán", "Đã loại"].includes(
                  String(remote.data.asset.TrangThai),
                )
              }
            />
          </Panel>
          <Panel title="Lịch sử sử dụng và chăm sóc">
            <Timeline events={remote.data.history} />
          </Panel>
        </div>
      ) : (
        <p>Đang tải hồ sơ…</p>
      )}
    </Modal>
  );
}
function HealthForm({ asset, onSaved }: { asset: Row; onSaved: () => void }) {
  const status = String(asset.TrangThai),
    mutable = [
      "Trong kho",
      "Chờ kiểm tra",
      "Bảo dưỡng",
      "Ngừng sử dụng",
    ].includes(status);
  const [condition, setCondition] = useState(String(asset.TinhTrang ?? "")),
    [state, setState] = useState(
      status === "Chờ kiểm tra" ? "Bảo dưỡng" : status,
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    if (
      mutable &&
      state === "Trong kho" &&
      status !== "Trong kho" &&
      !window.confirm(
        "Bạn đã kiểm tra và xác nhận cây đủ điều kiện cho thuê lại?",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await api(`/operations/assets/${asset.MaCay}/health`, {
        method: "PATCH",
        body: JSON.stringify({
          tinhTrang: condition,
          ...(mutable ? { trangThai: state } : {}),
        }),
      });
      setMessage("Đã cập nhật hiện trạng.");
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được hiện trạng");
    } finally {
      setBusy(false);
    }
  }
  if (["Đã bán", "Đã loại"].includes(status)) return null;
  return (
    <Panel title="Ghi nhận kiểm tra">
      <form className="ops-form" onSubmit={save}>
        <label>
          Hiện trạng và kết quả kiểm tra *
          <textarea
            className="ops-input"
            required
            maxLength={2000}
            rows={3}
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
          />
        </label>
        {mutable ? (
          <label>
            Trạng thái sau kiểm tra
            <select
              className="ops-input"
              value={state}
              onChange={(e) => setState(e.target.value)}
            >
              <option value="Trong kho">
                Trong kho · Đủ điều kiện sử dụng
              </option>
              <option value="Bảo dưỡng">Bảo dưỡng · Chưa được cho thuê</option>
              <option value="Ngừng sử dụng">Ngừng sử dụng</option>
            </select>
          </label>
        ) : (
          <p className="ops-muted">
            Cây đang giao, thuê hoặc chờ nhận kho chỉ được ghi nhận hiện trạng;
            trạng thái thay đổi theo quy trình giao nhận và trả cây.
          </p>
        )}
        {error && <Notice error>{error}</Notice>}
        {message && <Notice>{message}</Notice>}
        <button className="ops-button ops-primary" disabled={busy}>
          Lưu kiểm tra
        </button>
      </form>
    </Panel>
  );
}
