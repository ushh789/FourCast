'use client';

import { useEffect, useState } from 'react';
import {
  Alert,
  Avatar,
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
import {
  SearchRounded,
  DeleteOutlineRounded,
  AdminPanelSettingsRounded,
  PersonRemoveAlt1Rounded,
  LockRounded,
} from '@mui/icons-material';
import { format } from 'date-fns';
import { useAdminUsers, useDeleteUser, useSetUserRole } from '../../hooks/api/useAdmin';
import { useAuth } from '../../hooks/useAuth';
import { ConfirmationDialog } from '../common/ConfirmationDialog';
import { getErrorMessage } from '../../lib/utils/errorHandler';
import type { AdminUser } from '../../types';

const COLS = { xs: '1fr', md: 'minmax(0,2.4fr) 110px 90px 90px 120px 96px' };

export function UsersTab() {
  const { user: me } = useAuth();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [toDelete, setToDelete] = useState<AdminUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading } = useAdminUsers({ search: debounced || undefined, pageNumber: page, pageSize: 8 });
  const setRole = useSetUserRole();
  const deleteUser = useDeleteUser();

  const toggleRole = async (u: AdminUser) => {
    try {
      setError(null);
      await setRole.mutateAsync({ id: u.id, role: u.role === 'ADMIN' ? 'USER' : 'ADMIN' });
    } catch (e) {
      setError(getErrorMessage(e));
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      setError(null);
      await deleteUser.mutateAsync(toDelete.id);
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
        placeholder="Search by name or email..."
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
          <span>User</span><span>Role</span><span>Events</span><span>Going</span><span>Joined</span><span />
        </Box>

        {isLoading && [...Array(5)].map((_, i) => <Skeleton key={i} height={64} sx={{ mx: 3 }} />)}

        {data?.content.map((u) => {
          const self = u.id === me?.id;
          const locked = self || u.isOwner;
          return (
            <Box
              key={u.id}
              sx={{
                display: 'grid',
                gridTemplateColumns: COLS,
                alignItems: 'center',
                gap: 2,
                px: 3,
                py: 1.75,
                borderBottom: '1px solid',
                borderColor: 'divider',
                transition: 'background-color .15s ease',
                '&:last-of-type': { borderBottom: 0 },
                '&:hover': { backgroundColor: 'action.hover' },
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                <Avatar sx={{ width: 40, height: 40, fontSize: 14, fontWeight: 700, backgroundImage: 'linear-gradient(135deg,#6366f1,#d946ef)' }}>
                  {`${u.firstName[0] ?? ''}${u.lastName[0] ?? ''}`.toUpperCase()}
                </Avatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 700 }} noWrap>
                    {u.firstName} {u.lastName}
                    {self && <Typography component="span" variant="caption" color="primary" sx={{ ml: 1, fontWeight: 700 }}>You</Typography>}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" noWrap>{u.email}</Typography>
                </Box>
              </Box>

              <Box>
                {u.role === 'ADMIN' ? (
                  <Chip size="small" icon={u.isOwner ? <LockRounded /> : <AdminPanelSettingsRounded />} label={u.isOwner ? 'Owner' : 'Admin'} color="primary" />
                ) : (
                  <Chip size="small" variant="outlined" label="User" />
                )}
              </Box>
              <Typography sx={{ fontWeight: 600 }}>{u.eventsCount}</Typography>
              <Typography sx={{ fontWeight: 600 }}>{u.attendancesCount}</Typography>
              <Typography variant="body2" color="text.secondary">{format(new Date(u.createdAt), 'MMM d, yyyy')}</Typography>

              <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }}>
                <Tooltip title={locked ? 'Protected account' : u.role === 'ADMIN' ? 'Revoke admin' : 'Make admin'}>
                  <span>
                    <IconButton size="small" disabled={locked || setRole.isPending} onClick={() => toggleRole(u)}>
                      {u.role === 'ADMIN' ? <PersonRemoveAlt1Rounded fontSize="small" /> : <AdminPanelSettingsRounded fontSize="small" />}
                    </IconButton>
                  </span>
                </Tooltip>
                <Tooltip title={locked ? 'Protected account' : 'Delete user'}>
                  <span>
                    <IconButton size="small" color="error" disabled={locked} onClick={() => setToDelete(u)}>
                      <DeleteOutlineRounded fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </Box>
            </Box>
          );
        })}

        {data && !data.content.length && (
          <Typography color="text.secondary" sx={{ p: 4, textAlign: 'center' }}>No users found.</Typography>
        )}
      </Card>

      {data && data.pageCount > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
          <Pagination count={data.pageCount} page={page} onChange={(_, p) => setPage(p)} color="primary" />
        </Box>
      )}

      <ConfirmationDialog
        open={!!toDelete}
        title="Delete user"
        message={`Delete ${toDelete?.firstName ?? ''} ${toDelete?.lastName ?? ''} and all their events, categories and registrations? This cannot be undone.`}
        confirmText="Delete user"
        severity="error"
        isLoading={deleteUser.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </Box>
  );
}
