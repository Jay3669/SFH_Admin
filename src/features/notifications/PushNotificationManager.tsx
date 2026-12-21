import { useEffect, useRef, useState } from 'react'
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from '@mui/material'
import {
  getPushSubscriptionStatus,
  getVapidPublicKey,
  savePushSubscription,
} from '../../services/management/pushSubscriptionService'
import type { PushSubscriptionPayload } from '../../services/management/pushSubscriptionService'
import { useAuth } from '../../hooks/useAuth'

type PushManagerMode = 'checking' | 'needs-consent' | 'denied' | 'unsupported' | 'error' | 'enabled'

const requestActivationEvent = 'sfh:request-push-activation'

function applicationServerKey(base64Key: string) {
  const padded = `${base64Key}${'='.repeat((4 - base64Key.length % 4) % 4)}`
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const raw = window.atob(padded)
  return Uint8Array.from(raw, (character) => character.charCodeAt(0))
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Push notifications could not be enabled.'
}

function getSubscriptionPayload(subscription: PushSubscription): PushSubscriptionPayload {
  const serialized = subscription.toJSON()
  if (!serialized.endpoint || !serialized.keys?.p256dh || !serialized.keys.auth) {
    throw new Error('The browser returned an incomplete push subscription.')
  }
  return {
    endpoint: serialized.endpoint,
    expirationTime: serialized.expirationTime ?? null,
    keys: {
      p256dh: serialized.keys.p256dh,
      auth: serialized.keys.auth,
    },
  }
}

async function createSubscription(registration: ServiceWorkerRegistration) {
  const vapidKey = await getVapidPublicKey()
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: applicationServerKey(vapidKey),
  })
}

async function getActiveRegistration() {
  const expectedScript = new URL('/service-worker.js', window.location.origin).href
  await navigator.serviceWorker.register('/service-worker.js')
  const registration = await navigator.serviceWorker.ready
  if (registration.active?.scriptURL !== expectedScript) {
    throw new Error('The expected push service worker is not active.')
  }
  return registration
}

async function saveAndConfirmSubscription(subscription: PushSubscription) {
  await savePushSubscription(getSubscriptionPayload(subscription))
  const status = await getPushSubscriptionStatus(subscription.endpoint)
  console.info('[push] backend subscription state', {
    activeForThisBrowser: status.active,
    activeDeviceCount: status.activeCount,
    backendIsSubscribed: status.isSubscribed,
  })
  return status
}

async function restoreSubscription(
  registration: ServiceWorkerRegistration,
  currentSubscription: PushSubscription | null,
) {
  const subscription = currentSubscription ?? await createSubscription(registration)
  console.info('[push] synchronizing browser subscription', {
    reusingExistingSubscription: Boolean(currentSubscription),
  })
  const status = await saveAndConfirmSubscription(subscription)
  if (!status.active) throw new Error('The server did not confirm this device subscription.')
  return status
}

