import { useEffect, type ReactNode } from 'react'
import { AuthProvider } from './providers/AuthProvider'
import { QueryProvider } from './providers/QueryProvider'
import { ThemeProvider } from './providers/ThemeProvider'
import { ApiNotificationProvider } from './providers/ApiNotificationProvider'
import { installNumericInputBehavior } from '../utils/numericInputBehavior'

export function AppProviders({ children }: { children: ReactNode }) {
  useEffect(() => installNumericInputBehavior(), [])

  return (
    <QueryProvider>
      <ThemeProvider>
        <ApiNotificationProvider>
          <AuthProvider>{children}</AuthProvider>
        </ApiNotificationProvider>
      </ThemeProvider>
    </QueryProvider>
  )
}
