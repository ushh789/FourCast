'use client';

import {
  Box,
  AppBar,
  Toolbar,
  Typography,
  Container,
  Menu,
  MenuItem,
  Avatar,
  Divider,
  ListItemIcon,
  ButtonBase,
  Button,
  IconButton,
  Tooltip,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useAuth } from '../../hooks';
import { useLogout, useIsAdmin } from '../../hooks/api';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import EventAvailableRoundedIcon from '@mui/icons-material/EventAvailableRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import ShieldRoundedIcon from '@mui/icons-material/ShieldRounded';
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded';
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded';
import { ROUTES } from '../../lib/constants/routes';
import { useColorMode } from '../../context/ColorModeContext';
import { CommandPalette } from '../command/CommandPalette';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import MapRoundedIcon from '@mui/icons-material/MapRounded';

interface DashboardLayoutProps {
  children: ReactNode;
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const { user } = useAuth();
  const { mode, toggle } = useColorMode();
  const { data: isAdmin } = useIsAdmin();
  const router = useRouter();
  const pathname = usePathname();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { mutate: logout, isPending: isLoggingOut } = useLogout();
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);

  const initials = user
    ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() || 'U'
    : 'U';

  // Ctrl/Cmd + K opens the command palette from anywhere in the dashboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // `code` is layout-independent: with the Ukrainian layout `key` is "л", not "k".
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.code === 'KeyK' || e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        e.stopPropagation();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const NAV = [
    { label: 'Events', href: ROUTES.DASHBOARD.HOME, icon: EventRoundedIcon, active: pathname === ROUTES.DASHBOARD.HOME || pathname.startsWith('/dashboard/events') },
    { label: 'Calendar', href: ROUTES.DASHBOARD.CALENDAR, icon: CalendarMonthRoundedIcon, active: pathname.startsWith(ROUTES.DASHBOARD.CALENDAR) },
    { label: 'Map', href: ROUTES.DASHBOARD.MAP, icon: MapRoundedIcon, active: pathname.startsWith(ROUTES.DASHBOARD.MAP) },
  ];

  const handleLogout = () => {
    setAnchorEl(null);
    logout();
  };

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', flexDirection: 'column' }}>
      <AppBar
        position="sticky"
        color="inherit"
        sx={{
          backgroundColor: (t) => alpha(t.palette.background.paper, 0.72),
          backdropFilter: 'saturate(180%) blur(16px)',
          WebkitBackdropFilter: 'saturate(180%) blur(16px)',
          borderBottom: '1px solid',
          borderColor: 'divider',
          color: 'text.primary',
        }}
      >
        <Container maxWidth="lg">
          <Toolbar disableGutters sx={{ minHeight: 68, gap: 2 }}>
            <Link
              href={ROUTES.DASHBOARD.EVENTS.LIST}
              style={{ textDecoration: 'none', color: 'inherit', display: 'flex', alignItems: 'center', gap: 12 }}
            >
              <Box
                sx={{
                  width: 38,
                  height: 38,
                  borderRadius: '12px',
                  display: 'grid',
                  placeItems: 'center',
                  color: '#fff',
                  backgroundImage: 'linear-gradient(135deg, #5b5bf0 0%, #8b5cf6 55%, #d946ef 100%)',
                  boxShadow: '0 8px 18px -6px rgba(91,91,240,.7)',
                }}
              >
                <EventAvailableRoundedIcon fontSize="small" />
              </Box>
              <Typography
                sx={{ fontWeight: 800, fontSize: '1.25rem', letterSpacing: '-0.03em' }}
              >
                Four
                <Box component="span" sx={{ color: 'primary.main' }}>
                  Cast
                </Box>
              </Typography>
            </Link>

            <Box sx={{ display: { xs: 'none', md: 'flex' }, gap: 0.5, ml: 2 }}>
              {NAV.map(({ label, href, icon: Icon, active }) => (
                <Button
                  key={href}
                  onClick={() => router.push(href)}
                  startIcon={<Icon sx={{ fontSize: 19 }} />}
                  sx={{
                    py: 0.9,
                    px: { md: 1.25, lg: 1.75 },
                    whiteSpace: 'nowrap',
                    color: active ? 'primary.main' : 'text.secondary',
                    backgroundColor: active ? 'rgba(91,91,240,.12)' : 'transparent',
                    '&:hover': { backgroundColor: active ? 'rgba(91,91,240,.16)' : 'action.hover', color: 'primary.main' },
                  }}
                >
                  {label}
                </Button>
              ))}
            </Box>

            <Box sx={{ flexGrow: 1 }} />

            <ButtonBase
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              sx={{
                display: { xs: 'none', sm: 'flex' },
                alignItems: 'center',
                gap: 1,
                minWidth: { sm: 44, lg: 220 },
                justifyContent: { sm: 'center', lg: 'flex-start' },
                px: 1.5,
                py: 0.9,
                borderRadius: '12px',
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: 'background.paper',
                color: 'text.secondary',
                transition: 'border-color .2s ease, box-shadow .2s ease',
                '&:hover': { borderColor: 'primary.light', boxShadow: '0 4px 14px -6px rgba(91,91,240,.45)' },
              }}
            >
              <SearchRoundedIcon sx={{ fontSize: 19 }} />
              <Typography variant="body2" sx={{ flex: 1, textAlign: 'left', display: { xs: 'none', lg: 'block' } }}>Search…</Typography>
              <Box component="kbd" sx={{ display: { xs: 'none', lg: 'block' }, px: 0.75, borderRadius: '6px', fontSize: 11, fontWeight: 700, fontFamily: 'inherit', border: '1px solid', borderColor: 'divider', backgroundColor: 'action.hover' }}>
                Ctrl K
              </Box>
            </ButtonBase>

            {isAdmin && (
              <Button
                size="small"
                startIcon={<ShieldRoundedIcon />}
                onClick={() => router.push(ROUTES.DASHBOARD.ADMIN)}
                sx={{
                  display: { xs: 'none', sm: 'inline-flex' },
                  py: 1,
                  whiteSpace: 'nowrap',
                  color: 'primary.main',
                  backgroundColor: 'rgba(91,91,240,.10)',
                  '&:hover': { backgroundColor: 'rgba(91,91,240,.18)' },
                }}
              >
                Admin
              </Button>
            )}

            <Button
              variant="contained"
              size="small"
              startIcon={<AddRoundedIcon />}
              onClick={() => router.push(ROUTES.DASHBOARD.EVENTS.CREATE)}
              sx={{ display: { xs: 'none', sm: 'inline-flex' }, py: 1, whiteSpace: 'nowrap', flexShrink: 0 }}
            >
              New event
            </Button>

            <IconButton
              onClick={() => setPaletteOpen(true)}
              aria-label="Search"
              sx={{ display: { xs: 'inline-flex', sm: 'none' }, border: '1px solid', borderColor: 'divider', backgroundColor: 'background.paper', color: 'text.secondary' }}
            >
              <SearchRoundedIcon fontSize="small" />
            </IconButton>

            <Tooltip title={mode === 'dark' ? 'Light mode' : 'Dark mode'}>
              <IconButton
                onClick={toggle}
                aria-label="Toggle color mode"
                sx={{
                  border: '1px solid',
                  borderColor: 'divider',
                  backgroundColor: 'background.paper',
                  color: 'text.secondary',
                  transition: 'transform .4s ease, color .2s ease',
                  '&:hover': { color: 'primary.main', transform: 'rotate(25deg)' },
                }}
              >
                {mode === 'dark' ? <LightModeRoundedIcon fontSize="small" /> : <DarkModeRoundedIcon fontSize="small" />}
              </IconButton>
            </Tooltip>

            <ButtonBase
              onClick={(e) => setAnchorEl(e.currentTarget)}
              sx={{
                gap: 1.25,
                pl: 0.5,
                pr: { xs: 0.5, lg: 1.5 },
                py: 0.5,
                borderRadius: 999,
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: 'background.paper',
                transition: 'box-shadow .2s ease, border-color .2s ease',
                '&:hover': { borderColor: 'primary.light', boxShadow: '0 4px 14px -6px rgba(91,91,240,.45)' },
              }}
            >
              <Avatar
                sx={{
                  width: 34,
                  height: 34,
                  fontSize: 13,
                  fontWeight: 700,
                  backgroundImage: 'linear-gradient(135deg, #6366f1, #d946ef)',
                }}
              >
                {initials}
              </Avatar>
              {user && (
                <Typography variant="body2" noWrap sx={{ fontWeight: 600, display: { xs: 'none', lg: 'block' } }}>
                  {user.firstName} {user.lastName}
                </Typography>
              )}
            </ButtonBase>

            <Menu
              anchorEl={anchorEl}
              open={Boolean(anchorEl)}
              onClose={() => setAnchorEl(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              slotProps={{ paper: { sx: { minWidth: 230 } } }}
            >
              <Box sx={{ px: 2.5, py: 1.5 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {user?.firstName} {user?.lastName}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {user?.email}
                </Typography>
              </Box>
              <Divider sx={{ my: 0.5 }} />
              {NAV.map(({ label, href, icon: Icon }) => (
                <MenuItem key={href} onClick={() => { setAnchorEl(null); router.push(href); }} sx={{ display: { md: 'none' } }}>
                  <ListItemIcon><Icon fontSize="small" /></ListItemIcon>
                  {label}
                </MenuItem>
              ))}
              <MenuItem onClick={handleLogout} disabled={isLoggingOut} sx={{ color: 'error.main' }}>
                <ListItemIcon sx={{ color: 'inherit' }}>
                  <LogoutRoundedIcon fontSize="small" />
                </ListItemIcon>
                {isLoggingOut ? 'Logging out...' : 'Logout'}
              </MenuItem>
            </Menu>
          </Toolbar>
        </Container>
      </AppBar>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        isAdmin={!!isAdmin}
        isDark={mode === 'dark'}
        onToggleTheme={toggle}
        onLogout={() => logout()}
      />

      <Box component="main" sx={{ flex: 1, py: { xs: 2, md: 4 } }}>
        <Container maxWidth="lg">{children}</Container>
      </Box>

      <Box component="footer" sx={{ borderTop: '1px solid', borderColor: 'divider', py: 3, backgroundColor: (t) => alpha(t.palette.background.paper, 0.6) }}>
        <Container maxWidth="lg">
          <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
            © 2026 FourCast · Event Management System. All rights reserved.
          </Typography>
        </Container>
      </Box>
    </Box>
  );
}
