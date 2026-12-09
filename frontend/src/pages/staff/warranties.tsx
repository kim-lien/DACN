import ManagementLayout from '../../components/layout/ManagementLayout';
import SupportWorkspace from '../../components/SupportWorkspace';

export default function ServiceListPage() {
  return <ManagementLayout role="staff" title="Bảo hành"><SupportWorkspace role="staff" group="Bảo hành" /></ManagementLayout>;
}
