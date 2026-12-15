'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Box, Dialog, InputBase, Typography } from '@mui/material';
import {
  SearchRounded,
  AddRounded,
  EventRounded,
  CalendarMonthRounded,
  MapRounded,
  ShieldRounded,
  DarkModeRounded,
  LightModeRounded,
  LogoutRounded,
  SubdirectoryArrowLeftRounded,
} from '@mui/icons-material';
import type { SvgIconComponent } from '@mui/icons-material';
import { format } from 'date-fns';
import { useEvents } from '../../hooks/api/useEvents';
import { ROUTES } from '../../lib/constants/routes';
import { getEventGradient } from '../../lib/utils/gradients';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  isAdmin: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
}

interface Item {
  id: string;
  group: 'Actions' | 'Events';
  label: string;
  hint?: string;
  icon?: SvgIconComponent;
  banner?: { id: string; url: string | null };
  keywords?: string;
  run: () => void;
}

const Kbd = ({ children }: { children: React.ReactNode }) => (
  <Box
    component="kbd"
    sx={{
      px: 0.75,
      py: 0.1,
      borderRadius: '6px',
      fontSize: 11,
      fontWeight: 700,
      fontFamily: 'inherit',
      color: 'text.secondary',
      border: '1px solid',
      borderColor: 'divider',
      backgroundColor: 'action.hover',
    }}
  >
    {children}
  </Box>
);

