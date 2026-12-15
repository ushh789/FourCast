import { Card, Typography, Chip, Box, IconButton, Tooltip } from '@mui/material';
import {
  AccessTimeRounded,
  PlaceRounded,
  EditRounded,
  DeleteOutlineRounded,
  ArrowOutwardRounded,
} from '@mui/icons-material';
import { format } from 'date-fns';
import type { MouseEvent } from 'react';
import { Event } from '../../types';
import { COVER_PATTERN, getEventGradient } from '../../lib/utils/gradients';

interface EventCardProps {
  event: Event;
  onView?: (id: string) => void;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  showActions?: boolean;
}

export function EventCard({
  event,
  onView,
  onEdit,
  onDelete,
  showActions = true,
}: EventCardProps) {
  const start = new Date(event.startDate);
  const gradient = getEventGradient(event.id);

  // Spotlight: track the cursor so the glow follows it.
  const handleMove = (e: MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  };

  return (
    <Card
      onClick={() => onView?.(event.id)}
      onMouseMove={handleMove}
      sx={{
        position: 'relative',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        cursor: onView ? 'pointer' : 'default',
        transition: 'transform .25s ease, box-shadow .25s ease, border-color .25s ease',
        '&:hover': {
          transform: 'translateY(-6px)',
          borderColor: 'rgba(91,91,240,.35)',
          boxShadow: '0 24px 48px -20px rgba(67,56,202,.35)',
          '& .card-arrow': { opacity: 1, transform: 'translate(0,0)' },
          '& .card-cover-bg': { transform: 'scale(1.1)' },
          '&::after': { opacity: 1 },
        },
        '&::after': {
          content: '""',
          position: 'absolute',
          inset: 0,
          borderRadius: 'inherit',
          pointerEvents: 'none',
          opacity: 0,
          transition: 'opacity .3s ease',
          background:
            'radial-gradient(380px circle at var(--mx, 50%) var(--my, 50%), rgba(139,92,246,.16), transparent 45%)',
        },
      }}
    >
      {/* Cover */}
      <Box
        className="card-cover"
        sx={{
          position: 'relative',
          overflow: 'hidden',
          height: event.bannerUrl ? 150 : 130,
          p: 2,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
        }}
      >
        <Box
          className="card-cover-bg"
          sx={{
            position: 'absolute',
            inset: 0,
            backgroundImage: event.bannerUrl
              ? `linear-gradient(180deg, rgba(15,23,42,.05) 30%, rgba(15,23,42,.55)), url("${event.bannerUrl}"), ${gradient}`
              : `${COVER_PATTERN}, ${gradient}`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            transition: 'transform .6s ease',
          }}
        />
        <Box
          sx={{
            position: 'relative',
            textAlign: 'center',
            minWidth: 54,
            px: 1,
            py: 0.75,
            borderRadius: '14px',
            backgroundColor: 'rgba(255,255,255,0.94)',
            color: '#0f172a',
            backdropFilter: 'blur(8px)',
            boxShadow: '0 8px 20px -10px rgba(0,0,0,.35)',
          }}
        >
          <Typography
            sx={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: '#5b5bf0', lineHeight: 1.2 }}
          >
            {format(start, 'MMM').toUpperCase()}
          </Typography>
          <Typography sx={{ fontSize: 22, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-0.03em' }}>
            {format(start, 'd')}
          </Typography>
        </Box>

        <Box
          className="card-arrow"
          sx={{
            position: 'relative',
            width: 34,
            height: 34,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            backgroundColor: 'rgba(255,255,255,0.94)',
            color: '#5b5bf0',
            opacity: 0,
            transform: 'translate(-6px, 6px)',
            transition: 'all .25s ease',
          }}
        >
          <ArrowOutwardRounded sx={{ fontSize: 18 }} />
        </Box>
      </Box>

      {/* Body */}
      <Box sx={{ p: 2.5, display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
        {event.category && (
          <Chip
            label={event.category.name}
            size="small"
            color="primary"
            sx={{ alignSelf: 'flex-start', mb: 1.5, height: 24, fontSize: 12 }}
          />
        )}

        <Typography
          variant="h5"
          component="h2"
          sx={{
            mb: 1,
            overflow: 'hidden',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
          }}
        >
          {event.title}
        </Typography>

        <Typography
          variant="body2"
          color="text.secondary"
          sx={{
            mb: 2,
            overflow: 'hidden',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
          }}
        >
          {event.description}
        </Typography>

        <Box sx={{ mt: 'auto', display: 'flex', flexDirection: 'column', gap: 0.75 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'text.secondary' }}>
            <AccessTimeRounded sx={{ fontSize: 17, color: 'primary.main' }} />
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {format(start, "EEE, MMM d · HH:mm")}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'text.secondary' }}>
            <PlaceRounded sx={{ fontSize: 17, color: 'secondary.main' }} />
            <Typography variant="body2" noWrap sx={{ fontWeight: 500 }}>
              {event.location}
            </Typography>
          </Box>
        </Box>
      </Box>

      {showActions && (onEdit || onDelete) && (
        <Box
          onClick={(e) => e.stopPropagation()}
          sx={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 0.5,
            px: 2,
            py: 1,
            borderTop: '1px solid',
            borderColor: 'divider',
            backgroundColor: 'action.hover',
          }}
        >
          {onEdit && (
            <Tooltip title="Edit">
              <IconButton size="small" onClick={() => onEdit(event.id)} sx={{ color: 'text.secondary', '&:hover': { color: 'primary.main', backgroundColor: 'rgba(91,91,240,.08)' } }}>
                <EditRounded fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {onDelete && (
            <Tooltip title="Delete">
              <IconButton size="small" onClick={() => onDelete(event.id)} sx={{ color: 'text.secondary', '&:hover': { color: 'error.main', backgroundColor: 'rgba(239,68,68,.08)' } }}>
                <DeleteOutlineRounded fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      )}
    </Card>
  );
}
