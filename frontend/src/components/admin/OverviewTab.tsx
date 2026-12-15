'use client';

import { Alert, Avatar, Box, Card, Chip, Skeleton, Typography } from '@mui/material';
import {
  GroupsRounded,
  EventRounded,
  UpcomingRounded,
  HowToRegRounded,
  EmojiEventsRounded,
} from '@mui/icons-material';
import { format } from 'date-fns';
import { useAdminStats } from '../../hooks/api/useAdmin';
import { StatCard } from './StatCard';
import { BarChart, Donut, Sparkline } from './charts';

function Panel({ title, subtitle, children, sx }: { title: string; subtitle?: string; children: React.ReactNode; sx?: object }) {
  return (
    <Card sx={{ p: 3, ...sx }}>
      <Typography variant="h5">{title}</Typography>
      {subtitle && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
          {subtitle}
        </Typography>
      )}
      {!subtitle && <Box sx={{ mb: 2.5 }} />}
      {children}
    </Card>
  );
}

export function OverviewTab() {
  const { data, isLoading, error } = useAdminStats();

  if (error) return <Alert severity="error">Failed to load statistics.</Alert>;
  if (isLoading || !data) {
    return (
      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: 'repeat(4, 1fr)' } }}>
        {[...Array(4)].map((_, i) => <Skeleton key={i} variant="rounded" height={120} sx={{ borderRadius: '20px' }} />)}
        <Skeleton variant="rounded" height={320} sx={{ borderRadius: '20px', gridColumn: { md: 'span 4' } }} />
      </Box>
    );
  }

  const t = data.totals;
  const nowKey = format(new Date(), 'yyyy-MM');
  const months = data.eventsByMonth.map((m) => ({
    key: m.month,
    value: m.count,
    label: format(new Date(`${m.month}-01T00:00:00`), 'MMM'),
  }));
  const signups = data.signupsByDay.map((d) => d.count);
  const signupTotal = signups.reduce((a, b) => a + b, 0);

  return (
    <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'repeat(12, minmax(0,1fr))' } }}>
      <Box sx={{ gridColumn: { md: 'span 3' } }}>
        <StatCard label="Users" value={t.users} icon={GroupsRounded} gradient="linear-gradient(135deg,#6366f1,#8b5cf6)" hint={`+${t.newUsersWeek} this week`} />
      </Box>
      <Box sx={{ gridColumn: { md: 'span 3' } }}>
        <StatCard label="Events" value={t.events} icon={EventRounded} gradient="linear-gradient(135deg,#ec4899,#f97316)" hint={`+${t.newEventsWeek} this week`} />
      </Box>
      <Box sx={{ gridColumn: { md: 'span 3' } }}>
        <StatCard label="Upcoming" value={t.upcomingEvents} icon={UpcomingRounded} gradient="linear-gradient(135deg,#0ea5e9,#6366f1)" />
      </Box>
      <Box sx={{ gridColumn: { md: 'span 3' } }}>
        <StatCard label="Registrations" value={t.attendances} icon={HowToRegRounded} gradient="linear-gradient(135deg,#10b981,#0ea5e9)" />
      </Box>

      <Panel title="Events by month" subtitle="Based on start date · current month highlighted" sx={{ gridColumn: { md: 'span 8' } }}>
        <BarChart data={months} highlight={nowKey} />
      </Panel>

      <Panel title="By category" subtitle={`${t.categories} categories`} sx={{ gridColumn: { md: 'span 4' } }}>
        <Donut data={data.eventsByCategory} />
      </Panel>

      <Panel title="New users" subtitle={`${signupTotal} sign-ups in the last 14 days`} sx={{ gridColumn: { md: 'span 5' } }}>
        <Sparkline values={signups} />
      </Panel>

      <Panel title="Top events" subtitle="Most registrations" sx={{ gridColumn: { md: 'span 7' } }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {data.topEvents.map((e, i) => (
            <Box key={e.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Box
                sx={{
                  width: 28,
                  height: 28,
                  borderRadius: '9px',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: 13,
                  fontWeight: 800,
                  flexShrink: 0,
                  color: i === 0 ? '#fff' : 'text.secondary',
                  backgroundColor: i === 0 ? undefined : 'action.hover',
                  backgroundImage: i === 0 ? 'linear-gradient(135deg,#f59e0b,#ef4444)' : undefined,
                }}
              >
                {i === 0 ? <EmojiEventsRounded sx={{ fontSize: 17 }} /> : i + 1}
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ fontWeight: 600 }} noWrap>{e.title}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {format(new Date(e.startDate), 'MMM d, yyyy')}
                  {e.category ? ` · ${e.category}` : ''}
                </Typography>
              </Box>
              <Chip size="small" color="primary" label={`${e.attendees} going`} />
            </Box>
          ))}
          {!data.topEvents.length && <Typography color="text.secondary">No events yet.</Typography>}
        </Box>
      </Panel>

      <Panel title="Newest members" sx={{ gridColumn: { md: 'span 12' } }}>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' } }}>
          {data.recentUsers.map((u) => (
            <Box key={u.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5, borderRadius: '16px', backgroundColor: 'action.hover', minWidth: 0 }}>
              <Avatar sx={{ width: 38, height: 38, fontSize: 14, fontWeight: 700, backgroundImage: 'linear-gradient(135deg,#6366f1,#d946ef)' }}>
                {`${u.firstName[0] ?? ''}${u.lastName[0] ?? ''}`.toUpperCase()}
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>{u.firstName} {u.lastName}</Typography>
                <Typography variant="caption" color="text.secondary" noWrap display="block">{u.email}</Typography>
              </Box>
            </Box>
          ))}
        </Box>
      </Panel>
    </Box>
  );
}
