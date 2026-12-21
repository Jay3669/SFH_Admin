import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { AuthUser } from '../../../types/auth.types'
import { Icon } from '../../../components/common/Icon/Icon'
import { ConfirmDialog } from '../../../components/dialogs/ConfirmDialog'
import { Badge, FormControl, IconButton, Menu, MenuItem, Select } from '@mui/material'
import { Bell, Building2, CircleAlert, Menu as MenuIcon, X as CloseIcon } from 'lucide-react'
import { getActiveBranchId, getBranches, setActiveBranchId, type Branch } from '../../../features/branches/branchService'
import { authenticatedApiRequest } from '../../../services/api/apiClient'
import { apiEndpoints } from '../../../services/api/apiEndpoints'

type NotificationItem = {
    id: string
    title: string
    message: string
    actionUrl: string | null
    readAt: string | null
    isRead: boolean
    createdAt: string
}

type BackendNotification = {
    id: string | number
    title: string
    body: string
    data?: { action_url?: string | null } | null
    is_read: boolean
    read_at: string | null
    created_at: string
}
type NotificationResponse = {
    data?: {
        notifications?: BackendNotification[]
        unreadCount?: number
        pagination?: { page: number; pages: number }
    }
}

function mapNotification(notification: BackendNotification): NotificationItem {
    return {
        id: String(notification.id),
        title: notification.title,
        message: notification.body,
        actionUrl: notification.data?.action_url ?? null,
        readAt: notification.read_at,
        isRead: notification.is_read,
        createdAt: notification.created_at,
    }
}

function uniqueNotifications(items: NotificationItem[]) {
    const seenIds = new Set<string>()
    return items.filter((item) => {
        if (seenIds.has(item.id)) return false
        seenIds.add(item.id)
        return true
    })
}

