import { useAccount } from "../lib/useBrowserState";
import WarrantyPanel from "./WarrantyPanel";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { api, getUser } from "../api/client";
import TicketImages from "./TicketImages";
import { TicketBadge } from "./SupportWorkspace";

type Role = "admin" | "staff";

type SupportDetailsProps = {
  role: Role;
};

type Ticket = {
  MaYC: number;
  MaBH: number | null;
  ConQuyenLoi: boolean | number | null;
  MaChinhSach: number | null;
  TieuDe: string;
  MoTa: string | null;
  NhomYeuCau: string;
  LoaiYeuCau: string;
  TrangThai: string;
  MucDo: string;
  TenKhachHang?: string;
  TenKenh?: string;
  MaNVXuLy: number | null;
  MaKenhTiepNhan: number;
  HanPhanHoi: string | null;
  HanXuLy: string | null;
  QuaHanPhanHoi: boolean | null;
  QuaHanXuLy: boolean | null;
  NgayTao: string;
};

type Message = {
  MaTuongTac: number;
  NoiDung: string;
  HoTen: string | null;
  TenKenh: string;
  ThoiGian: string;
};

type StatusHistory = {
  MaLSTS: number;
  TrangThaiCu: string | null;
  TrangThaiMoi: string;
  HoTen: string;
  LyDo: string | null;
  ThoiGian: string;
};

type TicketDetail = {
  ticket: Ticket;
  messages: Message[];
  history: StatusHistory[];
};

type Employee = {
  MaNV: number;
  HoTen: string;
};

type Channel = {
  MaKenh: number;
  TenKenh: string;
};

const statuses = [
  "Mới tạo",
  "Đã tiếp nhận",
  "Đang xác minh",
  "Đang xử lý",
  "Chờ khách hàng",
  "Đã xử lý",
  "Đã đóng",
  "Từ chối",
  "Đã hủy",
];

const inputStyle =
  "w-full rounded-xl border border-[#d6e1d3] bg-white px-4 py-3 outline-none focus:border-[#315b3d]";

const buttonStyle =
  "rounded-xl bg-[#315b3d] px-5 py-3 font-medium text-white hover:bg-[#25452e] disabled:cursor-not-allowed disabled:opacity-50";

function formatDate(value?: string | null) {
  if (!value) return "Chưa xác định";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "Chưa xác định"
    : date.toLocaleString("vi-VN");
}

