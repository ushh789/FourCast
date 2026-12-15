'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Box, Button, Card, IconButton, Skeleton, Tooltip, Typography } from '@mui/material';
import {
  ChevronLeftRounded,
  ChevronRightRounded,
  PlaceRounded,
  EventBusyRounded,
  AddRounded,
} from '@mui/icons-material';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { useEvents } from '../../hooks/api/useEvents';
import { ROUTES } from '../../lib/constants/routes';
import { getCategoryColor } from '../../lib/utils/categoryColor';
import { getEventGradient } from '../../lib/utils/gradients';
import type { Event } from '../../types';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MAX_PILLS = 3;

export function CalendarPage() {
  const router = useRouter();
  const today = useMemo(() => new Date(), []);
  const [cursor, setCursor] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState<Date>(today);

  const gridStart = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 });
  const days = useMemo(() => {
    const list: Date[] = [];
    for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) list.push(d);
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridStart.getTime(), gridEnd.getTime()]);

  const { data, isLoading, error } = useEvents({
    startDate: gridStart.toISOString(),
    endDate: gridEnd.toISOString(),
    pageSize: 500,
    sortBy: 'date',
    sortOrder: 'asc',
  });

  const byDay = useMemo(() => {
    const map = new Map<string, Event[]>();
    for (const e of data?.content ?? []) {
      const key = format(new Date(e.startDate), 'yyyy-MM-dd');
      map.set(key, [...(map.get(key) ?? []), e]);
    }
    return map;
  }, [data]);

  const eventsOn = (d: Date) => byDay.get(format(d, 'yyyy-MM-dd')) ?? [];
  const selectedEvents = eventsOn(selected);
  const monthCount = (data?.content ?? []).filter((e) => isSameMonth(new Date(e.startDate), cursor)).length;

  const goMonth = (delta: number) => {
    const next = addMonths(cursor, delta);
    setCursor(next);
    setSelected(isSameMonth(next, today) ? today : next);
  };

  return (
    <Box className="fade-up">
      {/* Header */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h2" component="h1" sx={{ fontSize: '2rem' }}>
            {format(cursor, 'MMMM')}{' '}
            <Box component="span" sx={{ color: 'text.secondary', fontWeight: 600 }}>{format(cursor, 'yyyy')}</Box>
          </Typography>
          <Typography color="text.secondary">
            {isLoading ? 'Loading…' : `${monthCount} ${monthCount === 1 ? 'event' : 'events'} this month`}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Button
            variant="outlined"
            onClick={() => { setCursor(startOfMonth(today)); setSelected(today); }}
            disabled={isSameMonth(cursor, today) && isSameDay(selected, today)}
          >
            Today
          </Button>
          <IconButton aria-label="Previous month" onClick={() => goMonth(-1)} sx={{ border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper' }}>
            <ChevronLeftRounded />
          </IconButton>
          <IconButton aria-label="Next month" onClick={() => goMonth(1)} sx={{ border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper' }}>
            <ChevronRightRounded />
          </IconButton>
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>Failed to load events.</Alert>}

      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', lg: 'minmax(0,1fr) 340px' }, alignItems: 'start' }}>
        {/* Month grid */}
        <Card sx={{ overflow: 'hidden' }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))', borderBottom: '1px solid', borderColor: 'divider' }}>
            {WEEKDAYS.map((d) => (
              <Typography key={d} variant="caption" sx={{ py: 1.25, textAlign: 'center', fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'text.secondary' }}>
                {d}
              </Typography>
            ))}
          </Box>

          {isLoading ? (
            <Skeleton variant="rectangular" height={560} />
          ) : (
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))' }}>
              {days.map((day, i) => {
                const evs = eventsOn(day);
                const inMonth = isSameMonth(day, cursor);
                const isToday = isSameDay(day, today);
                const isSel = isSameDay(day, selected);
                return (
                  <Box
                    key={day.toISOString()}
                    onClick={() => setSelected(day)}
                    sx={{
                      minHeight: { xs: 64, md: 112 },
                      p: { xs: 0.5, md: 1 },
                      cursor: 'pointer',
                      borderRight: (i + 1) % 7 === 0 ? 0 : '1px solid',
                      borderBottom: i >= days.length - 7 ? 0 : '1px solid',
                      borderColor: 'divider',
                      backgroundColor: isSel ? 'rgba(91,91,240,.08)' : 'transparent',
                      opacity: inMonth ? 1 : 0.4,
                      transition: 'background-color .15s ease',
                      '&:hover': { backgroundColor: isSel ? 'rgba(91,91,240,.12)' : 'action.hover' },
                    }}
                  >
                    <Box
                      sx={{
                        width: 28,
                        height: 28,
                        mb: 0.5,
                        display: 'grid',
                        placeItems: 'center',
                        borderRadius: '50%',
                        fontSize: 13,
                        fontWeight: isToday || isSel ? 800 : 600,
                        color: isToday ? '#fff' : isSel ? 'primary.main' : 'text.primary',
                        backgroundImage: isToday ? 'linear-gradient(135deg,#5b5bf0,#d946ef)' : undefined,
                        boxShadow: isToday ? '0 6px 14px -6px rgba(91,91,240,.9)' : undefined,
                      }}
                    >
                      {format(day, 'd')}
                    </Box>

                    {/* Desktop: pills */}
                    <Box sx={{ display: { xs: 'none', md: 'flex' }, flexDirection: 'column', gap: 0.5 }}>
                      {evs.slice(0, MAX_PILLS).map((e) => {
                        const color = getCategoryColor(e.category?.name);
                        return (
                          <Tooltip key={e.id} title={`${format(new Date(e.startDate), 'HH:mm')} · ${e.title}`} enterDelay={400}>
                            <Box
                              onClick={(ev) => { ev.stopPropagation(); router.push(ROUTES.DASHBOARD.EVENTS.DETAIL(e.id)); }}
                              sx={{
                                px: 0.75,
                                py: 0.25,
                                borderRadius: '7px',
                                fontSize: 11.5,
                                fontWeight: 600,
                                lineHeight: 1.4,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                color: 'text.primary',
                                borderLeft: `3px solid ${color}`,
                                backgroundColor: `${color}22`,
                                transition: 'transform .15s ease, background-color .15s ease',
                                '&:hover': { backgroundColor: `${color}44`, transform: 'translateX(2px)' },
                              }}
                            >
                              <Box component="span" sx={{ opacity: 0.65, mr: 0.5 }}>{format(new Date(e.startDate), 'HH:mm')}</Box>
                              {e.title}
                            </Box>
                          </Tooltip>
                        );
                      })}
                      {evs.length > MAX_PILLS && (
                        <Typography variant="caption" sx={{ pl: 0.5, fontWeight: 700, color: 'primary.main' }}>
                          +{evs.length - MAX_PILLS} more
                        </Typography>
                      )}
                    </Box>

                    {/* Mobile: dots */}
                    <Box sx={{ display: { xs: 'flex', md: 'none' }, flexWrap: 'wrap', gap: '3px', justifyContent: 'center' }}>
                      {evs.slice(0, 4).map((e) => (
                        <Box key={e.id} sx={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: getCategoryColor(e.category?.name) }} />
                      ))}
                    </Box>
                  </Box>
                );
              })}
            </Box>
          )}
        </Card>

        {/* Day panel */}
        <Card sx={{ p: 2.5, position: { lg: 'sticky' }, top: { lg: 92 } }}>
          <Typography variant="caption" sx={{ fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'primary.main' }}>
            {isSameDay(selected, today) ? 'Today' : format(selected, 'EEEE')}
          </Typography>
          <Typography variant="h4" sx={{ mb: 2 }}>{format(selected, 'MMMM d, yyyy')}</Typography>

          {selectedEvents.length === 0 ? (
            <Box sx={{ textAlign: 'center', py: 4, color: 'text.secondary' }}>
              <EventBusyRounded sx={{ fontSize: 44, mb: 1, opacity: 0.5 }} />
              <Typography sx={{ mb: 2 }}>No events on this day</Typography>
              <Button size="small" variant="outlined" startIcon={<AddRounded />} onClick={() => router.push(ROUTES.DASHBOARD.EVENTS.CREATE)}>
                Create one
              </Button>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              {selectedEvents.map((e) => (
                <Box
                  key={e.id}
                  onClick={() => router.push(ROUTES.DASHBOARD.EVENTS.DETAIL(e.id))}
                  sx={{
                    display: 'flex',
                    gap: 1.5,
                    p: 1.25,
                    borderRadius: '16px',
                    cursor: 'pointer',
                    border: '1px solid',
                    borderColor: 'divider',
                    transition: 'transform .2s ease, border-color .2s ease, box-shadow .2s ease',
                    '&:hover': { transform: 'translateY(-2px)', borderColor: 'primary.light', boxShadow: '0 14px 26px -16px rgba(67,56,202,.5)' },
                  }}
                >
                  <Box
                    sx={{
                      width: 64,
                      height: 64,
                      borderRadius: '12px',
                      flexShrink: 0,
                      backgroundImage: e.bannerUrl ? `url("${e.bannerUrl}"), ${getEventGradient(e.id)}` : getEventGradient(e.id),
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }}
                  />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="caption" sx={{ fontWeight: 800, color: getCategoryColor(e.category?.name) }}>
                      {format(new Date(e.startDate), 'HH:mm')} – {format(new Date(e.endDate), 'HH:mm')}
                    </Typography>
                    <Typography sx={{ fontWeight: 700, lineHeight: 1.3 }} noWrap>{e.title}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }} noWrap>
                      <PlaceRounded sx={{ fontSize: 14 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.location}</span>
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Box>
          )}
        </Card>
      </Box>
    </Box>
  );
}
