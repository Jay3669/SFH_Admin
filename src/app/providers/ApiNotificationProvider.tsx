import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Alert, Snackbar } from '@mui/material'
import { getSnackbarStatusConfig } from '../../config/snackbar.config'
import {
  subscribeToApiResponseNotifications,
  type ApiResponseNotification,
} from '../../services/api/apiNotifications'

type VisibleNotification = ApiResponseNotification & {
  id: number
}

export function ApiNotificationProvider({ children }: { children: ReactNode }) {
  const [notification, setNotification] = useState<VisibleNotification | null>(null)
  const nextId = useRef(0)
  const lastNotification = useRef<{ key: string; time: number } | null>(null)

  useEffect(() => {
    const handleNotification = (detail: ApiResponseNotification) => {
      if (!detail.message.trim()) return

      const key = `${detail.statusCode}:${detail.message}`
      const now = Date.now()
      if (lastNotification.current?.key === key && now - lastNotification.current.time < 1500) return

      lastNotification.current = { key, time: now }
      nextId.current += 1
      setNotification({ ...detail, id: nextId.current })
    }

    return subscribeToApiResponseNotifications(handleNotification)
  }, [])

  const statusConfig = notification
    ? getSnackbarStatusConfig(notification.statusCode)
    : null

  return (
    <>
      {children}
      <Snackbar
        key={notification?.id}
        open={notification !== null}
        autoHideDuration={5000}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        onClose={(_, reason) => {
          if (reason !== 'clickaway') setNotification(null)
        }}
      >
        {notification && statusConfig
          ? (
            <Alert
              onClose={() => setNotification(null)}
              severity={statusConfig.severity}
              variant="outlined"
              sx={{
                backgroundColor: statusConfig.backgroundColor,
                color: statusConfig.textColor,
                borderColor: statusConfig.borderColor,
                '& .MuiAlert-icon': { color: statusConfig.textColor },
              }}
            >
              {notification.message}
            </Alert>
          )
          : <span />}
      </Snackbar>
    </>
  )
}
