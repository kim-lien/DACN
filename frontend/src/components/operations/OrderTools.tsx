import { useState } from "react";
import { api } from "../../api/client";
import { formatMoney } from "../../lib/cart";
import {
  DataTable,
  Modal,
  Notice,
  Panel,
  Row,
  Timeline,
  useRemote,
} from "./shared";
type Detail = { order: Row; items: Row[]; history: Row[] };
export default function OrderTools({
  id,
  role,
  onChanged,
}: {
  id: number;
  role: string;
  onChanged?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="ops-button ml-2" onClick={() => setOpen(true)}>
        {role === "admin" ? "Chi tiết / Phân công" : "Xem chi tiết"}
      </button>
      {open && (
        <OrderDetail
          id={id}
          role={role}
          onClose={() => setOpen(false)}
          onChanged={onChanged}
        />
      )}
    </>
  );
}
function OrderDetail({
  id,
  role,
  onClose,
  onChanged,
}: {
  id: number;
  role: string;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const remote = useRemote<Detail>("/operations/orders/" + id),
    workers = useRemote<Row[]>(
      role === "admin" ? "/operations/employees" : null,
    ),
    [worker, setWorker] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  async function assign() {
    setBusy(true);
    setError("");
    try {
      await api(`/operations/orders/${id}/assign`, {
        method: "PATCH",
        body: JSON.stringify({ maNV: Number(worker) }),
      });
      setMessage("Đã phân công xử lý đơn mua.");
      remote.reload();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không phân công được đơn");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={"Đơn mua #" + id} onClose={onClose} busy={busy}>
      {(remote.error || error) && (
        <Notice error>{remote.error || error}</Notice>
      )}
      {message && <Notice>{message}</Notice>}
      {remote.data ? (
        <div className="ops-stack">
          <Panel title="Giao nhận">
            <p>
              {String(remote.data.order.TenNguoiNhan)} ·{" "}
              {String(remote.data.order.SDT)}
            </p>
            <p>
              {String(remote.data.order.DiaChiChiTiet)},{" "}
              {String(remote.data.order.TinhThanh)}
            </p>
          </Panel>
          <Panel title="Sản phẩm">
            <DataTable
              rows={remote.data.items}
              columns={[
                { key: "TenSP", label: "Sản phẩm" },
                { key: "SoLuong", label: "Số lượng" },
                {
                  key: "DonGia",
                  label: "Đơn giá",
                  render: (r) => formatMoney(Number(r.DonGia)),
                },
                {
                  key: "ThanhTien",
                  label: "Thành tiền",
                  render: (r) => formatMoney(Number(r.ThanhTien)),
                },
              ]}
            />
          </Panel>
          {role === "admin" &&
            !["Đã giao", "Đã hủy"].includes(
              String(remote.data.order.TrangThai),
            ) && (
              <Panel title="Phân công nhân viên xử lý">
                <select
                  className="ops-input"
                  aria-label="Nhân viên xử lý đơn mua"
                  value={worker || String(remote.data.order.MaNV ?? "")}
                  onChange={(e) => setWorker(e.target.value)}
                >
                  <option value="">Chọn nhân viên</option>
                  {workers.data
                    ?.filter((r) => r.TenVaiTro === "Nhân viên")
                    .map((r) => (
                      <option key={String(r.MaNV)} value={String(r.MaNV)}>
                        {r.HoTen}
                      </option>
                    ))}
                </select>
                <button
                  className="ops-button ops-primary mt-3"
                  disabled={busy || !worker}
                  onClick={assign}
                >
                  Phân công
                </button>
              </Panel>
            )}
          <Panel title="Lịch sử trạng thái">
            <Timeline events={remote.data.history} />
          </Panel>
        </div>
      ) : (
        <p>Đang tải chi tiết…</p>
      )}
    </Modal>
  );
}
