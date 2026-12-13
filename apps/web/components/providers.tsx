'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Toaster } from 'sonner'
import { ApiError } from '@/lib/api'

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 15_000, retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2 } },
  }))
  return <QueryClientProvider client={client}>{children}<Toaster position="top-center" richColors closeButton toastOptions={{ style: { fontFamily: 'inherit' } }} /></QueryClientProvider>
}
