import 'package:flutter/material.dart';
import 'api.dart';
import 'account.dart';
import 'admin.dart';
import 'commerce.dart';
import 'geo.dart';
import 'support.dart';
import 'work.dart';
import 'ui.dart';
import 'theme.dart';

class Workspace extends StatefulWidget {
  const Workspace({super.key, required this.api, required this.logout});
  final RestApi api;
  final Future<void> Function() logout;
  @override
  State<Workspace> createState() => _WorkspaceState();
}

class _Destination {
  const _Destination(this.name, this.icon, this.page);
  final String name;
  final IconData icon;
  final Widget Function() page;
}

class _WorkspaceState extends State<Workspace> {
  final scaffoldKey = GlobalKey<ScaffoldState>();
  late final Cart cart = Cart(
    widget.api.session.user['MaNguoiDung'] ??
        widget.api.session.user['TenDangNhap'],
  );
  int selected = 0;
  String? cartError;
  @override
  void initState() {
    super.initState();
    cart.load().catchError((Object e) {
      if (mounted) {
        setState(() => cartError = 'Không đọc được giỏ hàng đã lưu.');
      }
    });
  }

  @override
  void dispose() {
    cart.dispose();
    super.dispose();
  }

  Future<void> follow(BuildContext c, String link) async {
    final u = Uri.tryParse(link);
    if (u == null) return;
    final id =
        u.queryParameters['id'] ??
        u.queryParameters['ticketId'] ??
        u.queryParameters['maYC'];
    final p = u.path;
    Widget? target;
    if (p.contains('support-detail') || p.contains('ticket')) {
      target = id == null ? tickets(widget.api) : ticketDetail(widget.api, id);
    } else if (p.contains('appointment')) {
      target = id == null
          ? appointments(widget.api)
          : appointmentDetail(widget.api, id);
    } else if (p.contains('rental')) {
      target = id == null ? rentals(widget.api) : rentalDetail(widget.api, id);
    } else if (p.contains('order')) {
      target = id == null
          ? purchases(widget.api)
          : purchaseDetail(widget.api, id);
    } else if (p.contains('care')) {
      target = id == null
          ? ScheduleList(api: widget.api, kind: 'care')
          : careDetail(widget.api, id);
    } else if (p.contains('delivery') || p.contains('task')) {
      target = id == null
          ? ScheduleList(api: widget.api, kind: 'tasks')
          : taskDetail(widget.api, id);
    } else if (p.contains('support') ||
        p.contains('warrant') ||
        p.contains('aftersales') ||
        p.contains('sla')) {
      target = id == null ? tickets(widget.api) : ticketDetail(widget.api, id);
    } else if (p.contains('payment') && widget.api.admin) {
      target = payments(widget.api);
    }
    if (target != null) {
      await open(c, target);
    } else if (c.mounted) {
      notify(c, 'Mở mục tương ứng trong danh mục để xem thông tin.');
    }
  }

