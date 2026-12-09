import { useState } from "react";
import { api } from "../api/client";
import { formatMoney } from "../lib/cart";
type Item = {
  MaCTDT: number;
  TenSP: string;
  MaCayThucTe: string | null;
  TinhTrangKhiTra: string | null;
  NguyenNhanHuHong: string | null;
  TrachNhiem: string;
  TienBoiThuongDuKien: number;
  TienBoiThuongChot: number;
  KhachDongYBoiThuong: number;
  GiaTriCayKhiGiao: number;
};
type Detail = {
  order: { TrangThai: string; TrangThaiQuyetToan: string };
  items: Item[];
  balance: {
    TongChiPhi: number;
    CocDaThu: number;
    DaThanhToan: number;
    DaHoan: number;
    SoDuQuyetToan: number;
  } | null;
  payments: {
    MaTT: number;
    LoaiThanhToan: string;
    SoTien: number;
    TrangThai: string;
  }[];
};
function Inspection({
  item,
  busy,
  save,
}: {
  item: Item;
  busy: boolean;
  save: (body: object) => void;
}) {
  const [condition, setCondition] = useState(item.TinhTrangKhiTra ?? ""),
    [cause, setCause] = useState(item.NguyenNhanHuHong ?? ""),
    [responsibility, setResponsibility] = useState(
      item.TrachNhiem === "Chưa kiểm tra" ? "Không có lỗi" : item.TrachNhiem,
    ),
    [amount, setAmount] = useState(String(item.TienBoiThuongDuKien));
  return (
    <form
      className="grid gap-3 mt-4"
      onSubmit={(e) => {
        e.preventDefault();
        save({
          maCTDT: item.MaCTDT,
          tinhTrang: condition,
          nguyenNhan: cause,
          trachNhiem: responsibility,
          tienBoiThuong:
            responsibility === "Lỗi khách hàng" ? Number(amount) : 0,
        });
      }}
    >
      <label>
        Hiện trạng khi trả *
        <textarea
          className="manager-input"
          required
          maxLength={500}
          value={condition}
          onChange={(e) => setCondition(e.target.value)}
        />
      </label>
      <label>
        Nguyên nhân ghi nhận
        <input
          className="manager-input"
          maxLength={500}
          value={cause}
          onChange={(e) => setCause(e.target.value)}
        />
      </label>
      <div className="grid sm:grid-cols-2 gap-3">
        <label>
          Kết luận
          <select
            className="manager-input"
            value={responsibility}
            onChange={(e) => setResponsibility(e.target.value)}
          >
            {[
              "Không có lỗi",
              "Lỗi cửa hàng",
              "Lỗi khách hàng",
              "Tranh chấp",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {responsibility === "Lỗi khách hàng" && (
          <label>
            Đề nghị bồi thường (đ)
            <input
              className="manager-input"
              required
              type="number"
              min={0}
              max={item.GiaTriCayKhiGiao}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
        )}
      </div>
      <p className="text-xs text-gray-500">
        Lưu lại kết quả sẽ yêu cầu khách xác nhận lại khoản bồi thường nếu có.
      </p>
      <button
        disabled={busy}
        className="manager-button manager-primary justify-self-end"
      >
        Lưu kiểm tra
      </button>
    </form>
  );
}
export default function RentalSettlementPanel({
  id,
  role,
  onChange,
}: {
  id: number;
  role: "admin" | "staff" | "customer";
  onChange?:()=>Promise<void>;
}) {
  const [data, setData] = useState<Detail | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  async function load() {
    setError("");
    try {
      setData(await api(`/rentals/${id}/settlement`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được hồ sơ");
    }
  }
  async function act(path: string, body?: object) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(`/rentals/${id}/${path}`, {
        method: "PATCH",
        body: JSON.stringify(body ?? {}),
      });
      setNotice("Đã cập nhật hồ sơ.");
      await load();
      await onChange?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không cập nhật được");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="manager-card p-5 mt-5"
      onToggle={(e) => {
        if (e.currentTarget.open && !data) void load();
      }}
    >
      <summary className="font-semibold cursor-pointer">
        Kiểm tra trả cây & quyết toán
      </summary>
      {error && (
        <p role="alert" className="manager-notice manager-error">
          {error} <button onClick={load}>Tải lại</button>
        </p>
      )}
      {notice && (
        <p role="status" className="manager-notice">
          {notice}
        </p>
      )}
      {data ? (
        <div className="mt-5 space-y-5">
          <p className="text-sm text-gray-500">
            {data.order.TrangThai} · {data.order.TrangThaiQuyetToan}
          </p>
          {data.items.map((item) => (
            <section
              key={item.MaCTDT}
              className="border border-[#e0e7e1] rounded p-4 text-sm"
            >
              <h3 className="font-semibold">
                {item.TenSP} · {item.MaCayThucTe ?? `Cây #${item.MaCTDT}`}
              </h3>
              <p className="mt-2">
                {item.TrachNhiem} · Bồi thường đề nghị:{" "}
                {formatMoney(item.TienBoiThuongDuKien)}
              </p>
              {item.TinhTrangKhiTra && (
                <p className="mt-2 text-gray-500">{item.TinhTrangKhiTra}</p>
              )}
              {role !== "customer" &&
                data.order.TrangThai === "Chờ trả cây" && (
                  <Inspection
                    key={`${item.MaCTDT}-${item.TrachNhiem}-${item.KhachDongYBoiThuong}`}
                    item={item}
                    busy={busy}
                    save={(body) => void act("inspection", body)}
                  />
                )}{" "}
              {role === "customer" &&
                data.order.TrangThai === "Chờ trả cây" &&
                item.TrachNhiem === "Lỗi khách hàng" &&
                item.TienBoiThuongDuKien > 0 &&
                (item.KhachDongYBoiThuong ? (
                  <p className="manager-notice">
                    Bạn đã đồng ý bồi thường{" "}
                    {formatMoney(item.TienBoiThuongChot)}.
                  </p>
                ) : (
                  <div className="mt-4">
                    <p>
                      Vui lòng xem kết quả kiểm tra và số tiền trước khi xác
                      nhận.
                    </p>
                    <div className="manager-actions">
                      <button
                        disabled={busy}
                        className="manager-button"
                        onClick={() =>
                          void act(`items/${item.MaCTDT}/compensation`, {
                            agree: false,
                          })
                        }
                      >
                        Yêu cầu đối chiếu
                      </button>
                      <button
                        disabled={busy}
                        className="manager-button manager-primary"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Đồng ý bồi thường ${formatMoney(item.TienBoiThuongDuKien)} cho cây này?`,
                            )
                          )
                            void act(`items/${item.MaCTDT}/compensation`, {
                              agree: true,
                            });
                        }}
                      >
                        Đồng ý bồi thường
                      </button>
                    </div>
                  </div>
                ))}
            </section>
          ))}
          {data.balance && (
            <div className="bg-[#eff4ef] rounded p-4 text-sm space-y-2">
              <p>
                Tổng chi phí:{" "}
                <strong>{formatMoney(data.balance.TongChiPhi)}</strong>
              </p>
              <p>Cọc đã thu: {formatMoney(data.balance.CocDaThu)}</p>
              <p>Các khoản đã thu: {formatMoney(data.balance.DaThanhToan)}</p>
              <p>Đã hoàn: {formatMoney(data.balance.DaHoan)}</p>
              <p>
                {data.balance.SoDuQuyetToan < 0
                  ? "Còn hoàn khách"
                  : "Còn phải thu"}
                :{" "}
                <strong>
                  {formatMoney(Math.abs(data.balance.SoDuQuyetToan))}
                </strong>
              </p>
            </div>
          )}
          {role === "admin" &&
            data.order.TrangThai === "Đã trả" &&
            data.order.TrangThaiQuyetToan === "Chưa quyết toán" && (
              <button
                disabled={busy}
                className="manager-button manager-primary"
                onClick={() => {
                  if (
                    window.confirm(
                      "Lập quyết toán theo kết quả kiểm tra đã chốt?",
                    )
                  )
                    void act("settle");
                }}
              >
                Lập quyết toán
              </button>
            )}
          {data.payments
            .filter((p) => p.TrangThai === "Chờ thanh toán")
            .map((p) => (
              <p className="text-sm" key={p.MaTT}>
                Giao dịch #{p.MaTT} · {p.LoaiThanhToan}: {formatMoney(p.SoTien)}{" "}
                · Chờ đối soát
              </p>
            ))}
          {role !== "customer" &&
            ["Chờ xác nhận", "Đã xác nhận"].includes(data.order.TrangThai) &&
            !data.payments.some((p) => p.TrangThai === "Đã thanh toán") && (
              <button
                disabled={busy}
                className="manager-button"
                onClick={() => {
                  if (
                    window.confirm(
                      "Hủy đơn thuê chưa thu tiền và giải phóng tồn kho?",
                    )
                  )
                    void act("status", { trangThai: "Đã hủy" });
                }}
              >
                Hủy đơn chưa thu tiền
              </button>
            )}
          <button className="manager-button" onClick={load} disabled={busy}>
            Cập nhật hồ sơ
          </button>
        </div>
      ) : (
        <p className="mt-4 text-sm">Đang tải hồ sơ…</p>
      )}
    </details>
  );
}
