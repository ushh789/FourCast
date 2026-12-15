"use client";

import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Stack,
  Divider,
  Alert,
  CircularProgress,
} from "@mui/material";
import {
  CalendarToday,
  LocationOn,
  Description,
  Groups,
  PersonAdd,
  PersonRemove,
} from "@mui/icons-material";
import { Event } from "../../types";
import { formatFullDateTime } from "../../lib/utils/dateFormatter";
import { EventMap } from "../maps/EventMap";
import { EventHeader } from "./detail/EventHeader";
import { EventInfoSection } from "./detail/EventInfoSection";
import { EventMetadata } from "./detail/EventMetadata";
import {
  useEventAttendances,
  useCreateAttendance,
  useDeleteAttendance,
} from "../../hooks/api";
import { useAuth } from "../../hooks/useAuth";
import { useState } from "react";

interface EventDetailProps {
  event: Event;
  onEdit?: () => void;
  onDelete?: () => void;
  onBack?: () => void;
  showActions?: boolean;
}

export function EventDetail({
  event,
  onEdit,
  onDelete,
  onBack,
  showActions = true,
}: EventDetailProps) {
  const { user } = useAuth();
  const [error, setError] = useState<string | null>(null);

  // Fetch attendances for this event
  const { data: attendances = [], isLoading: attendancesLoading } =
    useEventAttendances(event.id);

  // Mutations
  const createAttendance = useCreateAttendance();
  const deleteAttendance = useDeleteAttendance();

  // Check if current user is attending
  const userAttendance = attendances.find((a) => a.userId === user?.id);
  const isAttending = !!userAttendance;
  const attendeesCount = attendances.length;

  // Handle join event
  const handleJoinEvent = async () => {
    if (!user) {
      setError("Ви повинні увійти щоб приєднатися до події");
      return;
    }

    try {
      setError(null);
      await createAttendance.mutateAsync({
        userId: user.id,
        eventId: event.id,
      });
    } catch (err) {
      const apiError = err as { response?: { data?: { message?: string } } };
      setError(
        apiError.response?.data?.message || "Не вдалося приєднатися до події",
      );
    }
  };

  // Handle leave event
  const handleLeaveEvent = async () => {
    if (!userAttendance) return;

    try {
      setError(null);
      await deleteAttendance.mutateAsync(userAttendance.id);
    } catch (err) {
      const apiError = err as { response?: { data?: { message?: string } } };
      setError(
        apiError.response?.data?.message || "Не вдалося відписатися від події",
      );
    }
  };

  const isProcessing = createAttendance.isPending || deleteAttendance.isPending;

  return (
    <Box className="fade-up">
      <EventHeader
        id={event.id}
        bannerUrl={event.bannerUrl}
        title={event.title}
        category={event.category}
        onEdit={onEdit}
        onDelete={onDelete}
        onBack={onBack}
        showActions={showActions}
      />

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1fr) 340px" },
          gap: 3,
          mt: 3,
          alignItems: "start",
        }}
      >
        {/* Main column */}
        <Card>
          <CardContent sx={{ p: { xs: 3, md: 4 } }}>
            <Stack spacing={4}>
              <EventInfoSection icon={Description} title="About this event">
                <Typography variant="body1" sx={{ whiteSpace: "pre-wrap" }}>
                  {event.description}
                </Typography>
              </EventInfoSection>

              <EventInfoSection icon={LocationOn} title="Location">
                <Typography variant="body1" sx={{ fontWeight: 600 }}>
                  {event.location}
                </Typography>
                {event.latitude && event.longitude && (
                  <EventMap
                    latitude={event.latitude}
                    longitude={event.longitude}
                    title={event.title}
                  />
                )}
              </EventInfoSection>
            </Stack>
          </CardContent>
        </Card>

        {/* Sidebar */}
        <Stack spacing={3} sx={{ position: { md: "sticky" }, top: { md: 92 } }}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack spacing={3}>
                <EventInfoSection icon={CalendarToday} title="Starts">
                  <Typography sx={{ fontWeight: 600 }}>
                    {formatFullDateTime(event.startDate)}
                  </Typography>
                </EventInfoSection>
                <EventInfoSection icon={CalendarToday} title="Ends">
                  <Typography sx={{ fontWeight: 600 }}>
                    {formatFullDateTime(event.endDate)}
                  </Typography>
                </EventInfoSection>
              </Stack>

              <Divider sx={{ my: 3 }} />

              {error && (
                <Alert
                  severity="error"
                  sx={{ mb: 2 }}
                  onClose={() => setError(null)}
                >
                  {error}
                </Alert>
              )}

              {attendancesLoading ? (
                <Box sx={{ display: "flex", justifyContent: "center" }}>
                  <CircularProgress size={24} />
                </Box>
              ) : (
                <Stack spacing={2}>
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <Box
                      sx={{
                        width: 42,
                        height: 42,
                        borderRadius: "14px",
                        display: "grid",
                        placeItems: "center",
                        color: "secondary.main",
                        backgroundColor: "rgba(236,72,153,.10)",
                      }}
                    >
                      <Groups fontSize="small" />
                    </Box>
                    <Box>
                      <Typography sx={{ fontWeight: 800, fontSize: "1.4rem", lineHeight: 1.1 }}>
                        {attendeesCount}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {attendeesCount === 1 ? "person is going" : "people are going"}
                      </Typography>
                    </Box>
                  </Stack>

                  {user &&
                    (isAttending ? (
                      <Button
                        fullWidth
                        size="large"
                        variant="outlined"
                        color="error"
                        startIcon={
                          isProcessing ? (
                            <CircularProgress size={16} />
                          ) : (
                            <PersonRemove />
                          )
                        }
                        onClick={handleLeaveEvent}
                        disabled={isProcessing}
                      >
                        Leave event
                      </Button>
                    ) : (
                      <Button
                        fullWidth
                        size="large"
                        variant="contained"
                        color="primary"
                        startIcon={
                          isProcessing ? (
                            <CircularProgress size={16} color="inherit" />
                          ) : (
                            <PersonAdd />
                          )
                        }
                        onClick={handleJoinEvent}
                        disabled={isProcessing}
                      >
                        Join event
                      </Button>
                    ))}
                </Stack>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent sx={{ p: 3 }}>
              <EventMetadata
                createdAt={event.createdAt}
                updatedAt={event.updatedAt}
                createdBy={event.createdBy}
              />
            </CardContent>
          </Card>
        </Stack>
      </Box>
    </Box>
  );
}
