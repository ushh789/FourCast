import { CalendarPage } from '../../../components/calendar/CalendarPage';
import { ProtectedPage } from '../../../components/common/ProtectedPage';

export default function CalendarRoute() {
  return (
    <ProtectedPage>
      <CalendarPage />
    </ProtectedPage>
  );
}
