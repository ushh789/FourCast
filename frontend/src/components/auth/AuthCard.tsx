"use client";

import { Box, Typography } from "@mui/material";
import EventAvailableRoundedIcon from "@mui/icons-material/EventAvailableRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import PlaceRoundedIcon from "@mui/icons-material/PlaceRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import type { ReactNode } from "react";

interface AuthCardProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly children: ReactNode;
}

const FEATURES = [
  { icon: CalendarMonthRoundedIcon, text: "Plan and schedule events in a few clicks" },
  { icon: PlaceRoundedIcon, text: "Pin every event on an interactive map" },
  { icon: GroupsRoundedIcon, text: "Track who is coming, in real time" },
];

function Brand({ light = false }: { light?: boolean }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
      <Box
        sx={{
          width: 40,
          height: 40,
          borderRadius: "13px",
          display: "grid",
          placeItems: "center",
          color: light ? "#4338ca" : "#fff",
          backgroundColor: light ? "#fff" : undefined,
          backgroundImage: light
            ? undefined
            : "linear-gradient(135deg, #5b5bf0 0%, #8b5cf6 55%, #d946ef 100%)",
          boxShadow: "0 8px 18px -6px rgba(0,0,0,.35)",
        }}
      >
        <EventAvailableRoundedIcon fontSize="small" />
      </Box>
      <Typography
        sx={{
          fontWeight: 800,
          fontSize: "1.4rem",
          letterSpacing: "-0.03em",
          color: light ? "#fff" : "text.primary",
        }}
      >
        FourCast
      </Typography>
    </Box>
  );
}

function MockEvent({
  gradient,
  title,
  meta,
  sx,
}: {
  gradient: string;
  title: string;
  meta: string;
  sx?: object;
}) {
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        p: 1.5,
        pr: 2.5,
        borderRadius: "18px",
        backgroundColor: "rgba(255,255,255,0.14)",
        border: "1px solid rgba(255,255,255,0.28)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
        color: "#fff",
        width: "fit-content",
        boxShadow: "0 20px 40px -20px rgba(0,0,0,.45)",
        animation: "float 7s ease-in-out infinite",
        ...sx,
      }}
    >
      <Box sx={{ width: 44, height: 44, borderRadius: "13px", backgroundImage: gradient, flexShrink: 0 }} />
      <Box>
        <Typography sx={{ fontWeight: 700, fontSize: 14, lineHeight: 1.3 }}>{title}</Typography>
        <Typography sx={{ fontSize: 12, opacity: 0.8 }}>{meta}</Typography>
      </Box>
    </Box>
  );
}

export function AuthCard({ title, subtitle, children }: AuthCardProps) {
  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      {/* Brand panel */}
      <Box
        sx={{
          display: { xs: "none", md: "flex" },
          flexDirection: "column",
          justifyContent: "space-between",
          flex: "1 1 52%",
          position: "relative",
          overflow: "hidden",
          p: 7,
          color: "#fff",
          backgroundColor: "#4338ca",
          backgroundImage:
            "radial-gradient(700px 500px at 0% 0%, #7c3aed 0, transparent 60%), radial-gradient(700px 600px at 100% 100%, #db2777 0, transparent 55%), linear-gradient(135deg, #4338ca 0%, #6d28d9 100%)",
        }}
      >
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            opacity: 0.35,
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
            maskImage: "radial-gradient(ellipse at center, #000 30%, transparent 75%)",
            WebkitMaskImage: "radial-gradient(ellipse at center, #000 30%, transparent 75%)",
          }}
        />

        <Box sx={{ position: "relative" }}>
          <Brand light />
        </Box>

        <Box sx={{ position: "relative" }}>
          <Typography
            variant="h1"
            sx={{ fontSize: { md: "2.8rem", lg: "3.4rem" }, color: "#fff", maxWidth: 520, mb: 2.5 }}
          >
            Events people{" "}
            <Box
              component="span"
              sx={{
                backgroundImage: "linear-gradient(90deg, #fde68a, #fbcfe8)",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
              }}
            >
              actually show up to.
            </Box>
          </Typography>
          <Typography sx={{ fontSize: "1.1rem", opacity: 0.85, maxWidth: 460, mb: 4 }}>
            Create, organize and discover events — all in one beautiful place.
          </Typography>

          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.75, mb: 6 }}>
            {FEATURES.map(({ icon: Icon, text }) => (
              <Box key={text} sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                <Box
                  sx={{
                    width: 32,
                    height: 32,
                    borderRadius: "10px",
                    display: "grid",
                    placeItems: "center",
                    backgroundColor: "rgba(255,255,255,0.18)",
                  }}
                >
                  <Icon sx={{ fontSize: 18 }} />
                </Box>
                <Typography sx={{ fontWeight: 500 }}>{text}</Typography>
              </Box>
            ))}
          </Box>

          <Box sx={{ position: "relative", height: 150 }}>
            <MockEvent
              gradient="linear-gradient(135deg,#f97316,#ec4899)"
              title="Product Launch Night"
              meta="Fri · 19:00 · Kyiv"
              sx={{ position: "absolute", left: 0, top: 0 }}
            />
            <MockEvent
              gradient="linear-gradient(135deg,#0ea5e9,#6366f1)"
              title="Design Systems Meetup"
              meta="Sat · 11:30 · Lviv"
              sx={{ position: "absolute", left: 90, top: 76, animationDelay: "-3s" }}
            />
          </Box>
        </Box>

        <Typography sx={{ position: "relative", fontSize: 13, opacity: 0.7 }}>
          © 2026 FourCast
        </Typography>
      </Box>

      {/* Form panel */}
      <Box
        sx={{
          flex: "1 1 48%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          p: { xs: 2.5, sm: 4 },
          position: "relative",
        }}
      >
        <Box className="fade-up" sx={{ width: "100%", maxWidth: 440 }}>
          <Box sx={{ display: { xs: "block", md: "none" }, mb: 5 }}>
            <Brand />
          </Box>

          <Box sx={{ mb: 4 }}>
            <Typography variant="h2" component="h1" sx={{ fontSize: "2rem", mb: 1 }}>
              {title}
            </Typography>
            {subtitle && (
              <Typography color="text.secondary" sx={{ fontSize: "1rem" }}>
                {subtitle}
              </Typography>
            )}
          </Box>
          {children}
        </Box>
      </Box>
    </Box>
  );
}