  Widget notifications() => RemotePage(
    title: 'Thông báo',
    load: () => widget.api.get('/operations/notifications'),
    builder: (c, data, reload) {
      final m = record(data);
      return [
        Text('${m['unread'] ?? 0} thông báo chưa đọc'),
        ActionButton('Đánh dấu tất cả đã đọc', () async {
          await widget.api.patch('/operations/notifications/read-all');
          reload();
        }),
        for (final r in rows(m['items']))
          Card(
            child: ListTile(
              leading: Icon(
                truth(r['DaDoc'])
                    ? Icons.notifications_none
                    : Icons.notifications_active,
                color: green,
              ),
              title: Text('${r['TieuDe']}'),
              subtitle: Text('${r['NoiDung']}\n${date(r['NgayTao'])}'),
              onTap: () async {
                await execute(c, () async {
                  await widget.api.patch(
                    '/operations/notifications/${r['MaThongBao']}',
                  );
                  if (c.mounted && r['LienKet'] != null) {
                    await follow(c, '${r['LienKet']}');
                  }
                });
                reload();
              },
            ),
          ),
        if (rows(m['items']).isEmpty) const Text('Chưa có thông báo.'),
      ];
    },
  );
  Widget dashboard() => RemotePage(
    title: 'Xin chào, ${widget.api.session.name}',
    load: () => widget.api.get('/operations/dashboard'),
    builder: (c, data, reload) {
      final m = record(data);
      return [
        Text(widget.api.role, style: const TextStyle(color: muted)),
        if (cartError != null) Text(cartError!),
        ...document({
          'counts': m['counts'],
          'personal': m['personal'],
          'stock': m['stock'],
        }),
        for (final group in {
          'tasks': 'Giao nhận sắp tới',
          'care': 'Lịch chăm sóc',
          'appointments': 'Lịch hẹn hỗ trợ',
          'expiring': 'Hợp đồng sắp hết hạn',
        }.entries)
          if (rows(m[group.key]).isNotEmpty) ...[
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 14),
              child: Text(
                group.value,
                style: Theme.of(c).textTheme.titleMedium,
              ),
            ),
            for (final r in rows(m[group.key]))
              RowTile(
                r,
                onTap: () => open(c, switch (group.key) {
                  'tasks' => taskDetail(widget.api, r['MaCongViec']),
                  'care' => careDetail(widget.api, r['MaLichCS']),
                  'appointments' => appointmentDetail(widget.api, r['MaLich']),
                  _ => rentalDetail(widget.api, r['MaDT']),
                }),
              ),
          ],
      ];
    },
  );
  List<_Destination> get destinations {
    final a = widget.api;
    return [
      _Destination('Trang chủ', Icons.home_outlined, dashboard),
      if (a.customer) ...[
        _Destination(
          'Cây xanh',
          Icons.spa_outlined,
          () => CatalogPage(api: a, cart: cart),
        ),
        _Destination(
          'Giỏ hàng',
          Icons.shopping_bag_outlined,
          () => CartPage(api: a, cart: cart),
        ),
      ],
      if (!a.delivery) ...[
        _Destination(
          'Đơn mua hàng',
          Icons.receipt_long_outlined,
          () => purchases(a),
        ),
        _Destination(
          'Đơn thuê và hợp đồng',
          Icons.description_outlined,
          () => rentals(a),
        ),
        if (a.customer || a.admin)
          _Destination('Gia hạn thuê', Icons.more_time, () => extensions(a)),
        _Destination('Yêu cầu hỗ trợ', Icons.support_agent, () => tickets(a)),
        _Destination(
          'Bảo hành',
          Icons.verified_user_outlined,
          () => tickets(a, group: 'Bảo hành'),
        ),
        _Destination(
          'Hậu mãi',
          Icons.favorite_outline,
          () => tickets(a, group: 'Hậu mãi'),
        ),
        _Destination(
          'Đổi trả',
          Icons.swap_horiz,
          () => tickets(a, group: 'Đổi trả'),
        ),
        _Destination(
          'Lịch hẹn hỗ trợ',
          Icons.event_outlined,
          () => appointments(a),
        ),
        _Destination(
          'Lịch chăm sóc cây',
          Icons.eco_outlined,
          () => ScheduleList(api: a, kind: 'care'),
        ),
      ],
      if (a.admin || a.delivery) ...[
        _Destination(
          'Giao nhận',
          Icons.local_shipping_outlined,
          () => ScheduleList(api: a, kind: 'tasks'),
        ),
        _Destination(
          'Lịch sử giao nhận',
          Icons.history,
          () => ScheduleList(api: a, kind: 'tasks', history: true),
        ),
      ],
      if (a.staff || a.admin) ...[
        _Destination('Hồ sơ từng cây', Icons.qr_code, () => assets(a)),
        _Destination(
          'Theo dõi SLA',
          Icons.timer_outlined,
          () => tickets(a, sla: true),
        ),
      ],
      if (a.admin) ...[
        for (final e in {
          'products': 'Sản phẩm',
          'categories': 'Danh mục cây',
          'warehouses': 'Kho hàng',
          'inventory': 'Tồn kho',
          'promotions': 'Khuyến mãi',
          'promotion-rules': 'Điều kiện khuyến mãi',
          'services': 'Dịch vụ',
          'customers': 'Khách hàng',
          'staff': 'Nhân viên',
          'delivery-staff': 'Nhân viên giao nhận',
        }.entries)
          _Destination(
            e.value,
            Icons.inventory_2_outlined,
            () => ManagePage(api: a, section: e.key, title: e.value),
          ),
        _Destination(
          'Thanh toán và hoàn tiền',
          Icons.payments_outlined,
          () => payments(a),
        ),
        _Destination('Báo cáo', Icons.bar_chart, () => ReportsPage(api: a)),
      ],
      if (a.staff) ...[
        _Destination(
          'Tồn kho',
          Icons.inventory_2_outlined,
          () => RemotePage(
            title: 'Tồn kho',
            load: () => a.get('/staff/directory/inventory'),
            builder: (c, d, r) => document(d),
          ),
        ),
        _Destination(
          'Khách hàng',
          Icons.people_outline,
          () => RemotePage(
            title: 'Khách hàng',
            load: () => a.get('/staff/directory/customers'),
            builder: (c, d, r) => document(d),
          ),
        ),
      ],
      _Destination(
        'Bản đồ',
        Icons.map_outlined,
        () => GeoPage(api: a, follow: follow),
      ),
      _Destination('Thông báo', Icons.notifications_outlined, notifications),
      if (a.customer)
        _Destination(
          'Sổ địa chỉ',
          Icons.location_on_outlined,
          () => addresses(a),
        ),
      _Destination(
        'Tài khoản',
        Icons.person_outline,
        () => account(a, widget.logout),
      ),
    ];
  }

  @override
  Widget build(BuildContext c) {
    final menu = destinations;
    return Scaffold(
      key: scaffoldKey,
      appBar: AppBar(
        title: const Text('NHAI’s Green'),
        actions: [
          IconButton(
            tooltip: 'Thông báo',
            icon: const Icon(Icons.notifications_outlined),
            onPressed: () => open(c, notifications()),
          ),
          PopupMenuButton<String>(
            onSelected: (_) => execute(c, widget.logout),
            itemBuilder: (_) => [
              const PopupMenuItem(value: 'logout', child: Text('Đăng xuất')),
            ],
          ),
        ],
      ),
      drawer: Drawer(
        child: SafeArea(
          child: ListView(
            children: [
              Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      widget.api.session.name,
                      style: Theme.of(c).textTheme.titleLarge,
                    ),
                    Text(widget.api.role, style: const TextStyle(color: muted)),
                  ],
                ),
              ),
              for (var i = 0; i < menu.length; i++)
                ListTile(
                  selected: selected == i,
                  leading: Icon(menu[i].icon),
                  title: Text(menu[i].name),
                  onTap: () {
                    Navigator.pop(c);
                    setState(() => selected = i);
                  },
                ),
            ],
          ),
        ),
      ),
      body: KeyedSubtree(key: ValueKey(selected), child: menu[selected].page()),
      bottomNavigationBar: NavigationBar(
        selectedIndex: selected == 0 ? 0 : 1,
        onDestinationSelected: (i) {
          if (i == 0) {
            setState(() => selected = 0);
          } else {
            scaffoldKey.currentState?.openDrawer();
          }
        },
        destinations: [
          const NavigationDestination(
            icon: Icon(Icons.home_outlined),
            label: 'Trang chủ',
          ),
          NavigationDestination(
            icon: const Icon(Icons.grid_view),
            label: 'Danh mục',
          ),
        ],
      ),
    );
  }
}
