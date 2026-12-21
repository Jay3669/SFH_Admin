import { BrowserRouter } from 'react-router-dom'
import { AppRouter } from './app/router'
import { AuthProvider } from './app/providers/AuthProvider'
import { ApiLoadingOverlay } from './components/loaders/ApiLoadingOverlay'
import { DateTimeSettingsProvider } from './app/providers/DateTimeSettingsProvider'
import { PushNotificationManager } from './features/notifications/PushNotificationManager'
import { useAuth } from './hooks/useAuth'

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ApiLoadingOverlay />
        <AuthenticatedApp />
      </AuthProvider>
    </BrowserRouter>
  )
}

function AuthenticatedApp() {
  const { user, authState } = useAuth()
  const app = <AppRouter />

  return user && authState === 'AUTHENTICATED' ? (
    <>
      <PushNotificationManager
        key={`push-manager:${user.id}`}
        userId={user.id}
        backendIsSubscribed={user.isSubscribed}
      />
      <DateTimeSettingsProvider key={`date-time-settings:${user.id}`}>{app}</DateTimeSettingsProvider>
    </>
  ) : (
    app
  )
}

export default App
