const assert=require('node:assert/strict');
const http=require('node:http');
module.exports=async function fullWorkflows(t,{request,login,A,S,C,staff,otherStaff,sqlClient,base,database}){
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const plus=(n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
 const when=(minutes)=>new Date(Date.now()+minutes*60000).toISOString();
 let delivery,deliveryOther,productId,addressId,orderId,rentalId,rentalAsset;
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=';
 const deliveryBody={tenNguoiNhan:'Workflow customer',soDienThoai:'0901234567',tinhThanh:'TP.HCM',diaChiChiTiet:'Workflow location'};
 async function checkout(items,extra={}){return (await request('/checkout/place-order',C,'POST',{maDiaChi:addressId,delivery:deliveryBody,paymentMethod:'Chuyển khoản',items,...extra},201)).data;}
 async function payFor(maDH,maDT){for(const p of (await request('/payments',A)).data.filter(p=>(maDH&&p.MaDH===maDH)||(maDT&&p.MaDT===maDT))){if(p.TrangThai==='Chờ thanh toán'&&!['Hoàn cọc','Hoàn tiền'].includes(p.LoaiThanhToan))await request(`/payments/${p.MaTT}/confirm`,A,'PATCH',{maGiaoDich:'FULL-'+p.MaTT});}}
 async function advanceOrder(id){for(const state of ['Đã xác nhận','Đang chuẩn bị'])await request(`/orders/${id}/status`,A,'PATCH',{trangThai:state});}
 async function createTask(type,id){return request('/operations/tasks',A,'POST',{...(type==='Giao hàng mua'?{maDH:id}:{maDT:id}),loaiCongViec:type,maNV:delivery.user.MaNV,ngayHen:when(1),kinhDo:106.7,viDo:10.77},201);}
 await t.test('four roles, profile, password invalidation and delivery accounts',async()=>{
  for(const [name,email] of [['workflow_delivery','workflow-delivery@example.test'],['workflow_delivery_2','workflow-delivery2@example.test']])await request('/admin/manage/delivery-staff',A,'POST',{HoTen:name,Email:email,TenDangNhap:name,MatKhauMoi:'Demo@123456',TrangThai:1},201);
  delivery=await login('workflow_delivery');deliveryOther=await login('workflow_delivery_2');assert.equal(delivery.user.TenVaiTro,'Nhân viên giao nhận');assert.ok(delivery.user.MaNV);assert.equal(delivery.user.MaKH,null);
  await request('/admin/manage/products',delivery.accessToken,'GET',undefined,403);await request('/payments',delivery.accessToken,'GET',undefined,403);await request('/operations/assets',delivery.accessToken,'GET',undefined,403);
  const profile=await request('/account',C);assert.equal(profile.TenVaiTro,'Khách hàng');await request('/account',C,'PATCH',{hoTen:profile.HoTen,email:profile.Email,sdt:'0901234567',ngaySinh:'2000-01-01',gioiTinh:'Khác'});
  await request('/auth/register',null,'POST',{tenDangNhap:'workflow_password',hoTen:'Password test',email:'workflow-password@example.test',matKhau:'Demo@123456'},201);
  const signed=await login('workflow_password');await request('/account/password',signed.accessToken,'PATCH',{matKhauCu:'wrong',matKhauMoi:'Changed@123456'},400);await request('/account/password',signed.accessToken,'PATCH',{matKhauCu:'Demo@123456',matKhauMoi:'Changed@123456'});await request('/account',signed.accessToken,'GET',undefined,401);await request('/auth/login',null,'POST',{tenDangNhap:'workflow_password',matKhau:'Changed@123456'},201);
 });
 await t.test('coordinate validation, address ownership and initial asset inventory',async()=>{
  const address=await request('/addresses',C,'POST',{...deliveryBody,macDinh:false,kinhDo:106.7,viDo:10.77},201);addressId=address.maDiaChi;
  const saved=(await request('/addresses',C)).data.find(a=>a.MaDiaChi===addressId);assert.equal(saved.KinhDo,106.7);assert.equal(saved.ViDo,10.77);
  await request('/addresses',C,'POST',{...deliveryBody,kinhDo:181,viDo:10},400);await request('/addresses',C,'POST',{...deliveryBody,kinhDo:106},400);
  const category=(await request('/admin/manage/categories',A)).rows.find(r=>r.TrangThai===1),warehouse=(await request('/admin/manage/warehouses',A)).rows.find(r=>r.TrangThai===1);
  const product=await request('/admin/manage/products',A,'POST',{TenSP:'Full workflow plant',MaDM:category.MaDM,LoaiSanPham:'Bán và thuê',GiaBan:100000,GiaThueTheoNgay:1000,GiaTriCay:100000,NoiBat:1,TrangThai:1},201);productId=product.id;
  await request('/admin/manage/inventory',A,'POST',{MaSP:productId,MaKho:warehouse.MaKho,SoLuongTon:3,reason:'Initial full workflow stock'},201);
  const assets=(await request('/operations/assets?q=Full%20workflow%20plant',A));assert.equal(assets.length,3);assert.ok(assets.every(a=>a.MaDinhDanh.startsWith('CAY-')));
  await request(`/operations/assets/${assets[0].MaCay}/health`,S,'PATCH',{tinhTrang:'Cần thay đất',trangThai:'Bảo dưỡng'});assert.equal((await request('/stock/products/'+productId)).data.SoLuongKhaDung,2);
  await request(`/operations/assets/${assets[0].MaCay}/photos`,S,'POST',{dataUrl:png},201);assert.equal((await request(`/operations/assets/${assets[0].MaCay}/photos`,A)).length,1);
  await request(`/operations/assets/${assets[0].MaCay}/health`,S,'PATCH',{tinhTrang:'Đã thay đất, đủ điều kiện sử dụng',trangThai:'Trong kho'});assert.equal((await request('/stock/products/'+productId)).data.SoLuongKhaDung,3);
  const p=(await request('/plants/'+productId)).data;assert.equal(p.NoiBat,1);assert.equal(p.SoLuongKhaDung,3);
  const stock=(await request('/admin/manage/inventory',A)).rows.find(r=>r.MaSP===productId),otherProduct=(await request('/plants')).data.find(r=>r.MaSP!==productId);await request('/admin/manage/inventory/'+stock.MaTonKho,A,'PATCH',{MaSP:otherProduct.MaSP,reason:'Không được đổi danh tính cây qua dòng tồn'},400);assert.ok((await request('/operations/assets?q=Full%20workflow%20plant',A)).every(a=>a.MaSP===productId));
 });
 await t.test('promotion quote, quotas, cancellation release and original price snapshots',async()=>{
  const program=await request('/admin/manage/promotions',A,'POST',{TenKM:'Full workflow promotion',LoaiKM:'Giảm giá',MaApDung:'WORKFLOW10',NgayBatDau:plus(-1)+'T00:00',NgayKetThuc:plus(2)+'T23:59',SoLuotToiDa:1,TrangThai:1},201);
  const rule=await request('/admin/manage/promotion-rules',A,'POST',{MaKM:program.id,DoiTuong:'Mua cây',MaSP:productId,PhanTramGiam:10,SoLuongGioiHan:1},201);
  const items=[{maSP:productId,loaiGiaoDich:'Mua',soLuong:1}],quote=await request('/checkout/quote',C,'POST',{items,maKM:program.id},201);assert.equal(quote.total,90000);assert.equal(quote.discount,10000);
  const first=await checkout(items,{maKM:program.id,quoteHash:quote.hash});await request('/checkout/quote',C,'POST',{items,maKM:program.id},400);
  await request(`/orders/${first.maDH}/status`,A,'PATCH',{trangThai:'Đã hủy'});const used=(await sqlClient.query(`SELECT "SoLuongDaDung" FROM public."ChiTietKhuyenMai" WHERE "MaCTKM"=$1`,[rule.id])).rows[0];assert.equal(used.SoLuongDaDung,0);
  const nextQuote=await request('/checkout/quote',C,'POST',{items,maKM:program.id},201);const placed=await checkout(items,{maKM:program.id,quoteHash:nextQuote.hash});orderId=placed.maDH;
  const line=(await sqlClient.query(`SELECT * FROM public."ChiTietDonHang" WHERE "MaDH"=$1`,[orderId])).rows[0];assert.equal(Number(line.DonGiaGoc),100000);assert.equal(Number(line.DonGia),90000);assert.equal(line.MaCTKM,rule.id);
  const detail=await request('/operations/orders/'+orderId,C);assert.notEqual(detail.order.MaDiaChiGiao,addressId);
  await request('/addresses/'+addressId,C,'PUT',{...deliveryBody,diaChiChiTiet:'Changed address book',kinhDo:106.8,viDo:10.8});const still=await request('/operations/orders/'+orderId,C);assert.equal(still.order.KinhDo,106.7);assert.equal(still.order.ViDo,10.77);
 });
 await t.test('purchase assignment, courier GIS scope, images and atomic delivery',async()=>{
  await request('/operations/orders/'+orderId+'/assign',A,'PATCH',{maNV:staff.user.MaNV});await request('/operations/orders/'+orderId,otherStaff.accessToken,'GET',undefined,403);await advanceOrder(orderId);await payFor(orderId,null);
  let task=await createTask('Giao hàng mua',orderId);const D=delivery.accessToken;
  await request('/operations/tasks',A,'POST',{maDH:orderId,loaiCongViec:'Giao hàng mua',maNV:deliveryOther.user.MaNV,ngayHen:when(180),kinhDo:106.8,viDo:10.8},409);assert.equal((await request('/operations/orders/'+orderId,C)).order.KinhDo,106.7);
  await request(`/orders/${orderId}/status`,A,'PATCH',{trangThai:'Đang giao'},400);
  await request('/operations/tasks/'+task.MaCongViec,deliveryOther.accessToken,'GET',undefined,403);const otherCustomer=await login('nhai5');await request('/operations/tasks/'+task.MaCongViec,otherCustomer.accessToken,'GET',undefined,403);
  await request('/operations/tasks/'+task.MaCongViec,D,'PATCH',{trangThai:'Đã nhận'});await request('/operations/tasks/'+task.MaCongViec,D,'PATCH',{trangThai:'Đang thực hiện'});
  await request('/operations/tasks/'+task.MaCongViec,D,'PATCH',{trangThai:'Thất bại',ketQua:'Khách chưa có mặt, cần giao lại'});
  assert.equal((await request('/stock/products/'+productId)).data.SoLuongKhaDung,2);
  task=await createTask('Giao hàng mua',orderId);await request('/operations/tasks/'+task.MaCongViec,D,'PATCH',{trangThai:'Đã nhận'});await request('/operations/tasks/'+task.MaCongViec,D,'PATCH',{trangThai:'Đang thực hiện'});
  await request('/operations/tasks/'+task.MaCongViec+'/photos',D,'POST',{dataUrl:png},201);assert.equal((await request('/operations/tasks/'+task.MaCongViec+'/photos',C)).length,1);
  await request('/operations/tasks/'+task.MaCongViec,D,'PATCH',{trangThai:'Hoàn tất',ketQua:'Đã giao đủ cây và đối chiếu thanh toán'});const done=await request('/operations/tasks/'+task.MaCongViec,D);assert.equal(done.task.TrangThai,'Hoàn tất');assert.ok(done.task.NgayHoanTat);assert.equal((await request('/operations/orders/'+orderId,C)).order.TrangThai,'Đã giao');assert.equal((await request('/stock/products/'+productId)).data.SoLuongTon,2);
  await request('/operations/tasks/'+task.MaCongViec,D,'PATCH',{trangThai:'Hoàn tất',ketQua:'Repeated completion'},400);
 });
 await t.test('rental handover uses permanent plant identity and scoped GIS points',async()=>{
  const placed=await checkout([{maSP:productId,loaiGiaoDich:'Thuê',soLuong:1,ngayBatDauThue:day,ngayKetThucThue:plus(7),goiThue:'Cơ bản'}]);rentalId=placed.maDTs[0];await request(`/rentals/${rentalId}/assign`,A,'PATCH',{maNV:staff.user.MaNV});await payFor(null,rentalId);await request(`/rentals/${rentalId}/status`,A,'PATCH',{trangThai:'Đã xác nhận'});
  await request(`/rentals/${rentalId}/assign`,A,'PATCH',{maNV:delivery.user.MaNV},400);assert.equal((await request('/operations/rentals/'+rentalId,C)).order.MaNV,staff.user.MaNV);
  const g=await createTask('Giao cây thuê',rentalId),D=delivery.accessToken;await request(`/operations/tasks/${g.MaCongViec}`,D,'PATCH',{trangThai:'Đã nhận'});await request(`/operations/tasks/${g.MaCongViec}`,D,'PATCH',{trangThai:'Đang thực hiện'});const info=await request(`/operations/tasks/${g.MaCongViec}`,D);assert.equal(info.assets.length,1);rentalAsset=info.assets[0];
  await request(`/operations/tasks/${g.MaCongViec}`,D,'PATCH',{trangThai:'Hoàn tất',ketQua:'Đã bàn giao cây thuê',kiemTra:[{maCay:rentalAsset.MaCay,tinhTrang:'Cây khỏe, chậu nguyên vẹn'}]});const detail=await request('/operations/rentals/'+rentalId,C);assert.equal(detail.order.TrangThai,'Đang thuê');assert.equal(detail.items[0].MaCayThucTe,rentalAsset.MaDinhDanh);
  await request(`/operations/locations/rental/${rentalId}`,C,'PATCH',{kinhDo:106.71,viDo:10.78},403);
  await request(`/operations/locations/rental/${rentalId}`,A,'PATCH',{kinhDo:106.7,viDo:10.77});
  await request(`/operations/locations/address/${addressId}`,A,'PATCH',{kinhDo:106.8,viDo:10.8});
  const points=await request('/operations/gis',C);assert.ok(points.points.some(p=>p.id==='rental-'+rentalId));assert.ok(!points.points.some(p=>p.id==='address-'+detail.order.MaDiaChiGiao));const other=await login('nhai5');assert.ok(!(await request('/operations/gis',other.accessToken)).points.some(p=>p.id==='rental-'+rentalId));assert.ok(!(await request('/operations/gis',deliveryOther.accessToken)).points.some(p=>p.id==='rental-'+rentalId));
  const nearby=await request('/operations/gis?lat=10.77&lng=106.7&radius=1',C);assert.ok(nearby.points.every(p=>p.distance<=1));await request('/operations/gis?lat=100&lng=1',C,'GET',undefined,400);
  await request(`/operations/assets/${rentalAsset.MaCay}/health`,otherStaff.accessToken,'PATCH',{tinhTrang:'Not assigned'},403);
 });
 await t.test('customer-confirmed extension cancels unaccepted pickup and creates one additional payment',async()=>{
  const pickup=await createTask('Thu hồi cây',rentalId);const quote=await request(`/operations/rentals/${rentalId}/extension-quote`,C,'POST',{ngayKetThucMoi:plus(10)},201);assert.equal(quote.tienBoSung,3000);
  await request(`/operations/rentals/${rentalId}/extensions`,C,'POST',{ngayKetThucMoi:plus(10),tienDaXacNhan:1},409);
  const extension=await request(`/operations/rentals/${rentalId}/extensions`,C,'POST',{ngayKetThucMoi:plus(10),tienDaXacNhan:quote.tienBoSung},201);
  await request(`/operations/extensions/${extension.MaGiaHan}`,S,'PATCH',{agree:true},403);await request(`/operations/extensions/${extension.MaGiaHan}`,A,'PATCH',{agree:true});await request(`/operations/extensions/${extension.MaGiaHan}`,A,'PATCH',{agree:true},400);
  assert.equal((await request(`/operations/tasks/${pickup.MaCongViec}`,A)).task.TrangThai,'Đã hủy');assert.equal((await request('/operations/rentals/'+rentalId,C)).order.NgayKetThuc,plus(10));await payFor(null,rentalId);
 });
 await t.test('care consent, employee ownership, costs and history feed rental settlement',async()=>{
  const schedule=await request('/operations/care',A,'POST',{maCay:rentalAsset.MaCay,maNV:staff.user.MaNV,ngayHen:when(1),noiDung:'Kiểm tra độ ẩm và bổ sung dinh dưỡng',phiDuKien:20000},201);
  await request(`/operations/care/${schedule.MaLichCS}`,S,'PATCH',{trangThai:'Đã xác nhận'},400);const other=await login('nhai5');await request(`/operations/care/${schedule.MaLichCS}/consent`,other.accessToken,'PATCH',{agree:true},403);
  await request(`/operations/care/${schedule.MaLichCS}/consent`,C,'PATCH',{agree:true});await request(`/operations/care/${schedule.MaLichCS}`,otherStaff.accessToken,'PATCH',{trangThai:'Đang thực hiện'},403);
  await sqlClient.query(`UPDATE public."LichChamSoc" SET "NgayHen"=LOCALTIMESTAMP(0)-INTERVAL '1 minute' WHERE "MaLichCS"=$1`,[schedule.MaLichCS]);await request(`/operations/care/${schedule.MaLichCS}`,S,'PATCH',{trangThai:'Đang thực hiện'});await request(`/operations/care/${schedule.MaLichCS}`,S,'PATCH',{trangThai:'Hoàn tất',ketQua:'Đã kiểm tra, tưới nước và bón phân',tinhTrang:'Cây xanh tốt'});
  const detail=await request(`/operations/care/${schedule.MaLichCS}`,C);assert.equal(Number(detail.care.PhiThucTe),20000);assert.ok(detail.history.length>=3);const balance=(await sqlClient.query(`SELECT * FROM public."vwQuyetToanThue" WHERE "MaDT"=$1`,[rentalId])).rows[0];assert.equal(Number(balance.PhiChamSoc),20000);await payFor(null,rentalId);
  assert.equal((await request('/operations/rentals/'+rentalId,C)).items[0].TinhTrangHienTai,'Cây xanh tốt');
  const delegated=await request('/operations/care',A,'POST',{maCay:rentalAsset.MaCay,maNV:otherStaff.user.MaNV,ngayHen:when(180),noiDung:'Lịch chăm sóc do nhân viên khác thực hiện',phiDuKien:0},201);const delegatedMap=await request('/operations/gis',otherStaff.accessToken);assert.equal(delegatedMap.points.find(p=>p.id==='rental-'+rentalId).link,'/staff/care?id='+delegated.MaLichCS);await request('/operations/rentals/'+rentalId,otherStaff.accessToken,'GET',undefined,403);await request(`/operations/care/${delegated.MaLichCS}`,A,'PATCH',{trangThai:'Đã hủy',ketQua:'Kết thúc kiểm thử liên kết GIS'});
  const ongoing=await request('/operations/care',A,'POST',{maCay:rentalAsset.MaCay,maNV:staff.user.MaNV,ngayHen:when(2),noiDung:'Kiểm tra trước thu hồi',phiDuKien:0},201);
  await request(`/operations/care/${ongoing.MaLichCS}/consent`,C,'PATCH',{agree:true});await sqlClient.query(`UPDATE public."LichChamSoc" SET "NgayHen"=LOCALTIMESTAMP(0)-INTERVAL '1 minute' WHERE "MaLichCS"=$1`,[ongoing.MaLichCS]);await request(`/operations/care/${ongoing.MaLichCS}`,S,'PATCH',{trangThai:'Đang thực hiện'});
  const blockedPickup=await createTask('Thu hồi cây',rentalId);await request(`/operations/tasks/${blockedPickup.MaCongViec}`,delivery.accessToken,'PATCH',{trangThai:'Đã nhận'});await request(`/operations/tasks/${blockedPickup.MaCongViec}`,delivery.accessToken,'PATCH',{trangThai:'Đang thực hiện'},400);assert.equal((await request(`/operations/tasks/${blockedPickup.MaCongViec}`,A)).task.TrangThai,'Đã nhận');
  await request(`/operations/care/${ongoing.MaLichCS}`,S,'PATCH',{trangThai:'Hoàn tất',ketQua:'Đã hoàn tất kiểm tra trước thu hồi'});await request(`/operations/tasks/${blockedPickup.MaCongViec}`,A,'PATCH',{trangThai:'Đã hủy',ketQua:'Lập lại lịch thu hồi sau khi chăm sóc'});
 });
 await require('./relocation-workflows.cjs')(t,{request,A,S,C,staff,delivery,sqlClient,when,rentalId,rentalAsset,addressId});
 await t.test('pickup does not return unchecked trees to available inventory',async()=>{
  const pendingCare=await request('/operations/care',A,'POST',{maCay:rentalAsset.MaCay,maNV:staff.user.MaNV,ngayHen:when(120),noiDung:'Lịch sau khi thu hồi cần hủy',phiDuKien:0},201);
  const pickup=await createTask('Thu hồi cây',rentalId),D=delivery.accessToken;await request(`/operations/tasks/${pickup.MaCongViec}`,D,'PATCH',{trangThai:'Đã nhận'});await request(`/operations/tasks/${pickup.MaCongViec}`,D,'PATCH',{trangThai:'Đang thực hiện'});await request(`/operations/tasks/${pickup.MaCongViec}`,D,'PATCH',{trangThai:'Hoàn tất',ketQua:'Đã thu hồi và chuyển cây về kho',kiemTra:[{maCay:rentalAsset.MaCay,tinhTrang:'Cây nguyên vẹn'}]});assert.equal((await request('/operations/assets/'+rentalAsset.MaCay,A)).asset.TrangThai,'Chờ nhận kho');
  assert.equal((await request(`/operations/care/${pendingCare.MaLichCS}`,C)).care.TrangThai,'Đã hủy');await request('/operations/care',A,'POST',{maCay:rentalAsset.MaCay,maNV:staff.user.MaNV,ngayHen:when(180),noiDung:'Không được chăm sóc tại khách sau thu hồi'},400);
  await request(`/operations/assets/${rentalAsset.MaCay}/health`,S,'PATCH',{tinhTrang:'Trying to release before receiving',trangThai:'Trong kho'},400);await request(`/rentals/${rentalId}/status`,S,'PATCH',{trangThai:'Đã trả'},400);
  const settlement=await request(`/rentals/${rentalId}/settlement`,S);await request(`/rentals/${rentalId}/inspection`,S,'PATCH',{maCTDT:settlement.items[0].MaCTDT,tinhTrang:'Cây nguyên vẹn, kiểm tra rễ bình thường',trachNhiem:'Không có lỗi',tienBoiThuong:0});const before=(await request('/stock/products/'+productId)).data.SoLuongKhaDung;
  await request(`/rentals/${rentalId}/status`,S,'PATCH',{trangThai:'Đã trả'});assert.equal((await request('/stock/products/'+productId)).data.SoLuongKhaDung,before);assert.equal((await request('/operations/assets/'+rentalAsset.MaCay,A)).asset.TrangThai,'Chờ kiểm tra');
  await request(`/operations/assets/${rentalAsset.MaCay}/health`,S,'PATCH',{tinhTrang:'Đã kiểm tra và vệ sinh, đủ điều kiện cho thuê',trangThai:'Trong kho'});assert.equal((await request('/stock/products/'+productId)).data.SoLuongKhaDung,before+1);
  await request(`/rentals/${rentalId}/settle`,A,'PATCH',{});const refund=(await request(`/rentals/${rentalId}/settlement`,A)).payments.find(p=>p.LoaiThanhToan==='Hoàn cọc');assert.equal(Number(refund.SoTien),150000);await request(`/payments/${refund.MaTT}/confirm`,A,'PATCH',{maGiaoDich:'FULL-REFUND-'+rentalId,xacNhanHoanTien:true});assert.equal((await request(`/rentals/${rentalId}/settlement`,C)).order.TrangThaiQuyetToan,'Đã quyết toán');
  const again=await checkout([{maSP:productId,loaiGiaoDich:'Thuê',soLuong:1,ngayBatDauThue:day,ngayKetThucThue:plus(3),goiThue:'Cơ bản'}]);assert.equal((await request('/operations/rentals/'+again.maDTs[0],C)).items[0].MaCayThucTe,rentalAsset.MaDinhDanh);await request(`/rentals/${again.maDTs[0]}/status`,A,'PATCH',{trangThai:'Đã hủy'});
 });
 await require('./scheduling-workflows.cjs')(t,{request,A,S,C,staff,otherStaff,delivery,sqlClient,base,when,productId,database});
 await require('./address-workflows.cjs')(t,{request,login,C,base});
 await t.test('notifications, dashboard, reports, CSV and geocoder caching',async()=>{
  for(const token of [A,S,C,delivery.accessToken])await request('/operations/dashboard',token);
  const notifications=await request('/operations/notifications',C);assert.ok(notifications.items.length);await request('/operations/notifications/read-all',C,'PATCH',{});assert.equal((await request('/operations/notifications',C)).unread,0);
  const report=await request('/operations/reports',A);assert.ok(report.monthly.length);assert.ok(report.monthly.some(r=>Number(r.DoanhThuBan)>0));await request('/operations/reports',C,'GET',undefined,403);
  const response=await fetch(base+'/operations/reports/export?kind=monthly',{headers:{Authorization:'Bearer '+A}});assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/text\/csv/);assert.match(await response.text(),/DoanhThuBan/);
  let calls=0;const server=http.createServer((req,res)=>{calls++;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({features:[{geometry:{coordinates:[106.7,10.77]},properties:{name:'Test place',city:'Test city'}}]}));});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const previous=process.env.GEOCODER_URL;process.env.GEOCODER_URL=`http://127.0.0.1:${server.address().port}/api/`;try{const first=await request('/operations/geocode?q=Workflow%20test%20place',C);assert.equal(first[0].lat,10.77);await request('/operations/geocode?q=Workflow%20test%20place',C);assert.equal(calls,1);}finally{if(previous===undefined)delete process.env.GEOCODER_URL;else process.env.GEOCODER_URL=previous;await new Promise(resolve=>server.close(resolve));}
 });
};