export default function SupportDetails({ role }: SupportDetailsProps) {
  const router = useRouter();

  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);

  const [requestLoading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [requestError, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [employeeId, setEmployeeId] = useState("");
  const [newStatus, setNewStatus] = useState("");
  const [reason, setReason] = useState("");

  const [message, setMessage] = useState("");
  const [messageChannel, setMessageChannel] = useState("");

  const id = typeof router.query.id === "string" ? Number(router.query.id) : 0;

  const isAdmin = role === "admin";
  const isStaff = role === "staff";

  const backUrl = `/${role}/support`;
  const account = useAccount();
  const invalidRole =
    account &&
    ((role === "admin" && account.TenVaiTro !== "Quản trị viên") ||
      (role === "staff" && account.TenVaiTro !== "Nhân viên"));
  const validationError = invalidRole
    ? "Bạn không có quyền truy cập trang này."
    : router.isReady && (!Number.isSafeInteger(id) || id <= 0)
      ? "Mã yêu cầu không hợp lệ."
      : "";
  const error = validationError || requestError;
  const loading = !validationError && requestLoading;

  const loadDetail = useCallback(async (ticketId: number) => {
    const result = await api<TicketDetail>(`/support/tickets/${ticketId}`);

    setDetail(result);

    setEmployeeId(
      result.ticket.MaNVXuLy !== null ? String(result.ticket.MaNVXuLy) : "",
    );

    setNewStatus(result.ticket.TrangThai);

    setMessageChannel(String(result.ticket.MaKenhTiepNhan));
  }, []);

  useEffect(() => {
    if (!router.isReady) return;

    const currentUser = getUser();
    const token = sessionStorage.getItem("token");

    if (!currentUser || !token) {
      router.replace("/login");
      return;
    }

    if (
      (role === "admin" && currentUser.TenVaiTro !== "Quản trị viên") ||
      (role === "staff" && currentUser.TenVaiTro !== "Nhân viên")
    ) {
      return;
    }

    if (!Number.isInteger(id) || id <= 0) {
      return;
    }

    let active = true;

    async function loadPage() {
      try {
        const requests: [
          Promise<TicketDetail>,
          Promise<Channel[]>,
          Promise<Employee[]> | Promise<null>,
        ] = [
          api<TicketDetail>(`/support/tickets/${id}`),
          api<Channel[]>("/support/channels"),
          isAdmin
            ? api<Employee[]>("/support/employees")
            : Promise.resolve(null),
        ];

        const [ticketResult, channelResult, employeeResult] =
          await Promise.all(requests);

        if (!active) return;

        setDetail(ticketResult);
        setChannels(channelResult);
        setEmployees(employeeResult ?? []);

        setEmployeeId(
          ticketResult.ticket.MaNVXuLy !== null
            ? String(ticketResult.ticket.MaNVXuLy)
            : "",
        );

        setNewStatus(ticketResult.ticket.TrangThai);
        setMessageChannel(String(ticketResult.ticket.MaKenhTiepNhan));
      } catch (err) {
        if (!active) return;

        setError(
          err instanceof Error
            ? err.message
            : "Không thể tải chi tiết yêu cầu.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    loadPage();

    return () => {
      active = false;
    };
  }, [router.isReady, router, id, role, isAdmin]);

  async function performAction(
    action: () => Promise<unknown>,
    successMessage: string,
  ) {
    if (!detail || busy) return;

    setBusy(true);
    setError("");
    setSuccess("");

    try {
      await action();
      await loadDetail(detail.ticket.MaYC);
      setSuccess(successMessage);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể thực hiện thao tác.",
      );
    } finally {
      setBusy(false);
    }
  }

  function handleCreateWarranty() {
    if (!detail || busy) return;
    const ticket = detail.ticket;
    if (ticket.NhomYeuCau !== 'Bảo hành' || ticket.MaBH || !ticket.ConQuyenLoi) return;
    if (!window.confirm(`Bạn có muốn lập phiếu bảo hành cho yêu cầu #${ticket.MaYC}?`)) return;
    void performAction(() => api(`/support/tickets/${ticket.MaYC}/warranty`, {method:'POST'}), 'Đã lập phiếu bảo hành thành công.');
  }
  function handleAssign() {
    if (!isAdmin || !detail || !employeeId) return;
    void performAction(() => api(`/support/tickets/${detail.ticket.MaYC}/assign`, {method:'PATCH',body:JSON.stringify({maNV:Number(employeeId)})}), 'Đã phân công nhân viên xử lý.');
  }
  function handleStatus() {
    if (!detail || !newStatus || newStatus === detail.ticket.TrangThai) return;
    void performAction(() => api(`/support/tickets/${detail.ticket.MaYC}/status`, {method:'PATCH',body:JSON.stringify({trangThai:newStatus,lyDo:reason.trim()})}), 'Đã cập nhật trạng thái yêu cầu.');
  }
  function handleMessage() {
    if (!detail || !message.trim() || !messageChannel) return;
    void performAction(async () => {await api(`/support/tickets/${detail.ticket.MaYC}/messages`, {method:'POST',body:JSON.stringify({maKenh:Number(messageChannel),noiDung:message.trim()})});setMessage('');}, 'Đã lưu nội dung tương tác.');
  }
  if (loading) return <main className="support-workspace"><p className="support-empty" role="status">Đang tải chi tiết yêu cầu…</p></main>;
  if (!detail) return <main className="support-workspace"><h1>Không thể hiển thị yêu cầu</h1><p className="support-feedback danger" role="alert">{error || 'Không tìm thấy dữ liệu yêu cầu.'}</p><Link className="support-button" href={backUrl}>Quay lại danh sách</Link></main>;
  const ticket = detail.ticket;
  const finished = ["Đã đóng", "Từ chối", "Đã hủy"].includes(ticket.TrangThai);
  const assignmentView = router.query.view === 'assignment';
  const warrantyView = router.query.view === 'warranty';
  const aftersalesView = router.query.view === 'aftersales';
  const listUrl = warrantyView ? `/${role}/warranties` : aftersalesView ? `/${role}/aftersales` : assignmentView ? `/${role}/support?view=assignment` : backUrl;
  const employeeName = employees.find(employee => employee.MaNV === ticket.MaNVXuLy)?.HoTen ?? (isStaff ? account?.HoTen : ticket.MaNVXuLy ? `Nhân viên #${ticket.MaNVXuLy}` : 'Chưa phân công');

  return <main className="support-workspace support-detail-page">
    <div className="support-breadcrumb">NHAI’S GREEN <span>/</span> {isAdmin ? 'Quản trị hậu mãi' : 'Yêu cầu của tôi'} <span>/</span> YC-{String(ticket.MaYC).padStart(4,'0')}</div>
    <header className="support-page-heading"><div><h1>{assignmentView ? 'Phân công yêu cầu' : warrantyView ? 'Bảo hành' : 'YC-'+String(ticket.MaYC).padStart(4,'0')} {assignmentView || warrantyView ? 'YC-'+String(ticket.MaYC).padStart(4,'0') : '· '+ticket.TieuDe}</h1><p>{assignmentView ? 'Lựa chọn nhân viên phụ trách và theo dõi việc tiếp nhận.' : 'Hồ sơ yêu cầu và toàn bộ quá trình hỗ trợ khách hàng.'}</p></div><Link className="support-text-link" href={listUrl}>← Danh sách</Link></header>
    {error && <p className="support-feedback danger" role="alert">{error}</p>}
    {success && <p className="support-feedback success" role="status">{success}</p>}
    <div className="support-detail-grid">
      <div className="support-detail-main">
        <section className="support-card ticket-overview">
          <div className="support-card-heading"><h2>{assignmentView ? ticket.TieuDe : 'Thông tin yêu cầu'}</h2><TicketBadge value={ticket.TrangThai}/></div>
          <dl className="support-facts"><div><dt>Khách hàng</dt><dd>{ticket.TenKhachHang ?? 'Chưa có thông tin'}</dd></div><div><dt>Nhóm / Kênh tiếp nhận</dt><dd>{ticket.NhomYeuCau} / {ticket.TenKenh ?? 'Chưa xác định'}</dd></div><div><dt>Mức ưu tiên</dt><dd><TicketBadge value={ticket.MucDo}/></dd></div></dl>
          <p className="support-description">{ticket.MoTa || 'Khách hàng chưa cung cấp mô tả.'}</p>
          <TicketImages ticketId={ticket.MaYC} allowUpload={!finished} compact />
          <p className="support-caption">Tiếp nhận: {formatDate(ticket.NgayTao)} · {ticket.LoaiYeuCau}</p>
        </section>
        {isAdmin && assignmentView && !finished && <section className="support-card support-assignment-editor"><div className="support-card-heading"><h2>Phân công nhân viên</h2><span className="ticket-badge neutral">Điều phối</span></div><p className="support-muted">Nhân viên hiện tại: {employeeName}</p><label htmlFor="assignment-main">Nhân viên phụ trách</label><select id="assignment-main" className="support-input" value={employeeId} onChange={e=>setEmployeeId(e.target.value)}><option value="">Chọn nhân viên</option>{employees.map(employee=><option key={employee.MaNV} value={employee.MaNV}>{employee.HoTen}</option>)}</select><div className="support-employee-options">{employees.map(employee=><button key={employee.MaNV} type="button" aria-pressed={String(employee.MaNV)===employeeId} onClick={()=>setEmployeeId(String(employee.MaNV))}><span className="support-avatar">{employee.HoTen.split(' ').at(-1)?.slice(0,1)}</span><strong>{employee.HoTen}</strong><span>{String(employee.MaNV)===employeeId?'Đã chọn':'Chọn'}</span></button>)}</div><div className="support-actions"><Link href={listUrl} className="support-button">Quay lại</Link><button className="support-button primary" disabled={busy||!employeeId} onClick={handleAssign}>{busy?'Đang lưu…':'Phân công'}</button></div></section>}
        {ticket.NhomYeuCau === 'Bảo hành' && !assignmentView && <>
          {!ticket.MaBH && <section className="support-card support-warranty-create"><div className="support-card-heading"><h2>Lập phiếu bảo hành</h2><span className={`ticket-badge ${ticket.ConQuyenLoi?'success':'warning'}`}>{ticket.ConQuyenLoi?'Đủ quyền lợi':'Cần đối chiếu'}</span></div><p className="support-muted">{ticket.MaChinhSach ? 'Chính sách áp dụng #'+ticket.MaChinhSach : 'Chưa có chính sách áp dụng'}. Phiếu được lập từ hồ sơ yêu cầu hiện tại.</p><button className="support-button primary" onClick={handleCreateWarranty} disabled={busy||finished||!ticket.ConQuyenLoi||!ticket.MaChinhSach}>{busy?'Đang lập phiếu…':'Lập phiếu bảo hành'}</button></section>}
          <WarrantyPanel key={`${ticket.MaYC}-${ticket.MaBH??0}`} maYC={ticket.MaYC}/>
        </>}
        {!assignmentView && <section className="support-card support-progress"><div className="support-card-heading"><h2>{isStaff?'Xác minh & xử lý yêu cầu':'Cập nhật tiến độ'}</h2>{finished&&<TicketBadge value={ticket.TrangThai}/>}</div><div className="support-progress-fields"><label>Trạng thái<select value={newStatus} disabled={busy||finished} onChange={e=>setNewStatus(e.target.value)}>{statuses.map(status=><option key={status}>{status}</option>)}</select></label><label>Nội dung xử lý<textarea rows={3} value={reason} disabled={busy||finished} onChange={e=>setReason(e.target.value)} placeholder="Ghi nhận tiến độ hoặc kết quả xử lý…"/></label></div><div className="support-progress-footer"><p>Nội dung được ghi vào lịch sử yêu cầu.</p><button className="support-button primary" onClick={handleStatus} disabled={busy||finished||!newStatus||newStatus===ticket.TrangThai}>{busy?'Đang lưu…':'Lưu trạng thái'}</button></div></section>}
        <section className="support-card support-conversation"><div className="support-card-heading"><h2>Trao đổi với khách hàng</h2><span className="support-muted">{detail.messages.filter(item=>item.NoiDung?.trim()).length} tương tác</span></div><div className="support-messages">{detail.messages.length ? detail.messages.map(item=><article key={item.MaTuongTac} className={item.HoTen===account?.HoTen?'outgoing':''}><p>{item.HoTen ?? 'Người gửi bên ngoài'} · {formatDate(item.ThoiGian)} · {item.TenKenh}</p><div>{item.NoiDung || 'Tệp đính kèm'}</div></article>) : <p className="support-muted">Chưa có nội dung trao đổi.</p>}</div><form className="support-message-form" onSubmit={e=>{e.preventDefault();handleMessage();}}><label className="support-message-channel">Kênh trao đổi<select value={messageChannel} disabled={busy||finished} onChange={e=>setMessageChannel(e.target.value)}>{channels.map(channel=><option key={channel.MaKenh} value={channel.MaKenh}>{channel.TenKenh}</option>)}</select></label><label className="support-message-compose"><span className="sr-only">Nội dung trao đổi</span><textarea rows={2} value={message} disabled={busy||finished} onChange={e=>setMessage(e.target.value)} placeholder={finished?'Yêu cầu đã kết thúc':'Nhập nội dung trao đổi…'}/></label><button className="support-button primary" disabled={busy||finished||!message.trim()||!messageChannel}>{busy?'Đang gửi…':'Gửi'}</button></form></section>
      </div>
      <aside className="support-detail-aside">
        <section className={`support-card support-sla-card ${ticket.QuaHanXuLy || ticket.QuaHanPhanHoi ? 'overdue':''}`}><div className="support-card-heading"><h2>Thời hạn SLA</h2><span aria-hidden="true">◷</span></div>{([{label:'Hạn phản hồi',date:ticket.HanPhanHoi,overdue:ticket.QuaHanPhanHoi},{label:'Hạn xử lý',date:ticket.HanXuLy,overdue:ticket.QuaHanXuLy}]).map(item=><div key={item.label} className="support-sla-row"><div><small>{item.label}</small><strong>{formatDate(item.date)}</strong></div><span className={`ticket-badge ${!item.date?'neutral':item.overdue?'danger':'success'}`}>{!item.date?'Chưa thiết lập':item.overdue?'Quá hạn':'Trong hạn'}</span></div>)}<p className="support-caption">Theo thời hạn hỗ trợ của yêu cầu.</p></section>
        <section className="support-card"><h2>{isAdmin?'Phân công nhân viên':'Phụ trách yêu cầu'}</h2><p className="support-muted">Nhân viên hiện tại</p><p className="support-assignee-name">{employeeName}</p>{isAdmin&&!assignmentView&&!finished&&<><label className="sr-only" htmlFor="assignment-side">Chọn nhân viên</label><select id="assignment-side" className="support-input" value={employeeId} onChange={e=>setEmployeeId(e.target.value)}><option value="">Chọn nhân viên</option>{employees.map(employee=><option key={employee.MaNV} value={employee.MaNV}>{employee.HoTen}</option>)}</select><button className="support-button support-full-width" disabled={busy||!employeeId} onClick={handleAssign}>{busy?'Đang lưu…':ticket.MaNVXuLy?'Thay đổi phân công':'Phân công nhân viên'}</button></>}{isStaff&&<Link className="support-text-link" href={`/${role}/appointments`}>Xem lịch hẹn được phân công ↗</Link>}</section>
        {assignmentView&&<section className="support-card support-assignment-note"><h2>Điều phối phù hợp</h2><ol><li>Đọc mô tả và mức ưu tiên của yêu cầu.</li><li>Chọn nhân viên đang hoạt động.</li><li>Theo dõi tiến độ và thời hạn xử lý.</li></ol></section>}
        <section className="support-card support-history"><h2>Lịch sử trạng thái</h2><ol>{detail.history.length ? [...detail.history].reverse().map(item=><li key={item.MaLSTS}><strong>{item.TrangThaiMoi}</strong>{item.LyDo&&<p>{item.LyDo}</p>}<small>{formatDate(item.ThoiGian)} · {item.HoTen}</small></li>) : <li><strong>{ticket.TrangThai}</strong><small>Tiếp nhận {formatDate(ticket.NgayTao)}</small></li>}</ol></section>
      </aside>
    </div>
  </main>;
}
