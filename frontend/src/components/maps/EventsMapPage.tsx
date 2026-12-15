'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Box, Button, Chip, Skeleton, Typography, useTheme } from '@mui/material';
import { PlaceRounded, AccessTimeRounded, ArrowOutwardRounded } from '@mui/icons-material';
import { GoogleMap, InfoWindowF, MarkerClustererF, MarkerF } from '@react-google-maps/api';
import { format } from 'date-fns';
import { MapWrapper } from './MapWrapper';
import { useGoogleMaps } from '../../context/GoogleMapsContex';
import { useEvents } from '../../hooks/api/useEvents';
import { useCategories } from '../../hooks/api';
import { ROUTES } from '../../lib/constants/routes';
import { getCategoryColor } from '../../lib/utils/categoryColor';
import { getEventGradient } from '../../lib/utils/gradients';
import type { Event } from '../../types';

const DARK_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry', stylers: [{ color: '#161a2e' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9aa3c0' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#161a2e' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#262b45' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#8088aa' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0b0d17' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#2e3556' }] },
];

// Gradient bubbles instead of the default blue/yellow clusters (1–9, 10–99, 100+ events).
const clusterStyles = [46, 54, 62].map((size) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b5bf0"/><stop offset="1" stop-color="#d946ef"/></linearGradient></defs><circle cx="50" cy="50" r="48" fill="#8b5cf6" opacity=".28"/><circle cx="50" cy="50" r="36" fill="url(#g)" stroke="#fff" stroke-width="4"/></svg>`;
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    width: size,
    height: size,
    textColor: '#ffffff',
    textSize: 14,
    fontWeight: '800',
  };
});