export function CommandPalette({ open, onClose, isAdmin, isDark, onToggleTheme, onLogout }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  // Frozen "now" per opening so the suggestions query key stays stable.
  const nowIso = useMemo(() => (open ? new Date().toISOString() : ''), [open]);
  const q = query.trim();
  const { data } = useEvents(
    q
      ? { search: q, pageSize: 6, sortBy: 'date', sortOrder: 'asc' }
      : { pageSize: 5, sortBy: 'date', sortOrder: 'asc', startDate: nowIso || undefined },
  );

  const go = (path: string) => {
    onClose();
    router.push(path);
  };

  const items = useMemo<Item[]>(() => {
    const actions: Item[] = [
      { id: 'create', group: 'Actions', label: 'Create event', hint: 'New', icon: AddRounded, keywords: 'new add', run: () => go(ROUTES.DASHBOARD.EVENTS.CREATE) },
      { id: 'events', group: 'Actions', label: 'All events', icon: EventRounded, keywords: 'list home dashboard', run: () => go(ROUTES.DASHBOARD.HOME) },
      { id: 'calendar', group: 'Actions', label: 'Open calendar', icon: CalendarMonthRounded, keywords: 'month schedule', run: () => go(ROUTES.DASHBOARD.CALENDAR) },
      { id: 'map', group: 'Actions', label: 'Open map', icon: MapRounded, keywords: 'places location', run: () => go(ROUTES.DASHBOARD.MAP) },
      ...(isAdmin
        ? [{ id: 'admin', group: 'Actions' as const, label: 'Admin panel', icon: ShieldRounded, keywords: 'stats users manage', run: () => go(ROUTES.DASHBOARD.ADMIN) }]
        : []),
      { id: 'theme', group: 'Actions', label: isDark ? 'Switch to light theme' : 'Switch to dark theme', icon: isDark ? LightModeRounded : DarkModeRounded, keywords: 'dark light mode appearance', run: () => { onClose(); onToggleTheme(); } },
      { id: 'logout', group: 'Actions', label: 'Log out', icon: LogoutRounded, keywords: 'sign out exit', run: () => { onClose(); onLogout(); } },
    ];
    const needle = q.toLowerCase();
    const filteredActions = needle
      ? actions.filter((a) => `${a.label} ${a.keywords ?? ''}`.toLowerCase().includes(needle))
      : actions;

    const events: Item[] = (data?.content ?? []).map((e) => ({
      id: `event-${e.id}`,
      group: 'Events',
      label: e.title,
      hint: `${format(new Date(e.startDate), 'MMM d')} · ${e.location.split(',')[0]}`,
      banner: { id: e.id, url: e.bannerUrl },
      run: () => go(ROUTES.DASHBOARD.EVENTS.DETAIL(e.id)),
    }));
    return [...events, ...filteredActions];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, data, isAdmin, isDark]);

  // Reset on open / query change.
  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQuery('');
      setActive(0);
    }
  }, [open]);
  useEffect(() => setActive(0), [q]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      items[active]?.run();
    }
  };

  let lastGroup = '';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      slotProps={{ backdrop: { sx: { backdropFilter: 'blur(6px)', backgroundColor: 'rgba(15,23,42,.45)' } } }}
      sx={{ '& .MuiDialog-container': { alignItems: 'flex-start' } }}
      PaperProps={{ sx: { mt: '12vh', overflow: 'hidden', borderRadius: '22px' } }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2.5, py: 1.75, borderBottom: '1px solid', borderColor: 'divider' }}>
        <SearchRounded sx={{ color: 'text.secondary' }} />
        <InputBase
          autoFocus
          fullWidth
          placeholder="Search events or jump to…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          sx={{ fontSize: '1.05rem', fontWeight: 500 }}
          inputProps={{ 'aria-label': 'Command palette search' }}
        />
        <Kbd>Esc</Kbd>
      </Box>

      <Box ref={listRef} sx={{ maxHeight: 380, overflowY: 'auto', p: 1 }}>
        {items.length === 0 && (
          <Typography color="text.secondary" sx={{ p: 4, textAlign: 'center' }}>
            Nothing found for “{q}”
          </Typography>
        )}
        {items.map((item, index) => {
          const header = item.group !== lastGroup ? item.group : null;
          lastGroup = item.group;
          const Icon = item.icon;
          const selected = index === active;
          return (
            <Box key={item.id}>
              {header && (
                <Typography
                  variant="caption"
                  sx={{ display: 'block', px: 1.5, pt: 1.25, pb: 0.5, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'text.secondary' }}
                >
                  {header === 'Events' ? (q ? 'Events' : 'Upcoming events') : header}
                </Typography>
              )}
              <Box
                data-index={index}
                onMouseMove={() => setActive(index)}
                onClick={item.run}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.5,
                  px: 1.5,
                  py: 1,
                  borderRadius: '14px',
                  cursor: 'pointer',
                  backgroundColor: selected ? 'rgba(91,91,240,.12)' : 'transparent',
                  transition: 'background-color .1s ease',
                }}
              >
                {item.banner ? (
                  <Box
                    sx={{
                      width: 42,
                      height: 30,
                      borderRadius: '9px',
                      flexShrink: 0,
                      backgroundImage: item.banner.url
                        ? `url("${item.banner.url}"), ${getEventGradient(item.banner.id)}`
                        : getEventGradient(item.banner.id),
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }}
                  />
                ) : (
                  Icon && (
                    <Box
                      sx={{
                        width: 32,
                        height: 32,
                        borderRadius: '10px',
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                        color: selected ? '#fff' : 'text.secondary',
                        backgroundColor: selected ? undefined : 'action.hover',
                        backgroundImage: selected ? 'linear-gradient(135deg,#5b5bf0,#8b5cf6)' : undefined,
                      }}
                    >
                      <Icon sx={{ fontSize: 18 }} />
                    </Box>
                  )
                )}
                <Typography sx={{ flex: 1, fontWeight: 600 }} noWrap>
                  {item.label}
                </Typography>
                {item.hint && (
                  <Typography variant="caption" color="text.secondary" noWrap sx={{ maxWidth: 190 }}>
                    {item.hint}
                  </Typography>
                )}
                {selected && <SubdirectoryArrowLeftRounded sx={{ fontSize: 17, color: 'primary.main' }} />}
              </Box>
            </Box>
          );
        })}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, px: 2.5, py: 1.25, borderTop: '1px solid', borderColor: 'divider', backgroundColor: 'action.hover', color: 'text.secondary' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Kbd>↑</Kbd><Kbd>↓</Kbd><Typography variant="caption">navigate</Typography></Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Kbd>↵</Kbd><Typography variant="caption">open</Typography></Box>
      </Box>
    </Dialog>
  );
}
