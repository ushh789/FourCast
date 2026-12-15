'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert,
  Box,
  Card,
  Chip,
  IconButton,
  InputAdornment,
  Pagination,
  Skeleton,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { SearchRounded, DeleteOutlineRounded, OpenInNewRounded, EditRounded } from '@mui/icons-material';
import { format } from 'date-fns';
import { useDeleteEvent, useEvents } from '../../hooks/api/useEvents';
import { ConfirmationDialog } from '../common/ConfirmationDialog';
import { getEventGradient } from '../../lib/utils/gradients';
import { getErrorMessage } from '../../lib/utils/errorHandler';
import { ROUTES } from '../../lib/constants/routes';
import type { Event } from '../../types';

const COLS = { xs: '1fr', md: 'minmax(0,2.6fr) 130px minmax(0,1.3fr) 130px 120px' };

export function EventsTab() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [toDelete, setToDelete] = useState<Event | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading } = useEvents({
    search: debounced || undefined,
    pageNumber: page,
    pageSize: 8,
    sortBy: 'createdAt',
    sortOrder: 'desc',
  });
  const deleteEvent = useDeleteEvent();

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      setError(null);
      await deleteEvent.mutateAsync(toDelete.id);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setToDelete(null);
    }
  };

  return (
    <Box>
      <TextField
        fullWidth
        placeholder="Search events..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        sx={{ mb: 3 }}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded sx={{ color: 'text.secondary' }} /></InputAdornment> } }}
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

      <Card>
        <Box
          sx={{
            display: { xs: 'none', md: 'grid' },
            gridTemplateColumns: COLS,
            gap: 2,
            px: 3,
            py: 1.5,
            borderBottom: '1px solid',
            borderColor: 'divider',
            color: 'text.secondary',
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
          }}
        >
          <span>Event</span><span>Category</span><span>Organizer</span><span>Date</span><span />
        </Box>

        {isLoading && [...Array(5)].map((_, i) => <Skeleton key={i} height={72} sx={{ mx: 3 }} />)}

        {data?.content.map((e) => (
          <Box
            key={e.id}
            sx={{
              display: 'grid',
              gridTemplateColumns: COLS,
              alignItems: 'center',
              gap: 2,
              px: 3,
              py: 1.5,
              borderBottom: '1px solid',
              borderColor: 'divider',
              transition: 'background-color .15s ease',
              '&:last-of-type': { borderBottom: 0 },
              '&:hover': { backgroundColor: 'action.hover' },
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
              <Box
                sx={{
                  width: 64,
                  height: 44,
                  borderRadius: '12px',
                  flexShrink: 0,
                  backgroundImage: e.bannerUrl ? `url("${e.bannerUrl}"), ${getEventGradient(e.id)}` : getEventGradient(e.id),
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              />
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700 }} noWrap>{e.title}</Typography>
                <Typography variant="body2" color="text.secondary" noWrap>{e.location}</Typography>
              </Box>
            </Box>
            <Box>{e.category ? <Chip size="small" color="primary" label={e.category.name} /> : <Typography color="text.secondary">—</Typography>}</Box>
            <Typography variant="body2" noWrap>{e.createdBy ? `${e.createdBy.firstName} ${e.createdBy.lastName}` : '—'}</Typography>
            <Typography variant="body2" color="text.secondary">{format(new Date(e.startDate), 'MMM d, yyyy')}</Typography>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }}>
              <Tooltip title="Open"><IconButton size="small" onClick={() => router.push(ROUTES.DASHBOARD.EVENTS.DETAIL(e.id))}><OpenInNewRounded fontSize="small" /></IconButton></Tooltip>
              <Tooltip title="Edit"><IconButton size="small" onClick={() => router.push(ROUTES.DASHBOARD.EVENTS.EDIT(e.id))}><EditRounded fontSize="small" /></IconButton></Tooltip>
              <Tooltip title="Delete"><IconButton size="small" color="error" onClick={() => setToDelete(e)}><DeleteOutlineRounded fontSize="small" /></IconButton></Tooltip>
            </Box>
          </Box>
        ))}

        {data && !data.content.length && (
          <Typography color="text.secondary" sx={{ p: 4, textAlign: 'center' }}>No events found.</Typography>
        )}
      </Card>

      {data && data.pageCount > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
          <Pagination count={data.pageCount} page={page} onChange={(_, p) => setPage(p)} color="primary" />
        </Box>
      )}

      <ConfirmationDialog
        open={!!toDelete}
        title="Delete event"
        message={`Delete "${toDelete?.title ?? ''}"? All registrations will be removed. This cannot be undone.`}
        confirmText="Delete event"
        severity="error"
        isLoading={deleteEvent.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </Box>
  );
}
