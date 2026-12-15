'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Button, Tab, Tabs, Typography } from '@mui/material';
import { ShieldRounded, SpaceDashboardRounded, GroupsRounded, EventRounded, LockPersonRounded } from '@mui/icons-material';
import { useIsAdmin } from '../../hooks/api/useAdmin';
import { Loading } from '../common/Loading';
import { OverviewTab } from './OverviewTab';
import { UsersTab } from './UsersTab';
import { EventsTab } from './EventsTab';
import { ROUTES } from '../../lib/constants/routes';

export function AdminPage() {
  const router = useRouter();
  const { data: isAdmin, isLoading } = useIsAdmin();
  const [tab, setTab] = useState(0);

  if (isLoading) return <Loading message="Checking access..." />;

  if (!isAdmin) {
    return (
      <Box sx={{ textAlign: 'center', py: 10 }}>
        <Box
          sx={{
            width: 88,
            height: 88,
            mx: 'auto',
            mb: 3,
            borderRadius: '26px',
            display: 'grid',
            placeItems: 'center',
            color: '#fff',
            backgroundImage: 'linear-gradient(135deg,#ef4444,#f97316)',
            boxShadow: '0 20px 40px -18px rgba(239,68,68,.7)',
          }}
        >
          <LockPersonRounded sx={{ fontSize: 44 }} />
        </Box>
        <Typography variant="h3" gutterBottom>Admins only</Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          Your account does not have access to the admin panel.
        </Typography>
        <Button variant="contained" onClick={() => router.push(ROUTES.DASHBOARD.HOME)}>Back to events</Button>
      </Box>
    );
  }

  return (
    <Box className="fade-up">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
        <Box
          sx={{
            width: 52,
            height: 52,
            borderRadius: '16px',
            display: 'grid',
            placeItems: 'center',
            color: '#fff',
            backgroundImage: 'linear-gradient(135deg,#6366f1,#d946ef)',
            boxShadow: '0 12px 24px -12px rgba(99,102,241,.9)',
          }}
        >
          <ShieldRounded />
        </Box>
        <Box>
          <Typography variant="h2" component="h1" sx={{ fontSize: '2rem' }}>Admin panel</Typography>
          <Typography color="text.secondary">Monitor the platform and manage people and events.</Typography>
        </Box>
      </Box>

      <Tabs
        value={tab}
        onChange={(_, v: number) => setTab(v)}
        sx={{
          mb: 3,
          minHeight: 48,
          '& .MuiTabs-indicator': { height: 3, borderRadius: 3, backgroundImage: 'linear-gradient(90deg,#5b5bf0,#d946ef)' },
          '& .MuiTab-root': { textTransform: 'none', fontWeight: 700, minHeight: 48, gap: 1 },
        }}
      >
        <Tab icon={<SpaceDashboardRounded fontSize="small" />} iconPosition="start" label="Overview" />
        <Tab icon={<GroupsRounded fontSize="small" />} iconPosition="start" label="Users" />
        <Tab icon={<EventRounded fontSize="small" />} iconPosition="start" label="Events" />
      </Tabs>

      {tab === 0 && <OverviewTab />}
      {tab === 1 && <UsersTab />}
      {tab === 2 && <EventsTab />}
    </Box>
  );
}
