import { AdminPage } from '../../../components/admin/AdminPage';
import { ProtectedPage } from '../../../components/common/ProtectedPage';

export default function AdminRoute() {
  return (
    <ProtectedPage>
      <AdminPage />
    </ProtectedPage>
  );
}
