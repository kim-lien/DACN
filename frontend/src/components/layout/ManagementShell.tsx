import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import RoleGuard from '../RoleGuard';
import { getRoleLinks } from '../RoleNavigation';
import { logout } from '../../api/client';
import { useAccount } from '../../lib/useBrowserState';
import { ManagementContext } from './ManagementContext';

export default function ManagementShell({role,children}:{role:'admin'|'staff';children:ReactNode}) {
  const router=useRouter();
  const user=useAccount();
  const [open,setOpen]=useState(false);
  const menu=getRoleLinks(role);
  const path=router.asPath.split('?')[0];
  const view=typeof router.query.view==='string'?router.query.view:'';
  const primary=[
    {label:'Tổng quan hậu mãi',href:`/${role}/support`,key:'overview'},
    ...(role==='admin'?[{label:'Phân công nhân viên',href:'/admin/support?view=assignment',key:'assignment'}]:[]),
    {label:'Quản lý yêu cầu',href:`/${role}/support?view=requests`,key:'requests'},
    {label:'Xử lý bảo hành',href:`/${role}/warranties`,key:'warranty'},
    {label:'Hậu mãi & chăm sóc',href:`/${role}/aftersales`,key:'aftersales'},
    {label:'Quản lý lịch hẹn',href:`/${role}/appointments`,key:'appointments'},
    {label:'Theo dõi SLA',href:`/${role}/sla`,key:'sla'},
  ];
  const active=path.includes('/support')?(view==='assignment'?'assignment':view==='warranty'?'warranty':view==='aftersales'?'aftersales':view==='requests'?'requests':'overview'):path.includes('/warranties')?'warranty':path.includes('/aftersales')?'aftersales':path.includes('/appointments')?'appointments':path.endsWith('/sla')?'sla':'';
  const used=new Set(primary.map(item=>item.href.split('?')[0]));
  const extra=menu.filter(item=>!used.has(item.href));
  const groups=[...new Set(extra.map(item=>item.group))];
  return <RoleGuard allowedRoles={[role==='admin'?'Quản trị viên':'Nhân viên']}>
    <ManagementContext.Provider value={true}>
      <div className={`management ${open?'menu-open':''}`}>
        {open&&<button className="workspace-backdrop" aria-label="Đóng menu" onClick={()=>setOpen(false)}/>}
        <aside className="workspace-sidebar">
          <Link href={`/${role}/support`} className="workspace-brand">NHAI’s Green<small>CHĂM CÂY · GỬI NIỀM TIN</small></Link>
          <nav aria-label="Điều hướng quản lý">
            <div className="workspace-group workspace-primary-nav"><p>Không gian làm việc</p>{primary.map((item,i)=><Link key={item.key} href={item.href} aria-current={active===item.key?'page':undefined} onClick={()=>setOpen(false)}><span className="workspace-nav-number">{String(i+1).padStart(2,'0')}</span><span>{item.label}</span></Link>)}</div>
            <details className="workspace-more" open={!active || undefined}><summary>Quản lý cửa hàng & vận hành <span>⌄</span></summary>{groups.map(group=><div className="workspace-group" key={group}><p>{group}</p>{extra.filter(item=>item.group===group).map(item=><Link key={item.href} href={item.href} aria-current={path.replace(/-detail$/,'')===item.href?'page':undefined} onClick={()=>setOpen(false)}>{item.label}</Link>)}</div>)}</details>
          </nav>
          <div className="workspace-sidebar-note"><strong>Đồng hành cùng sắc xanh</strong><p>Theo dõi yêu cầu, chăm sóc đúng hẹn.</p><Link href="/">Về cửa hàng <span>↗</span></Link></div>
        </aside>
        <div className="workspace-body">
          <header className="workspace-header"><button type="button" className="workspace-toggle" aria-label={open?'Đóng menu':'Mở menu'} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>☰</button><div className="workspace-heading"><strong>Cổng hậu mãi & bảo hành đa kênh</strong><small>Mua cây / Thuê cây</small></div><div className="workspace-account"><span><strong>{user?.HoTen??'Tài khoản'}</strong><small>{role==='admin'?'Quản trị viên':'Nhân viên hỗ trợ'}</small></span><button type="button" onClick={logout}>Đăng xuất <span aria-hidden="true">↗</span></button></div></header>
          <div className="workspace-content">{children}</div>
        </div>
      </div>
    </ManagementContext.Provider>
  </RoleGuard>;
}
