import { useRouter } from "next/router";
import ManagementLayout from "../layout/ManagementLayout";
import CustomerLayout from "../layout/CustomerLayout";
import { AssetsPanel } from "./AssetPanels";
import { CarePanel } from "./CarePanels";
import { TasksPanel } from "./DeliveryPanels";
import { CustomerRentalsPanel, ExtensionsPanel } from "./RentalPanels";
import {
  DashboardPanel,
  GisPanel,
  NotificationsPanel,
  ReportsPanel,
} from "./OverviewPanels";
const titles: Record<string, string> = {
  dashboard: "Tổng quan công việc",
  assets: "Mã cây và hiện trạng",
  health: "Kiểm tra và bảo dưỡng cây",
  care: "Lịch chăm sóc từng cây",
  delivery: "Điều phối giao nhận và thu hồi",
  tasks: "Công việc giao nhận",
  history: "Lịch sử giao nhận",
  gis: "Bản đồ GIS",
  locations: "Địa điểm sử dụng cây",
  notifications: "Thông báo",
  reports: "Thống kê và báo cáo",
  extensions: "Duyệt gia hạn thuê",
  rentals: "Cây thuê của tôi",
};
export default function OperationsWorkspace() {
  const router = useRouter(),
    parts = router.pathname.split("/"),
    role = parts[1] as "admin" | "staff" | "delivery" | "customer",
    section = parts[2] || "dashboard",
    title = titles[section] ?? "Công việc";
  const content =
    section === "dashboard" ? (
      <DashboardPanel role={role} />
    ) : section === "gis" || section === "locations" ? (
      <GisPanel role={role} />
    ) : section === "notifications" ? (
      <NotificationsPanel />
    ) : section === "reports" ? (
      <ReportsPanel />
    ) : section === "assets" || section === "health" ? (
      <AssetsPanel />
    ) : section === "care" ? (
      <CarePanel role={role} />
    ) : section === "extensions" ? (
      <ExtensionsPanel />
    ) : section === "rentals" ? (
      <CustomerRentalsPanel />
    ) : (
      <TasksPanel role={role} history={section === "history"} />
    );
  return role === "customer" ? (
    <CustomerLayout title={title}>{content}</CustomerLayout>
  ) : (
    <ManagementLayout role={role} title={title}>
      <main className="ops-workspace">
        <div className="ops-title">
          <p>
            Không gian làm việc /{" "}
            {role === "admin"
              ? "Quản trị"
              : role === "delivery"
                ? "Giao nhận"
                : "Nhân viên"}
          </p>
          <h1>{title}</h1>
        </div>
        {content}
      </main>
    </ManagementLayout>
  );
}
