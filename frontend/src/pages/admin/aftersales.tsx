import ManagementLayout from '../../components/layout/ManagementLayout';
import SupportWorkspace from '../../components/SupportWorkspace';

export default function ServiceListPage() {
  return <ManagementLayout role="admin" title="Hậu mãi"><SupportWorkspace role="admin" group="Hậu mãi" /></ManagementLayout>;
}
