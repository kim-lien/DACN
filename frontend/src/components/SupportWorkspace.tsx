import Link from 'next/link';
import { useRouter } from 'next/router';
import { useState } from 'react';
import { useRemote } from './operations/shared';

export type WorkspaceTicket = {
  MaYC:number; TieuDe:string; NhomYeuCau:string; LoaiYeuCau:string; TrangThai:string; MucDo:string;
  TenKhachHang?:string; MaNVXuLy:number|null; HanXuLy?:string|null; QuaHanPhanHoi:boolean|null; QuaHanXuLy:boolean|null;
};
export function TicketBadge({value}:{value:string}) {
  const tone = ['Đã đóng','Hoàn tất','Đã xử lý'].includes(value) ? 'success' : ['Từ chối','Đã hủy','Khẩn cấp','Cao'].includes(value) ? 'danger' : ['Mới tạo','Đã tiếp nhận','Đang xác minh','Trung bình'].includes(value) ? 'warning' : 'info';
  return <span className={`ticket-badge ${tone}`}>{value}</span>;
}
export function SLABadge({ticket}:{ticket:Pick<WorkspaceTicket,'HanXuLy'|'QuaHanPhanHoi'|'QuaHanXuLy'>}) {
  if(ticket.QuaHanPhanHoi || ticket.QuaHanXuLy) return <span className="ticket-badge danger">Quá hạn</span>;
  return <span className={`ticket-badge ${ticket.HanXuLy ? 'success' : 'neutral'}`}>{ticket.HanXuLy ? 'Trong hạn' : 'Chưa thiết lập'}</span>;
}