export function PushNotificationManager({
  userId,
  backendIsSubscribed = false,
}: {
  userId: string
  backendIsSubscribed?: boolean
}) {
  const { updatePushSubscriptionStatus } = useAuth()
  const [mode, setMode] = useState<PushManagerMode>('checking')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const modeRef = useRef(mode)
  const backendIsSubscribedRef = useRef(backendIsSubscribed)

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  useEffect(() => {
    backendIsSubscribedRef.current = backendIsSubscribed
  }, [backendIsSubscribed])

  useEffect(() => {
    let active = true
    const checkSubscription = async () => {
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        console.info('[push] browser push support unavailable')
        setMode('unsupported')
        setOpen(false)
        return
      }

      try {
        const registration = await getActiveRegistration()
        if (!active) return
        const permission = Notification.permission
        const subscription = await registration.pushManager.getSubscription()
        console.info('[push] login initialization', {
          backendIsSubscribed: backendIsSubscribedRef.current,
          permission,
          serviceWorkerActive: Boolean(registration.active),
          browserSubscriptionExists: Boolean(subscription),
        })
        if (!active) return
        if (permission === 'denied') {
          setMode('denied')
          setOpen(false)
          return
        }

        if (permission === 'granted') {
          if (subscription) {
            const status = await getPushSubscriptionStatus(subscription.endpoint)
            console.info('[push] existing browser subscription checked', {
              activeForThisBrowser: status.active,
              activeDeviceCount: status.activeCount,
              backendIsSubscribed: status.isSubscribed,
            })
            if (!active) return
            if (status.active) {
              updatePushSubscriptionStatus(userId, status.isSubscribed)
              setMode('enabled')
              setOpen(false)
              return
            }
          }

          const status = await restoreSubscription(registration, subscription)
          if (!active) return
          updatePushSubscriptionStatus(userId, status.isSubscribed)
          setMode('enabled')
          setOpen(false)
          return
        }

        if (active) {
          setMode('needs-consent')
          setOpen(true)
        }
      } catch (error) {
        if (active) {
          console.error('[push] subscription initialization failed', {
            errorName: error instanceof Error ? error.name : 'UnknownError',
            backendIsSubscribed: backendIsSubscribedRef.current,
          })
          setMode('error')
          setMessage(errorMessage(error))
          setOpen(!backendIsSubscribedRef.current)
        }
      }
    }

    void checkSubscription()
    const reopen = () => {
      if (modeRef.current !== 'enabled') setOpen(true)
    }
    window.addEventListener(requestActivationEvent, reopen)
    return () => {
      active = false
      window.removeEventListener(requestActivationEvent, reopen)
    }
  }, [updatePushSubscriptionStatus, userId])

  const enableNotifications = async () => {
    setBusy(true)
    setMessage('')
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        setMode('unsupported')
        return
      }

      const registration = await getActiveRegistration()
      const currentSubscription = await registration.pushManager.getSubscription()
      let permission = Notification.permission
      if (permission === 'default') permission = await Notification.requestPermission()
      console.info('[push] permission result', { permission })
      if (permission !== 'granted') {
        setMode(permission === 'denied' ? 'denied' : 'needs-consent')
        setMessage(permission === 'denied'
          ? 'Notifications are blocked by your browser. Allow them in this site’s browser settings, then retry.'
          : 'Permission was not granted. You can try again when you are ready.')
        return
      }

      const status = await restoreSubscription(registration, currentSubscription)
      updatePushSubscriptionStatus(userId, status.isSubscribed)
      setMode('enabled')
      setOpen(false)
    } catch (error) {
      console.error('[push] enabling browser notifications failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
      })
      setMode('error')
      setMessage(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={(_, reason) => {
        if (reason === 'backdropClick' || reason === 'escapeKeyDown') return
      }}
      aria-labelledby="push-notification-dialog-title"
    >
      <DialogTitle id="push-notification-dialog-title">Enable browser notifications</DialogTitle>
      <DialogContent>
        {mode === 'unsupported'
          ? (
            <Alert severity="info">
              This browser does not support web push notifications. You can continue using in-app notifications.
            </Alert>
          )
          : (
            <Typography>
              Get timely alerts about low stock, production targets, purchases, and important branch activity.
              Notifications are sent only to your signed-in account and can be disabled from your browser settings.
            </Typography>
          )}
        {mode === 'denied' && (
          <Alert severity="warning" sx={{ mt: 2 }}>
            Allow notifications for this site in your browser settings, then select Retry.
          </Alert>
        )}
        {message && <Alert severity="error" sx={{ mt: 2 }}>{message}</Alert>}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={() => setOpen(false)} disabled={busy}>
          {mode === 'unsupported' ? 'Continue without' : 'Not now'}
        </Button>
        {mode !== 'unsupported' && (
          <Button
            variant="contained"
            onClick={() => void enableNotifications()}
            disabled={busy || mode === 'checking'}
            startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}
          >
            {mode === 'denied' ? 'Retry' : 'Enable notifications'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