const pinIcon = (color: string, active: boolean) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="50" viewBox="0 0 40 50"><defs><filter id="s" x="-30%" y="-20%" width="160%" height="150%"><feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-opacity=".35"/></filter></defs><path filter="url(#s)" d="M20 2C10.6 2 3 9.5 3 18.8 3 31 20 47 20 47s17-16 17-28.2C37 9.5 29.4 2 20 2z" fill="${color}" stroke="#fff" stroke-width="${active ? 3.5 : 2.5}"/><circle cx="20" cy="19" r="${active ? 7.5 : 6}" fill="#fff"/></svg>`;
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new google.maps.Size(active ? 46 : 38, active ? 57 : 47),
    anchor: new google.maps.Point(active ? 23 : 19, active ? 57 : 47),
  };
};

function EventsMap() {
  const router = useRouter();
  const theme = useTheme();
  const { isLoaded } = useGoogleMaps();
  const mapRef = useRef<google.maps.Map | null>(null);
  const [categoryId, setCategoryId] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data: categories } = useCategories();
  const { data, isLoading, error } = useEvents({
    pageSize: 500,
    sortBy: 'date',
    sortOrder: 'asc',
    categoryId: categoryId || undefined,
  });

  const events = useMemo(
    () => (data?.content ?? []).filter((e) => e.latitude != null && e.longitude != null),
    [data],
  );
  const selected = events.find((e) => e.id === selectedId) ?? null;

  const fit = useCallback(() => {
    const map = mapRef.current;
    if (!map || !events.length) return;
    const bounds = new google.maps.LatLngBounds();
    events.forEach((e) => bounds.extend({ lat: e.latitude!, lng: e.longitude! }));
    map.fitBounds(bounds, 60);
  }, [events]);

  useEffect(() => {
    if (isLoaded) fit();
  }, [fit, isLoaded]);

  const focusEvent = (e: Event) => {
    setSelectedId(e.id);
    mapRef.current?.panTo({ lat: e.latitude!, lng: e.longitude! });
    if ((mapRef.current?.getZoom() ?? 0) < 9) mapRef.current?.setZoom(11);
  };

  const options = useMemo<google.maps.MapOptions>(
    () => ({
      disableDefaultUI: true,
      zoomControl: true,
      fullscreenControl: true,
      clickableIcons: false,
      styles: theme.palette.mode === 'dark' ? DARK_STYLE : undefined,
    }),
    [theme.palette.mode],
  );

  return (
    <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', md: '360px minmax(0,1fr)' }, height: { md: 'calc(100vh - 230px)' }, minHeight: { md: 520 } }}>
      {/* List */}
      <Box sx={{ order: { xs: 2, md: 1 }, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 1.5, '&::-webkit-scrollbar': { display: 'none' } }}>
          <Chip label="All" clickable onClick={() => setCategoryId('')} color={categoryId ? 'default' : 'primary'} variant={categoryId ? 'outlined' : 'filled'} />
          {categories?.content.map((c) => (
            <Chip
              key={c.id}
              label={c.name}
              clickable
              onClick={() => setCategoryId(categoryId === c.id ? '' : c.id)}
              variant={categoryId === c.id ? 'filled' : 'outlined'}
              sx={{
                flexShrink: 0,
                borderColor: getCategoryColor(c.name),
                ...(categoryId === c.id && { backgroundColor: getCategoryColor(c.name), color: '#fff' }),
              }}
            />
          ))}
        </Box>

        <Box sx={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1.25, pr: { md: 0.5 }, maxHeight: { xs: 420, md: 'none' } }}>
          {isLoading && [...Array(5)].map((_, i) => <Skeleton key={i} variant="rounded" height={84} sx={{ borderRadius: '16px', flexShrink: 0 }} />)}
          {error && <Alert severity="error">Failed to load events.</Alert>}
          {!isLoading && !events.length && <Typography color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>No events with a location.</Typography>}

          {events.map((e) => {
            const active = e.id === selectedId;
            return (
              <Box
                key={e.id}
                onClick={() => focusEvent(e)}
                sx={{
                  display: 'flex',
                  gap: 1.5,
                  p: 1.25,
                  flexShrink: 0,
                  borderRadius: '18px',
                  cursor: 'pointer',
                  border: '1.5px solid',
                  borderColor: active ? 'primary.main' : 'divider',
                  backgroundColor: 'background.paper',
                  boxShadow: active ? '0 14px 28px -16px rgba(91,91,240,.6)' : 'none',
                  transition: 'all .2s ease',
                  '&:hover': { borderColor: 'primary.light', transform: 'translateX(3px)' },
                }}
              >
                <Box
                  sx={{
                    width: 72,
                    height: 72,
                    borderRadius: '13px',
                    flexShrink: 0,
                    backgroundImage: e.bannerUrl ? `url("${e.bannerUrl}"), ${getEventGradient(e.id)}` : getEventGradient(e.id),
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                />
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography variant="caption" sx={{ fontWeight: 800, color: getCategoryColor(e.category?.name) }}>
                    {e.category?.name ?? 'Event'}
                  </Typography>
                  <Typography sx={{ fontWeight: 700, lineHeight: 1.3 }} noWrap>{e.title}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }} noWrap>
                    <AccessTimeRounded sx={{ fontSize: 14 }} /> {format(new Date(e.startDate), 'MMM d, HH:mm')}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }} noWrap>
                    <PlaceRounded sx={{ fontSize: 14 }} /> {e.location.split(',').slice(-2).join(',').trim()}
                  </Typography>
                </Box>
              </Box>
            );
          })}
        </Box>
      </Box>

      {/* Map */}
      <Box
        sx={{
          order: { xs: 1, md: 2 },
          position: 'relative',
          overflow: 'hidden',
          height: { xs: 380, md: 'auto' },
          borderRadius: '24px',
          border: '1px solid',
          borderColor: 'divider',
          boxShadow: '0 20px 44px -26px rgba(15,23,42,.45)',
        }}
      >
        <GoogleMap
          mapContainerStyle={{ width: '100%', height: '100%' }}
          center={{ lat: 49.0, lng: 31.0 }}
          zoom={5}
          options={options}
          onLoad={(map) => { mapRef.current = map; fit(); }}
          onClick={() => setSelectedId(null)}
        >
          <MarkerClustererF options={{ styles: clusterStyles, maxZoom: 13 }}>
            {(clusterer) => (
              <>
                {events.map((e) => (
                  <MarkerF
                    key={e.id}
                    clusterer={clusterer}
                    position={{ lat: e.latitude!, lng: e.longitude! }}
                    icon={pinIcon(getCategoryColor(e.category?.name), e.id === selectedId)}
                    zIndex={e.id === selectedId ? 10 : 1}
                    onClick={() => focusEvent(e)}
                  />
                ))}
              </>
            )}
          </MarkerClustererF>

          {selected && (
            <InfoWindowF
              position={{ lat: selected.latitude!, lng: selected.longitude! }}
              options={{ pixelOffset: new google.maps.Size(0, -52), maxWidth: 280 }}
              onCloseClick={() => setSelectedId(null)}
            >
              <Box sx={{ width: 250, color: '#0f172a' }}>
                <Box
                  sx={{
                    height: 96,
                    mb: 1,
                    borderRadius: '12px',
                    backgroundImage: selected.bannerUrl ? `url("${selected.bannerUrl}"), ${getEventGradient(selected.id)}` : getEventGradient(selected.id),
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                />
                <Typography sx={{ fontWeight: 800, lineHeight: 1.25, mb: 0.5, color: '#0f172a' }}>{selected.title}</Typography>
                <Typography variant="caption" sx={{ display: 'block', color: '#64748b' }}>
                  {format(new Date(selected.startDate), 'EEE, MMM d · HH:mm')}
                </Typography>
                <Typography variant="caption" sx={{ display: 'block', mb: 1.25, color: '#64748b' }}>{selected.location}</Typography>
                <Button
                  fullWidth
                  size="small"
                  variant="contained"
                  endIcon={<ArrowOutwardRounded />}
                  onClick={() => router.push(ROUTES.DASHBOARD.EVENTS.DETAIL(selected.id))}
                >
                  Open event
                </Button>
              </Box>
            </InfoWindowF>
          )}
        </GoogleMap>

        <Chip
          label={`${events.length} on the map`}
          size="small"
          sx={{ position: 'absolute', top: 14, left: 14, fontWeight: 700, backgroundColor: 'background.paper', border: '1px solid', borderColor: 'divider', boxShadow: '0 6px 16px -8px rgba(0,0,0,.4)' }}
        />
      </Box>
    </Box>
  );
}

export function EventsMapPage() {
  return (
    <Box className="fade-up">
      <Typography variant="h2" component="h1" sx={{ fontSize: '2rem', mb: 0.5 }}>Events map</Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>Explore what is happening around you. Click a pin or a card to preview.</Typography>
      <MapWrapper>
        <EventsMap />
      </MapWrapper>
    </Box>
  );
}
