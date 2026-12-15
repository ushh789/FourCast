/**
 * Event List Component
 * Displays a grid of event cards with pagination
 */

"use client";

import { Box, Typography, Pagination, Skeleton } from "@mui/material";
import { EventOutlined } from "@mui/icons-material";
import { Event } from "../../types";
import { EventCard } from "./EventCard";

interface EventListProps {
  events: Event[];
  loading?: boolean;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onViewEvent?: (id: string) => void;
  onEditEvent?: (id: string) => void;
  onDeleteEvent?: (id: string) => void;
}

/**
 * Grid layout for event cards with pagination
 * Handles loading and empty states
 */
export function EventList({
  events,
  loading = false,
  currentPage,
  totalPages,
  onPageChange,
  onViewEvent,
  onEditEvent,
  onDeleteEvent,
}: EventListProps) {
  if (loading) {
    return (
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            sm: "repeat(2, minmax(0, 1fr))",
            md: "repeat(3, minmax(0, 1fr))",
          },
          gap: 3,
        }}
      >
        {[...Array(6)].map((_, index) => (
          <Skeleton
            key={index}
            variant="rounded"
            height={340}
            sx={{ borderRadius: '20px' }}
          />
        ))}
      </Box>
    );
  }

  if (!events || events.length === 0) {
    return (
      <>
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            py: 10,
            borderRadius: "24px",
            border: "2px dashed",
            borderColor: "divider",
            backgroundColor: "action.hover",
          }}
        >
          <Box
            sx={{
              width: 96,
              height: 96,
              borderRadius: '28px',
              display: 'grid',
              placeItems: 'center',
              mb: 3,
              color: '#fff',
              backgroundImage: 'linear-gradient(135deg, #6366f1 0%, #d946ef 100%)',
              boxShadow: '0 20px 40px -16px rgba(99,102,241,.7)',
            }}
          >
            <EventOutlined sx={{ fontSize: 48 }} />
          </Box>
          <Typography variant="h4" gutterBottom>
            No events found
          </Typography>
          <Typography color="text.secondary">
            Try adjusting your filters or create a new event.
          </Typography>
        </Box>

        {totalPages > 1 && (
          <Box sx={{ display: "flex", justifyContent: "center", mt: 4 }}>
            <Pagination
              count={totalPages}
              page={currentPage}
              onChange={(_, page) => onPageChange(page)}
              color="primary"
              size="large"
              showFirstButton
              showLastButton
            />
          </Box>
        )}
      </>
    );
  }

  return (
    <Box>
      {/* Event Grid */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            sm: "repeat(2, minmax(0, 1fr))",
            md: "repeat(3, minmax(0, 1fr))",
          },
          gap: 3,
        }}
      >
        {events.map((event, index) => (
          <Box
            key={event.id}
            className="fade-up"
            sx={{ minWidth: 0, animationDelay: `${Math.min(index, 11) * 60}ms` }}
          >
            <EventCard
              event={event}
              onView={onViewEvent}
              onEdit={onEditEvent}
              onDelete={onDeleteEvent}
            />
          </Box>
        ))}
      </Box>

      {/* Pagination */}
      {totalPages > 1 && (
        <Box sx={{ display: "flex", justifyContent: "center", mt: 4 }}>
          <Pagination
            count={totalPages}
            page={currentPage}
            onChange={(_, page) => onPageChange(page)}
            color="primary"
            size="large"
            showFirstButton
            showLastButton
          />
        </Box>
      )}
    </Box>
  );
}
