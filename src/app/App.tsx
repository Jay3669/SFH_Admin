import { AppRouter } from './router'
import { useAuth } from '../hooks/useAuth'
import { ApiLoadingIndicator } from '../components/loaders/ApiLoadingIndicator'
import { ApiLoadingOverlay } from '../components/loaders/ApiLoadingOverlay'
import { DateTimeSettingsProvider } from './providers/DateTimeSettingsProvider'
import { PushNotificationManager } from '../features/notifications/PushNotificationManager'

export default function App() {
  const { authReady, authState, user } = useAuth()
  const suppressApiLoader = !user ||
    authState === 'SESSION_EXPIRED' ||
    authState === 'LOGGING_OUT'
  const router = user && authState === 'AUTHENTICATED'
    ? <DateTimeSettingsProvider key={`date-time-settings:${user.id}`}><AppRouter /></DateTimeSettingsProvider>
    : <AppRouter />

  return (
    <>
      <ApiLoadingOverlay disabled={suppressApiLoader} />
      {user && authState === 'AUTHENTICATED' && <PushNotificationManager key={`push-manager:${user.id}`} userId={user.id} backendIsSubscribed={user.isSubscribed} />}
      {!authReady && !user && authState === 'AUTHENTICATING'
        ? <ApiLoadingIndicator label="Checking your session…" />
        : router}
    </>
  )
}
