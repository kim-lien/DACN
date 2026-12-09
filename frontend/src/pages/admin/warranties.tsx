import ManagementLayout from '../../components/layout/ManagementLayout';
import SupportWorkspace from '../../components/SupportWorkspace';

export default function ServiceListPage() {
  return <ManagementLayout role="admin" title="Bảo hành"><SupportWorkspace role="admin" group="Bảo hành" /></ManagementLayout>;
}
