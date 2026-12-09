import { useState, type FormEvent } from "react";
import CustomerLayout from "../../components/layout/CustomerLayout";
import LocationPicker from "../../components/gis/LocationPicker";
import MapView, { Coordinate } from "../../components/gis/MapView";
import { api } from "../../api/client";
import {
  Modal,
  Notice,
  Panel,
  useRemote,
} from "../../components/operations/shared";
type Address = {
  MaDiaChi: number;
  TenNguoiNhan: string;
  SDT: string;
  TinhThanh: string;
  QuanHuyen: string | null;
  PhuongXa: string | null;
  DiaChiChiTiet: string;
  MacDinh: number | boolean;
  KinhDo: number | null;
  ViDo: number | null;
};
export default function Addresses() {
  const remote = useRemote<{ data: Address[] }>("/addresses"),
    [editing, setEditing] = useState<Address | null | undefined>(),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  async function remove(address: Address) {
    if (!window.confirm("Xóa địa chỉ này?")) return;
    try {
      await api("/addresses/" + address.MaDiaChi, { method: "DELETE" });
      setMessage("Đã xóa địa chỉ.");
      setError("");
      remote.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không xóa được địa chỉ");
    }
  }
  return (
    <CustomerLayout title="Địa chỉ nhận hàng">
      <div className="ops-toolbar">
        <p className="ops-muted">
          Lưu vị trí giao hàng và địa điểm sử dụng cây thuê.
        </p>
        <button
          className="ops-button ops-primary"
          onClick={() => setEditing(null)}
        >
          + Thêm địa chỉ
        </button>
      </div>
      {(remote.error || error) && (
        <Notice error>{remote.error || error}</Notice>
      )}
      {message && <Notice>{message}</Notice>}
      <div className="ops-location-cards">
        {remote.data?.data.map((address) => (
          <Panel
            key={address.MaDiaChi}
            title={
              address.TenNguoiNhan + (address.MacDinh ? " · Mặc định" : "")
            }
          >
            <p>{address.SDT}</p>
            <p>
              {[
                address.DiaChiChiTiet,
                address.PhuongXa,
                address.QuanHuyen,
                address.TinhThanh,
              ]
                .filter(Boolean)
                .join(", ")}
            </p>
            {address.KinhDo !== null && address.ViDo !== null ? (
              <MapView
                height={220}
                points={[
                  {
                    id: String(address.MaDiaChi),
                    label: address.TenNguoiNhan,
                    address: address.DiaChiChiTiet,
                    lng: Number(address.KinhDo),
                    lat: Number(address.ViDo),
                  },
                ]}
              />
            ) : (
              <p className="ops-muted">Chưa lưu tọa độ.</p>
            )}
            <div className="ops-toolbar">
              <button
                className="ops-button"
                onClick={() => setEditing(address)}
              >
                Chỉnh sửa
              </button>
              <button
                className="ops-button"
                onClick={() => void remove(address)}
              >
                Xóa
              </button>
            </div>
          </Panel>
        ))}
      </div>
      {remote.data && !remote.data.data.length && (
        <Panel>Bạn chưa có địa chỉ nhận hàng.</Panel>
      )}
      {editing !== undefined && (
        <AddressEditor
          address={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            setMessage("Đã lưu địa chỉ.");
            remote.reload();
          }}
        />
      )}
    </CustomerLayout>
  );
}
function AddressEditor({
  address,
  onClose,
  onSaved,
}: {
  address: Address | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
      tenNguoiNhan: address?.TenNguoiNhan ?? "",
      soDienThoai: address?.SDT ?? "",
      tinhThanh: address?.TinhThanh ?? "",
      quanHuyen: address?.QuanHuyen ?? "",
      phuongXa: address?.PhuongXa ?? "",
      diaChiChiTiet: address?.DiaChiChiTiet ?? "",
      macDinh: !!address?.MacDinh,
    }),
    [point, setPoint] = useState<Coordinate | null>(
      address && address.KinhDo !== null && address.ViDo !== null
        ? { lng: Number(address.KinhDo), lat: Number(address.ViDo) }
        : null,
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/addresses" + (address ? "/" + address.MaDiaChi : ""), {
        method: address ? "PUT" : "POST",
        body: JSON.stringify({
          ...form,
          kinhDo: point?.lng ?? null,
          viDo: point?.lat ?? null,
        }),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được địa chỉ");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={address ? "Chỉnh sửa địa chỉ" : "Thêm địa chỉ"}
      onClose={onClose}
      busy={busy}
    >
      <form className="ops-form" onSubmit={save}>
        {(
          [
            ["tenNguoiNhan", "Người nhận", true],
            ["soDienThoai", "Số điện thoại", true],
            ["tinhThanh", "Tỉnh/thành phố", true],
            ["quanHuyen", "Quận/huyện", false],
            ["phuongXa", "Phường/xã", false],
            ["diaChiChiTiet", "Địa chỉ chi tiết", true],
          ] as const
        ).map(([key, label, required]) => (
          <label key={key}>
            {label}
            {required ? " *" : ""}
            <input
              className="ops-input"
              required={required}
              type={key === "soDienThoai" ? "tel" : "text"}
              pattern={key === "soDienThoai" ? "0[0-9]{9}" : undefined}
              maxLength={key === "diaChiChiTiet" ? 255 : 100}
              value={form[key]}
              onChange={(e) =>
                setForm((v) => ({ ...v, [key]: e.target.value }))
              }
            />
          </label>
        ))}
        <label className="ops-check">
          <input
            type="checkbox"
            checked={form.macDinh}
            onChange={(e) =>
              setForm((v) => ({ ...v, macDinh: e.target.checked }))
            }
          />
          Đặt làm địa chỉ mặc định
        </label>
        <LocationPicker
          value={point}
          onChange={(p) => {
            setPoint(p);
            if (p.label && !form.diaChiChiTiet)
              setForm((v) => ({ ...v, diaChiChiTiet: p.label!.slice(0, 255) }));
          }}
        />
        {point && (
          <button
            type="button"
            className="ops-button"
            onClick={() => setPoint(null)}
          >
            Xóa vị trí đã chọn
          </button>
        )}
        {error && <Notice error>{error}</Notice>}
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
            {busy ? "Đang lưu…" : "Lưu địa chỉ"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