export default function SupportWorkspace({role,group,tickets:supplied,loading:suppliedLoading,error:suppliedError,onRefresh}:{role:'admin'|'staff';group?:'Bảo hành'|'Hậu mãi';tickets?:WorkspaceTicket[];loading?:boolean;error?:string;onRefresh?:()=>void}) {
  const router=useRouter();
  const remote=useRemote<WorkspaceTicket[]>(supplied ? null : '/support/tickets');
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('');
  const [category,setCategory]=useState('');
  const [priority,setPriority]=useState('');
  const [assignment,setAssignment]=useState('');
  const [page,setPage]=useState(1);
  const assignmentView=role==='admin' && router.query.view==='assignment';
  const requestsView=router.query.view==='requests';
  const tickets=(supplied ?? remote.data ?? []).filter(ticket=>!group || ticket.NhomYeuCau===group);
  const loading=suppliedLoading ?? remote.loading;
  const error=suppliedError || remote.error;
  const closed=['Đã đóng','Từ chối','Đã hủy'];
  const title=group ? `Danh sách ${group.toLocaleLowerCase('vi-VN')}` : assignmentView ? 'Phân công nhân viên xử lý' : role==='staff' || requestsView ? 'Xác minh & quản lý yêu cầu' : 'Tổng quan hậu mãi';
  const description=group ? `Theo dõi và xử lý các yêu cầu ${group.toLocaleLowerCase('vi-VN')}${role==='staff' ? ' được phân công cho bạn' : ' của khách hàng'}.` : assignmentView ? 'Chọn một yêu cầu để xem hồ sơ và phân công người phụ trách.' : role==='staff' ? 'Các yêu cầu được phân công, tiến độ xử lý và thời hạn hỗ trợ.' : 'Theo dõi yêu cầu hỗ trợ và điều phối dịch vụ sau mua, thuê cây.';
  const stats=[
    {label:group ? `Tổng ${group.toLocaleLowerCase('vi-VN')}` : role==='staff'?'Được phân công':'Tổng yêu cầu',value:tickets.length,note:role==='staff'?'Trong phạm vi phụ trách':'Tất cả kênh tiếp nhận'},
    {label:assignmentView?'Chưa phân công':'Chờ xác minh',value:tickets.filter(t=>assignmentView ? !t.MaNVXuLy : ['Mới tạo','Đã tiếp nhận','Đang xác minh'].includes(t.TrangThai)).length,note:assignmentView?'Cần chọn người phụ trách':'Cần kiểm tra thông tin'},
    {label:'Đang xử lý',value:tickets.filter(t=>['Đang xử lý','Chờ khách hàng'].includes(t.TrangThai)).length,note:'Đang trong tiến trình'},
    {label:'Đã đóng',value:tickets.filter(t=>t.TrangThai==='Đã đóng').length,note:'Đã hoàn tất hỗ trợ'},
    {label:'Quá hạn',value:tickets.filter(t=>t.QuaHanPhanHoi||t.QuaHanXuLy).length,note:'Cần ưu tiên xử lý'},
  ];
  const keyword=search.trim().toLocaleLowerCase('vi-VN');
  const filtered=tickets.filter(t=>(!keyword || `${t.MaYC} YC-${t.MaYC} ${t.TieuDe} ${t.TenKhachHang??''}`.toLocaleLowerCase('vi-VN').includes(keyword)) && (!status || t.TrangThai===status) && (!category||t.NhomYeuCau===category) && (!priority||t.MucDo===priority) && (!assignment || (assignment==='unassigned'?!t.MaNVXuLy:Boolean(t.MaNVXuLy))));
  const pages=Math.max(1,Math.ceil(filtered.length/8));
  const currentPage=Math.min(page,pages);
  const visible=filtered.slice((currentPage-1)*8,currentPage*8);
  function detailUrl(ticket:WorkspaceTicket){return {pathname:`/${role}/supportdetail`,query:{id:ticket.MaYC,...(assignmentView?{view:'assignment'}:group?{view:group==='Bảo hành'?'warranty':'aftersales'}:requestsView?{view:'requests'}:{})}};}
  return <main className="support-workspace">
    <div className="support-breadcrumb">NHAI’S GREEN <span>/</span> {role==='admin'?'Quản trị hậu mãi':'Không gian nhân viên'} <span>/</span> {group??(assignmentView?'Phân công':'Yêu cầu')}</div>
    <header className="support-page-heading"><div><h1>{title}</h1><p>{description}</p></div><span className="workspace-section-tag">{role==='admin'?'Điều phối dịch vụ':'Công việc của tôi'}</span></header>
    <section className="support-stats" aria-label="Thống kê yêu cầu">{stats.map((stat,i)=><article key={stat.label} className={`support-stat ${i===0?'featured':''} ${i===4&&stat.value?'attention':''}`}><span>{stat.label}</span><strong>{loading?'—':String(stat.value).padStart(2,'0')}</strong><small>{stat.note}</small></article>)}</section>
    {error&&<p className="support-feedback danger" role="alert">{error}</p>}
    <div className="support-filters">
      <input aria-label="Tìm yêu cầu" placeholder="Tìm mã, tiêu đề hoặc khách hàng…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/>
      {!group&&<select aria-label="Lọc nhóm yêu cầu" value={category} onChange={e=>{setCategory(e.target.value);setPage(1);}}><option value="">Nhóm: Tất cả</option>{['Bảo hành','Hậu mãi','Đổi trả','Khiếu nại'].map(v=><option key={v}>{v}</option>)}</select>}
      <select aria-label="Lọc trạng thái" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="">Trạng thái: Tất cả</option>{[...new Set(tickets.map(t=>t.TrangThai))].map(v=><option key={v}>{v}</option>)}</select>
      {assignmentView?<select aria-label="Lọc phân công" value={assignment} onChange={e=>{setAssignment(e.target.value);setPage(1);}}><option value="">Phân công: Tất cả</option><option value="unassigned">Chưa phân công</option><option value="assigned">Đã phân công</option></select>:<select aria-label="Lọc ưu tiên" value={priority} onChange={e=>{setPriority(e.target.value);setPage(1);}}><option value="">Ưu tiên: Tất cả</option>{['Thấp','Trung bình','Cao','Khẩn cấp'].map(v=><option key={v}>{v}</option>)}</select>}
      <button className="support-button" disabled={loading} onClick={onRefresh??remote.reload}>{loading?'Đang tải…':'↻ Làm mới'}</button>
    </div>
    <section className="support-table-card" aria-label={title}><div className="support-table-scroll"><table className="support-table"><thead><tr><th>Mã yêu cầu</th><th>Tiêu đề yêu cầu</th><th>Khách hàng</th><th>Trạng thái</th><th>{assignmentView?'Phân công':'Ưu tiên'}</th><th>SLA xử lý</th><th>Thao tác</th></tr></thead><tbody>
      {visible.map(ticket=><tr key={ticket.MaYC}><td><Link className="ticket-code" href={detailUrl(ticket)}>YC-{String(ticket.MaYC).padStart(4,'0')}</Link></td><td><strong>{ticket.TieuDe}</strong><small>{group ? ticket.LoaiYeuCau : ticket.NhomYeuCau}</small></td><td>{ticket.TenKhachHang??'—'}</td><td><TicketBadge value={ticket.TrangThai}/></td><td>{assignmentView?<span className={`ticket-badge ${ticket.MaNVXuLy?'success':'warning'}`}>{ticket.MaNVXuLy?'Đã phân công':'Chưa phân công'}</span>:<TicketBadge value={ticket.MucDo}/>}</td><td><SLABadge ticket={ticket}/></td><td><Link className="support-text-link" href={detailUrl(ticket)}>Xem chi tiết <span aria-hidden="true">↗</span></Link></td></tr>)}
      {!visible.length&&<tr><td colSpan={7} className="support-empty">{loading?'Đang tải danh sách yêu cầu…':tickets.length?'Không có yêu cầu khớp bộ lọc.':'Chưa có yêu cầu trong danh sách.'}</td></tr>}
    </tbody></table></div><footer className="support-pagination"><span>{filtered.length?`Hiển thị ${(currentPage-1)*8+1}–${Math.min(currentPage*8,filtered.length)} trong ${filtered.length} yêu cầu`:'0 yêu cầu'}</span><button aria-label="Trang trước" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>‹</button><span className="support-page-number">{currentPage} / {pages}</span><button aria-label="Trang sau" disabled={currentPage>=pages} onClick={()=>setPage(currentPage+1)}>›</button></footer></section>
    <aside className="support-guidance"><span className="support-guidance-icon" aria-hidden="true">✓</span><div><h2>{assignmentView?'Điều phối đúng người, tiếp nhận đúng hạn':group==='Bảo hành'?'Bảo hành minh bạch, xử lý đúng quyền lợi':'Ưu tiên những yêu cầu cần được hỗ trợ'}</h2><p>{assignmentView?'Mở chi tiết yêu cầu để phân công hoặc thay đổi nhân viên phụ trách.':group==='Bảo hành'?'Đối chiếu chính sách, kiểm tra tình trạng cây và ghi nhận kết quả trước khi hoàn tất.':`Theo dõi tiến độ và trao đổi với khách hàng trong từng hồ sơ. ${tickets.filter(t=>!closed.includes(t.TrangThai)).length} yêu cầu chưa kết thúc.`}</p></div></aside>
  </main>;
}
