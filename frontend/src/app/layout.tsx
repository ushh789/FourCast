'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ColorModeProvider } from '../context/ColorModeContext';
import { AuthProvider } from '../context/AuthContext';
import { GoogleMapsProvider } from '../context/GoogleMapsContex';
import { inter } from '../styles/fonts';
import '../styles/globals.css';
import { useState } from 'react';

/**
 * Root layout component with providers
 * Sets up MUI theme, React Query, Auth context, and Google Maps for the entire app
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5, // 5 minutes
        gcTime: 1000 * 60 * 10, // 10 minutes (formerly cacheTime)
      },
    },
  }));

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <title>FourCast — Event Management</title>
        <meta name="description" content="Create, manage, and discover events" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body className={inter.variable}>
        <QueryClientProvider client={queryClient}>
          <ColorModeProvider>
            <GoogleMapsProvider>
              <AuthProvider>
                {children}
              </AuthProvider>
            </GoogleMapsProvider>
          </ColorModeProvider>
        </QueryClientProvider>
      </body>
    </html>
  );
}
