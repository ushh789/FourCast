import { EventsMapPage } from '../../../components/maps/EventsMapPage';
import { ProtectedPage } from '../../../components/common/ProtectedPage';

export default function MapRoute() {
  return (
    <ProtectedPage>
      <EventsMapPage />
    </ProtectedPage>
  );
}
