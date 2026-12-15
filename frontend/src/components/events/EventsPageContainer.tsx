"use client";

import { useState, useCallback } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Container, Box, Typography, Button, Alert } from "@mui/material";
import { AddRounded as AddIcon, AutoAwesomeRounded } from "@mui/icons-material";
import { EventFilters } from "./EventFilters";
import { EventList } from "./EventList";
import { ConfirmationDialog } from "../common/ConfirmationDialog";
import { useEvents, useDeleteEvent } from "../../hooks/api/useEvents";
import { EventFilters as EventFiltersType, EventListParams } from "../../types";
import { parseEventFilters, updateQueryParams } from "../../lib/utils/queryParams";
import { ROUTES } from "../../lib/constants/routes";

/** Upcoming events first, soonest at the top. */
const defaultFilters = (): EventListParams => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return { sortBy: "date", sortOrder: "asc", startDate: today.toISOString() };
};

export function EventsPageContainer() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const deleteEvent = useDeleteEvent();

  const [filters, setFilters] = useState<EventListParams>(() => {
    const parsed = parseEventFilters(searchParams);
    const hasUrlFilters = Object.keys(parsed).some(
      (k) => k !== "pageNumber" && k !== "pageSize",
    );
    return {
      ...(hasUrlFilters ? {} : defaultFilters()),
      ...parsed,
      pageNumber: parsed.pageNumber || 1,
      pageSize: parsed.pageSize || 12,
    };
  });

  const [eventToDelete, setEventToDelete] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const { data, isLoading, error } = useEvents(filters);

  const updateFiltersAndUrl = useCallback(
    (newFilters: EventListParams) => {
      setFilters(newFilters);
      const url = updateQueryParams(pathname, newFilters);
      window.history.pushState({}, "", url);
    },
    [pathname],
  );

  const handleFiltersChange = useCallback(
    (newFilters: EventFiltersType) => {
      updateFiltersAndUrl({
        ...filters,
        ...newFilters,
        pageNumber: 1,
      });
    },
    [filters, updateFiltersAndUrl],
  );

  const handleClearFilters = useCallback(() => {
    updateFiltersAndUrl({
      ...defaultFilters(),
      pageNumber: 1,
      pageSize: filters.pageSize,
    });
  }, [filters.pageSize, updateFiltersAndUrl]);

  const handlePageChange = useCallback(
    (page: number) => {
      updateFiltersAndUrl({
        ...filters,
        pageNumber: page,
      });
    },
    [filters, updateFiltersAndUrl],
  );

  const handleDeleteEvent = useCallback((id: string) => {
    setEventToDelete(id);
    setDeleteError(null);
  }, []);

  const handleConfirmDelete = async () => {
    if (!eventToDelete) return;

    try {
      await deleteEvent.mutateAsync(eventToDelete);
      setEventToDelete(null);
    } catch (err) {
      setDeleteError("Failed to delete event. Please try again.");
      console.error("Error deleting event:", err);
    }
  };

  return (
    <Container maxWidth="lg" disableGutters sx={{ py: 0 }}>
      <Box
        sx={{
          position: "relative",
          overflow: "hidden",
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          justifyContent: "space-between",
          alignItems: { xs: "flex-start", sm: "center" },
          gap: 3,
          mb: 4,
          p: { xs: 3, md: 5 },
          borderRadius: "28px",
          color: "#fff",
          backgroundColor: "#4338ca",
          backgroundImage:
            "radial-gradient(520px 320px at 0% 0%, rgba(167,139,250,.9) 0, transparent 60%), radial-gradient(520px 360px at 100% 100%, rgba(236,72,153,.8) 0, transparent 60%), linear-gradient(135deg, #4338ca 0%, #6d28d9 100%)",
          boxShadow: "0 30px 60px -28px rgba(67,56,202,.7)",
        }}
      >
        <Box
          sx={{
            position: "absolute",
            width: 320,
            height: 320,
            top: -120,
            right: "18%",
            borderRadius: "50%",
            filter: "blur(70px)",
            backgroundColor: "rgba(56,189,248,.55)",
            animation: "aurora-1 14s ease-in-out infinite",
          }}
        />
        <Box
          sx={{
            position: "absolute",
            width: 280,
            height: 280,
            bottom: -140,
            left: "30%",
            borderRadius: "50%",
            filter: "blur(70px)",
            backgroundColor: "rgba(244,114,182,.5)",
            animation: "aurora-2 17s ease-in-out infinite",
          }}
        />
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            opacity: 0.3,
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.1) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
            maskImage: "linear-gradient(90deg, transparent, #000 70%)",
            WebkitMaskImage: "linear-gradient(90deg, transparent, #000 70%)",
          }}
        />
        <Box sx={{ position: "relative" }}>
          <Box
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 1,
              px: 1.5,
              py: 0.5,
              mb: 2,
              borderRadius: 999,
              fontSize: 13,
              fontWeight: 600,
              backgroundColor: "rgba(255,255,255,.16)",
              border: "1px solid rgba(255,255,255,.28)",
            }}
          >
            <AutoAwesomeRounded sx={{ fontSize: 16 }} />
            {data ? `${data.totalCount} ${data.totalCount === 1 ? "event" : "events"}` : "Your events"}
          </Box>
          <Typography variant="h2" component="h1" sx={{ color: "#fff", mb: 1 }}>
            Discover &amp;{" "}
            <Box
              component="span"
              sx={{
                backgroundImage: "linear-gradient(90deg, #fde68a, #fbcfe8, #a5f3fc, #fde68a)",
                backgroundSize: "200% auto",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
                animation: "shine 6s linear infinite",
              }}
            >
              manage events
            </Box>
          </Typography>
          <Typography sx={{ opacity: 0.85, maxWidth: 520 }}>
            Everything happening, in one place. Find something new or create your own.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => router.push(ROUTES.DASHBOARD.EVENTS.CREATE)}
          size="large"
          sx={{
            position: "relative",
            flexShrink: 0,
            color: "#4338ca",
            backgroundImage: "none",
            backgroundColor: "#fff",
            boxShadow: "0 16px 30px -12px rgba(0,0,0,.45)",
            "&:hover": { backgroundImage: "none", backgroundColor: "#f5f3ff", boxShadow: "0 20px 36px -12px rgba(0,0,0,.5)" },
          }}
        >
          Add event
        </Button>
      </Box>

      <EventFilters
        filters={filters}
        onFiltersChange={handleFiltersChange}
        onClearFilters={handleClearFilters}
      />

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          Failed to load events. Please try again later.
        </Alert>
      )}

      {deleteError && (
        <Alert
          severity="error"
          sx={{ mb: 3 }}
          onClose={() => setDeleteError(null)}
        >
          {deleteError}
        </Alert>
      )}

      <EventList
        events={data?.content || []}
        loading={isLoading}
        currentPage={filters.pageNumber || 1}
        totalPages={data?.pageCount || 1}
        onPageChange={handlePageChange}
        onViewEvent={(id) => router.push(ROUTES.DASHBOARD.EVENTS.DETAIL(id))}
        onEditEvent={(id) => router.push(ROUTES.DASHBOARD.EVENTS.EDIT(id))}
        onDeleteEvent={handleDeleteEvent}
      />

      <ConfirmationDialog
        open={!!eventToDelete}
        title="Delete Event"
        message="Are you sure you want to delete this event? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        onConfirm={handleConfirmDelete}
        onCancel={() => setEventToDelete(null)}
        isLoading={deleteEvent.isPending}
        severity="error"
      />
    </Container>
  );
}