export function Header({
    user,
    roleLabel,
    sectionTitle = 'Overview',
    onLogout,
    navigationOpen,
    sidebarCollapsed,
    onToggleNavigation,
}: {
    user: AuthUser
    roleLabel: string
    sectionTitle?: string
    onLogout: () => void
    navigationOpen: boolean
    sidebarCollapsed: boolean
    onToggleNavigation: () => void
}) {
    const [confirmLogout, setConfirmLogout] = useState(false)
    const [branches, setBranches] = useState<Branch[]>([])
    const [activeBranchId, setActiveBranchIdState] = useState(getActiveBranchId() ?? '')
    const [branchError, setBranchError] = useState('')
    const [notificationAnchor, setNotificationAnchor] = useState<HTMLElement | null>(null)
    const [notifications, setNotifications] = useState<NotificationItem[]>([])
    const [unreadCount, setUnreadCount] = useState(0)
    const [notificationPage, setNotificationPage] = useState(1)
    const [hasOlderNotifications, setHasOlderNotifications] = useState(false)
    const [notificationError, setNotificationError] = useState('')
    const navigate = useNavigate()

    const loadNotifications = useCallback(async (page = 1, append = false) => {
        const query = new URLSearchParams({ page: String(page), limit: '20' })
        const response = await authenticatedApiRequest<NotificationResponse>(
            `${apiEndpoints.notifications}?${query.toString()}`,
            { suppressNotification: true },
        )
        if (!Array.isArray(response.data?.notifications)) throw new Error('The server did not return notifications.')
        const items = uniqueNotifications(response.data.notifications.map(mapNotification))
        setNotifications((current) => {
            if (!append) return items
            const existingIds = new Set(current.map((item) => item.id))
            const additions = items.filter((item) => {
                if (existingIds.has(item.id)) return false
                existingIds.add(item.id)
                return true
            })
            return [...current, ...additions]
        })
        setUnreadCount(response.data.unreadCount ?? items.filter((item) => !item.isRead).length)
        setNotificationPage(page)
        setHasOlderNotifications((response.data.pagination?.pages ?? page) > page)
        setNotificationError('')
    }, [])

    useEffect(() => {
        let active = true
        const query = new URLSearchParams({ page: '1', limit: '20' })
        authenticatedApiRequest<NotificationResponse>(
            `${apiEndpoints.notifications}?${query.toString()}`,
            { suppressNotification: true },
        )
            .then((response) => {
                if (!active) return
                if (!Array.isArray(response.data?.notifications)) throw new Error('The server did not return notifications.')
                const items = uniqueNotifications(response.data.notifications.map(mapNotification))
                setNotifications(items)
                setUnreadCount(response.data.unreadCount ?? items.filter((item) => !item.isRead).length)
                setNotificationPage(1)
                setHasOlderNotifications((response.data.pagination?.pages ?? 1) > 1)
                setNotificationError('')
            })
            .catch((error: unknown) => {
                if (active) setNotificationError(error instanceof Error ? error.message : 'Notifications could not be loaded.')
            })
        const handleWorkerMessage = (event: MessageEvent<{ type?: string }>) => {
            if (event.data?.type === 'SFH_PUSH_RECEIVED') {
                void loadNotifications()
            }
        }
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.addEventListener('message', handleWorkerMessage)
        }
        return () => {
            active = false
            if ('serviceWorker' in navigator) {
                navigator.serviceWorker.removeEventListener('message', handleWorkerMessage)
            }
        }
    }, [loadNotifications, navigate])

    useEffect(() => {
        const target = new URL(window.location.href)
        const notificationId = target.searchParams.get('_notificationId')
        if (!notificationId) return

        target.searchParams.delete('_notificationId')
        window.history.replaceState(window.history.state, '', `${target.pathname}${target.search}${target.hash}`)
        authenticatedApiRequest(
            `${apiEndpoints.notifications}/${encodeURIComponent(notificationId)}/read`,
            { method: 'PATCH', suppressNotification: true },
        )
            .then(() => loadNotifications())
            .catch((error: unknown) => {
                setNotificationError(error instanceof Error ? error.message : 'Notification could not be marked as read.')
            })
    }, [loadNotifications])

    useEffect(() => {
        let active = true
        getBranches()
            .then((response) => {
                if (!Array.isArray(response.data)) throw new Error('The server did not return branches.')
                if (!active) return
                setBranches(response.data)
                const storedBranchId = getActiveBranchId()
                const fallback = response.data.find((branch) => branch.code === 'MAIN') ?? response.data[0]
                const selected = response.data.find((branch) => branch.id === storedBranchId) ?? fallback
                if (selected) {
                    setActiveBranchIdState(selected.id)
                    if (storedBranchId !== selected.id) {
                        setActiveBranchId(selected.id)
                        window.location.reload()
                    }
                }
                setBranchError('')
            })
            .catch((error: unknown) => {
                if (active) setBranchError(error instanceof Error ? error.message : 'Branches could not be loaded.')
            })
        return () => { active = false }
    }, [])

    const changeBranch = (branchId: string) => {
        setActiveBranchId(branchId)
        setActiveBranchIdState(branchId)
        window.location.reload()
    }

    const openNotification = async (item: NotificationItem) => {
        try {
            if (!item.isRead) {
                await authenticatedApiRequest(`${apiEndpoints.notifications}/${item.id}/read`, {
                    method: 'PATCH',
                    suppressNotification: true,
                })
                setNotifications((current) => current.map((notification) =>
                    notification.id === item.id ? { ...notification, isRead: true } : notification))
                setUnreadCount((current) => Math.max(0, current - 1))
            }
            setNotificationAnchor(null)
            if (item.actionUrl) {
                const target = new URL(item.actionUrl, window.location.origin)
                const targetBranchId = target.searchParams.get('branchId')
                if (targetBranchId && targetBranchId !== getActiveBranchId()) {
                    setActiveBranchId(targetBranchId)
                    window.location.assign(`${target.pathname}${target.search}${target.hash}`)
                    return
                }
                navigate(`${target.pathname}${target.search}${target.hash}`)
            }
        } catch (error) {
            setNotificationError(error instanceof Error ? error.message : 'Notification could not be opened.')
        }
    }

    return (
        <header className="dashboard-header">
            <IconButton
                className="navigation-toggle"
                aria-label={navigationOpen ? 'Close navigation' : sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                aria-controls="workspace-navigation"
                onClick={onToggleNavigation}
            >
                {navigationOpen ? <CloseIcon size={20} /> : <MenuIcon size={20} />}
            </IconButton>
            <div className="header-context">
                <span className="header-context-label">Workspace</span>
                <strong className="header-context-title">{sectionTitle}</strong>
            </div>
            {(branches.length > 0 || branchError) && (
                <div className="header-branch-group">
                    {branches.length > 0 && (
                        <div className="header-branch-switcher">
                            <Building2 size={16} aria-hidden="true" />
                            <span className="header-branch-label">Branch</span>
                            <FormControl size="small" className="header-branch-select">
                                <Select
                                    value={activeBranchId}
                                    aria-label="Active branch"
                                    onChange={(event) => changeBranch(event.target.value)}
                                >
                                    {branches.map((branch) => (
                                        <MenuItem key={branch.id} value={branch.id}>{branch.name}</MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                        </div>
                    )}
                    {branchError && (
                        <span className="header-branch-error" role="alert" title={branchError}>
                            <CircleAlert size={15} aria-hidden="true" />
                            <span>Branch unavailable</span>
                        </span>
                    )}
                </div>
            )}
            <div className="header-actions">
                <IconButton
                    className="header-icon-button"
                    aria-label="Notifications"
                    onClick={(event) => {
                        setNotificationAnchor(event.currentTarget)
                        void loadNotifications().catch((error: unknown) => {
                            setNotificationError(error instanceof Error ? error.message : 'Notifications could not be loaded.')
                        })
                    }}
                >
                    <Badge badgeContent={unreadCount} color="error">
                        <Bell size={19} />
                    </Badge>
                </IconButton>
                <Menu
                    anchorEl={notificationAnchor}
                    open={Boolean(notificationAnchor)}
                    onClose={() => setNotificationAnchor(null)}
                    slotProps={{ paper: { sx: { width: 360, maxWidth: '90vw', maxHeight: 420 } } }}
                >
                    {notificationError && <MenuItem disabled>{notificationError}</MenuItem>}
                    {!notificationError && notifications.length === 0 && <MenuItem disabled>No notifications</MenuItem>}
                    {notifications.map((item) => (
                        <MenuItem
                            key={item.id}
                            onClick={() => void openNotification(item)}
                            sx={{ alignItems: 'flex-start', whiteSpace: 'normal', py: 1.25, opacity: item.isRead ? 0.65 : 1 }}
                        >
                            <span>
                                <strong>{item.title}</strong><br />
                                <small>{item.message}<br />{new Date(item.createdAt).toLocaleString()}</small>
                            </span>
                        </MenuItem>
                    ))}
                    {hasOlderNotifications && (
                        <MenuItem
                            onClick={() => {
                                void loadNotifications(notificationPage + 1, true).catch((error: unknown) => {
                                    setNotificationError(error instanceof Error ? error.message : 'Older notifications could not be loaded.')
                                })
                            }}
                            sx={{ justifyContent: 'center' }}
                        >
                            Load older notifications
                        </MenuItem>
                    )}
                    <MenuItem
                        onClick={() => {
                            setNotificationAnchor(null)
                            window.dispatchEvent(new Event('sfh:request-push-activation'))
                        }}
                    >
                        Enable browser notifications
                    </MenuItem>
                </Menu>
                <IconButton
                    className="profile-button header-profile-button"
                    onClick={() => setConfirmLogout(true)}
                    aria-label="Open profile and sign out"
                >
                    <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
                    <span className="profile-name">{user.name}<small>{roleLabel}</small></span>
                    <span className="logout-caret" aria-hidden="true"><Icon name="logout" size={15} /></span>
                </IconButton>
            </div>
            {confirmLogout && <ConfirmDialog
                title="Sign out?"
                message="Are you sure you want to sign out of your account?"
                confirmLabel="Sign out"
                icon="logout"
                danger={false}
                onCancel={() => setConfirmLogout(false)}
                onConfirm={() => {
                    setConfirmLogout(false)
                    onLogout()
                }}
            />}
        </header>
    )
}
