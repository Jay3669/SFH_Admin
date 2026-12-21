import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
    Alert, Avatar, Button, Card, CardContent, Chip, Dialog, DialogActions, IconButton,
    DialogContent, DialogTitle, Table, TableBody, TableCell, TableHead,
    TablePagination, TableRow, TextField,
} from '@mui/material'
import { ArrowLeft, ArrowRight, BriefcaseBusiness, CalendarDays, Check, CircleCheck, Copy, Download, Eye, EyeOff, MapPin, Plus, Save, ShieldCheck, UserRound, UsersRound, X } from 'lucide-react'
import { AdminLayout } from '../../layouts/AdminLayout'
import { AppSelect } from '../../components/common/AppSelect'
import { AppEmailField } from '../../components/common/AppEmailField'
import { AppPhoneField } from '../../components/common/AppPhoneField'
import { AppDatePicker } from '../../components/common/AppDatePicker'
import { Icon } from '../../components/common/Icon/Icon'
import { AppTooltip } from '../../components/common/Tooltip/AppTooltip'
import { ConfirmDialog } from '../../components/dialogs/ConfirmDialog'
import { ApiLoadingIndicator } from '../../components/loaders/ApiLoadingIndicator'
import { AutoDismissMessage } from '../../components/common/AutoDismissMessage/AutoDismissMessage'
import { routes } from '../../app/router/routes'
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat'
import type { AuthUser } from '../../types/auth.types'
import { isValidEmail, isValidPhoneNumber, normalizeEmailInput, normalizePhoneInput } from '../../utils/validators'
import { getActiveBranchId, getBranches, type Branch } from '../branches/branchService'
import {
    assignStaffRole, createStaff, deactivateStaff, getStaff, getStaffRoleAssignments,
    getStaffRoles, getNextStaffEmployeeId, getStaffAttendance, removeStaffRole, updateStaff,
    getStaffAttendanceReport, updateStaffAttendance, deleteStaffOnboardingDraft, updateStaffPassword,
    getStaffOnboardingDrafts, saveStaffOnboardingDraft, type StaffOnboardingDraft,
    type StaffAttendanceEntry,
    type StaffAttendanceReport, type StaffAttendanceStatus, type StaffEmploymentStatus,
    type StaffJobRole, type StaffMember, type StaffOnboardingDraftData, type StaffRole, type StaffRoleAssignment,
    type StaffUpdateInput,
} from './staffService'
import './staff.css'

type View = 'overview' | 'list' | 'drafts' | 'create' | 'roles' | 'reports' | 'attendance'
const roleLabel: Record<StaffRole | 'admin', string> = {
    admin: 'Administrator', manager: 'Manager', cashier: 'Cashier', employee: 'Employee',
}
const errorText = (error: unknown) => error instanceof Error ? error.message : 'The request could not be completed.'

function getStaffRoleIds(member: StaffMember) {
    const assignments = member.roles?.length ? member.roles : member.roleAssignments ?? []
    const activeRoleIds = [...new Set(assignments.filter((assignment) => assignment.status === 'active').map((assignment) => assignment.roleId))]
    return assignments.length ? activeRoleIds : [member.role]
}

function getStaffRoleName(roleId: string, roles: StaffJobRole[]) {
    const roleName = roles.find((role) => role.id === roleId)?.name
    if (roleName) return roleName
    return Object.prototype.hasOwnProperty.call(roleLabel, roleId) ? roleLabel[roleId as keyof typeof roleLabel] : roleId
}

function viewFromPath(path: string): View {
    if (path.endsWith('/attendance')) return 'attendance'
    if (path === '/admin/reports') return 'reports'
    if (path.endsWith('/list')) return 'list'
    if (path.endsWith('/drafts')) return 'drafts'
    if (path.endsWith('/create')) return 'create'
    if (path.endsWith('/roles')) return 'roles'
    if (path.endsWith('/reports')) return 'reports'
    return 'overview'
}

export function StaffManagementPage({ user, onLogout }: { user: AuthUser; onLogout: () => void }) {
    const location = useLocation()
    const navigate = useNavigate()
    const view = viewFromPath(location.pathname)
    const [staff, setStaff] = useState<StaffMember[]>([])
    const [roles, setRoles] = useState<StaffJobRole[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [notice, setNotice] = useState('')
    const [drafts, setDrafts] = useState<StaffOnboardingDraft[]>([])
    const [draftsLoading, setDraftsLoading] = useState(user.role === 'admin')
    const [draftsError, setDraftsError] = useState('')
    const resumeDraft = (location.state as { resumeDraft?: StaffOnboardingDraft } | null)?.resumeDraft

    const refreshDrafts = useCallback(async () => {
        setDraftsLoading(true)
        setDraftsError('')
        try {
            setDrafts(await getStaffOnboardingDrafts())
        } catch (loadError: unknown) {
            setDraftsError(errorText(loadError))
        } finally {
            setDraftsLoading(false)
        }
    }, [])

    const consumeResumeDraft = useCallback(() => {
        navigate(routes.staffCreate, { replace: true, state: null })
    }, [navigate])

    async function load() {
        if (view === 'attendance') return
        setLoading(true)
        setError('')
        try {
            const [staffResponse, roleResponse] = await Promise.all([getStaff(), getStaffRoles()])
            setStaff(staffResponse.data ?? [])
            setRoles(roleResponse.data ?? [])
        } catch (loadError) {
            setError(errorText(loadError))
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        let active = true
        if (view !== 'attendance') {
            Promise.all([getStaff(), getStaffRoles()])
                .then(([staffResponse, roleResponse]) => {
                    if (!active) return
                    setStaff(staffResponse.data ?? [])
                    setRoles(roleResponse.data ?? [])
                })
                .catch((loadError: unknown) => {
                    if (active) setError(errorText(loadError))
                })
                .finally(() => {
                    if (active) setLoading(false)
                })
        }
        if (user.role === 'admin') {
            getStaffOnboardingDrafts()
                .then((savedDrafts) => {
                    if (!active) return
                    setDrafts(savedDrafts)
                    setDraftsError('')
                })
                .catch((loadError: unknown) => {
                    if (active) setDraftsError(errorText(loadError))
                })
                .finally(() => {
                    if (active) setDraftsLoading(false)
                })
        }
        return () => { active = false }
    }, [view, refreshDrafts, user.role])

    const adminTabs = [
        { label: 'Staff overview', path: routes.staffManagement, icon: UsersRound },
        { label: 'All staff', path: routes.staffList, icon: UserRound },
        { label: 'Drafts', path: routes.staffDrafts, icon: Save },
        { label: 'Staff roles', path: routes.staffRoles, icon: BriefcaseBusiness },
        { label: 'Reports', path: routes.staffReports, icon: Download },
        { label: 'Attendance', path: routes.staffAttendance, icon: CalendarDays },
    ]
    const tabs = user.role === 'admin'
        ? adminTabs
        : [{ label: 'Attendance', path: routes.staffAttendance, icon: CalendarDays }]
    const go = (path: string, state?: { resumeDraft: StaffOnboardingDraft }) => navigate(path, state ? { state } : undefined)

    return (
        <AdminLayout user={user} roleLabel={user.role === 'admin' ? 'Administrator' : 'Branch manager'} sectionTitle="Staff management" onLogout={onLogout}>
            <main className="staff-page">
                <header className="staff-heading">
                    <div><p className="eyebrow">PEOPLE &amp; OPERATIONS</p><h1>{title(view)}</h1><p>{description(view)}</p></div>
                    {user.role === 'admin' && view !== 'create' && view !== 'attendance' && <Button variant="contained" startIcon={<Plus size={17} />} onClick={() => go(routes.staffCreate)}>Add staff</Button>}
                </header>
                <nav className="staff-view-tabs" aria-label="Staff management sections">
                    {tabs.map(({ label, path, icon: TabIcon }) => (
                        <button type="button" key={path} className={location.pathname === path ? 'active' : ''} aria-current={location.pathname === path ? 'page' : undefined} onClick={() => go(path)}>
                            <span className="staff-tab-icon" aria-hidden="true"><TabIcon size={16} /></span>
                            <span>{label}</span>
                            {path === routes.staffDrafts && !draftsLoading && !draftsError && (
                                <span className="staff-tab-count" aria-label={`${drafts.length} saved drafts`}>{drafts.length}</span>
                            )}
                        </button>
                    ))}
                </nav>
                {error && <AutoDismissMessage message={error} onDismiss={() => setError('')}><Alert severity="error" sx={{ mb: 2 }}>{error}</Alert></AutoDismissMessage>}
                {notice && <AutoDismissMessage message={notice} onDismiss={() => setNotice('')}><Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert></AutoDismissMessage>}
                {loading && view !== 'attendance' ? (
                    <ApiLoadingIndicator label="Loading staff…" compact />
                ) : (
                    <>
                        {view === 'overview' && <Overview staff={staff} drafts={drafts} draftsLoading={draftsLoading} draftsError={draftsError} go={go} />}
                        {view === 'list' && <StaffList staff={staff} roles={roles} reload={load} setNotice={setNotice} setError={setError} />}
                        {view === 'drafts' && <DraftsView drafts={drafts} loading={draftsLoading} error={draftsError} refresh={refreshDrafts} go={go} />}
                        {view === 'create' && <Onboarding roles={roles} savedDraft={resumeDraft} onResumeConsumed={consumeResumeDraft} onClose={() => go(routes.staffList)} onCreated={(member) => { setNotice(`${member.firstName} ${member.lastName} onboarded successfully.`); void load(); go(routes.staffList) }} setError={setError} />}
                        {view === 'roles' && <RolesView roles={roles} staff={staff} />}
                        {view === 'reports' && <ReportsView staff={staff} setError={setError} />}
                        {view === 'attendance' && <AttendanceView setError={setError} setNotice={setNotice} />}
                    </>
                )}
            </main>
        </AdminLayout>
    )
}

function StaffList({ staff, roles, reload, setNotice, setError }: {
    staff: StaffMember[]; roles: StaffJobRole[]; reload: () => Promise<void>;
    setNotice: (value: string) => void; setError: (value: string) => void
}) {
    const activeBranchId = getActiveBranchId()
    const [search, setSearch] = useState('')
    const [role, setRole] = useState('all')
    const [status, setStatus] = useState('all')
    const [page, setPage] = useState(0)
    const [rows, setRows] = useState(10)
    const [edit, setEdit] = useState<StaffMember | null>(null)
    const [assign, setAssign] = useState<StaffMember | null>(null)
    const [confirm, setConfirm] = useState<StaffMember | null>(null)
    const [profile, setProfile] = useState<StaffMember | null>(null)
    const filtered = useMemo(() => staff.filter((member) => {
        const query = search.toLowerCase()
        const matches = !query || [member.firstName, member.lastName, member.email, member.phoneNumber, member.profile?.employeeId].some((value) => value?.toLowerCase().includes(query))
        return matches && (role === 'all' || getStaffRoleIds(member).includes(role)) && (status === 'all' || (status === 'inactive' ? !member.isActive : member.profile?.employmentStatus === status))
    }), [staff, search, role, status])

    async function deactivate(member: StaffMember) {
        setConfirm(null)
        try { await deactivateStaff(member.id); setNotice(`${member.firstName} ${member.lastName} deactivated.`); await reload() }
        catch (error) { setError(errorText(error)) }
    }

    function exportCsv() {
        const data = [['Employee ID', 'Name', 'Phone', 'Email', 'Branch', 'Role', 'Department', 'Status'],
        ...filtered.map((member) => [member.profile?.employeeId || '', `${member.firstName} ${member.lastName}`, member.phoneNumber || '', member.email || '', member.branchName || '', getStaffRoleIds(member).map((roleId) => getStaffRoleName(roleId, roles)).join(', '), member.profile?.employmentStatus || 'active'])]
        downloadCsv(data, 'staff-directory.csv')
    }

    return (
        <Card className="staff-table-card"><CardContent>
            <div className="staff-toolbar-mui">
                <TextField size="small" label="Search staff" value={search} onChange={(event) => setSearch(event.target.value)} />
                <AppSelect size="small" label="Role" value={role} onChange={(event) => setRole(event.target.value)} options={[
                    { value: 'all', label: 'All roles' },
                    { value: 'admin', label: 'Administrator' },
                    { value: 'manager', label: 'Manager' },
                    { value: 'cashier', label: 'Cashier' },
                    { value: 'employee', label: 'Employee' },
                ]} />
                <AppSelect size="small" label="Status" value={status} onChange={(event) => setStatus(event.target.value)} options={[
                    { value: 'all', label: 'All statuses' },
                    { value: 'active', label: 'Active' },
                    { value: 'on_leave', label: 'On leave' },
                    { value: 'inactive', label: 'Inactive' },
                ]} />
                <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportCsv}>Export CSV</Button>
            </div>
            <Table size="small" className="staff-table-mui"><TableHead><TableRow><TableCell>Staff member</TableCell><TableCell>Employee ID</TableCell><TableCell>Phone</TableCell><TableCell>Branch</TableCell><TableCell>Role</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
                <TableBody>{filtered.slice(page * rows, page * rows + rows).map((member) => {
                    const assignedRoleIds = getStaffRoleIds(member)
                    const canManageMember = member.role !== 'admin' && member.branchId === activeBranchId
                    return <TableRow key={member.id} hover>
                        <TableCell><div className="staff-person"><Avatar>{member.firstName[0]}{member.lastName[0]}</Avatar><div><strong>{member.firstName} {member.lastName}</strong><span>{member.email || 'No email'}</span></div></div></TableCell>
                        <TableCell>{member.profile?.employeeId || '—'}</TableCell><TableCell>{member.phoneNumber || '—'}</TableCell><TableCell>{member.branchName || '—'}</TableCell>
                        <TableCell>
                            <div className="staff-role-chips">
                                {assignedRoleIds.map((roleId) => <Chip key={roleId} size="small" label={getStaffRoleName(roleId, roles)} />)}
                            </div>
                        </TableCell>
                        <TableCell><Chip size="small" color={!member.isActive ? 'default' : member.profile?.employmentStatus === 'on_leave' ? 'warning' : 'success'} label={!member.isActive ? 'Inactive' : member.profile?.employmentStatus === 'on_leave' ? 'On leave' : 'Active'} /></TableCell>
                        <TableCell align="right">
                            <div className="staff-row-actions">
                                <AppTooltip title={`View profile for ${member.firstName} ${member.lastName}`}>
                                    <button className="staff-icon-action" type="button" aria-label={`View profile for ${member.firstName} ${member.lastName}`} onClick={() => setProfile(member)}><Eye size={14} /></button>
                                </AppTooltip>
                                {canManageMember && <>
                                    <AppTooltip title={`Edit ${member.firstName} ${member.lastName}`}>
                                        <button className="staff-icon-action" type="button" aria-label={`Edit ${member.firstName} ${member.lastName}`} onClick={() => setEdit(member)}><Icon name="edit" size={14} /></button>
                                    </AppTooltip>
                                    <AppTooltip title={`Manage roles for ${member.firstName} ${member.lastName}`}>
                                        <button className="staff-icon-action" type="button" aria-label={`Manage roles for ${member.firstName} ${member.lastName}`} onClick={() => setAssign(member)}><ShieldCheck size={14} /></button>
                                    </AppTooltip>
                                    {member.isActive && <AppTooltip title={`Deactivate ${member.firstName} ${member.lastName}`}>
                                        <button className="staff-icon-action staff-icon-action-danger" type="button" aria-label={`Deactivate ${member.firstName} ${member.lastName}`} onClick={() => setConfirm(member)}><Icon name="deactivate" size={14} /></button>
                                    </AppTooltip>}
                                </>}
                            </div>
                        </TableCell>
                    </TableRow>
                })}</TableBody>
            </Table>
            <TablePagination component="div" count={filtered.length} page={page} rowsPerPage={rows} onPageChange={(_, next) => setPage(next)} onRowsPerPageChange={(event) => { setRows(Number(event.target.value)); setPage(0) }} />
            {edit && <EditDialog member={edit} onClose={() => setEdit(null)} reload={reload} setNotice={setNotice} setError={setError} />}
            {assign && <AssignmentDialog member={assign} roles={roles} onClose={() => setAssign(null)} reload={reload} setNotice={setNotice} setError={setError} />}
            {confirm && <ConfirmDialog title="Deactivate staff?" message={`Deactivate ${confirm.firstName} ${confirm.lastName}?`} confirmLabel="Deactivate" icon="deactivate" onCancel={() => setConfirm(null)} onConfirm={() => void deactivate(confirm)} />}
            {profile && <StaffProfileDialog member={profile} onClose={() => setProfile(null)} />}
        </CardContent></Card>
    )
}

function StaffProfileDialog({ member, onClose }: { member: StaffMember; onClose: () => void }) {
    const profile = member.profile
    const [newPassword, setNewPassword] = useState('')
    const [passwordVisible, setPasswordVisible] = useState(false)
    const [passwordSaving, setPasswordSaving] = useState(false)
    const [passwordError, setPasswordError] = useState('')
    const [passwordNotice, setPasswordNotice] = useState('')
    const rows: Array<[string, string]> = [
        ['Employee ID', profile?.employeeId || '—'],
        ['Branch', member.branchName || '—'],
        ['Role', roleLabel[member.role]],
        ['Status', profile?.employmentStatus || member.status],
        ['Phone', member.phoneNumber || '—'],
        ['Alternate phone', profile?.alternatePhone || '—'],
        ['Email', member.email || '—'],
        ['Joining date', profile?.joiningDate || '—'],
        ['Employment type', profile?.employmentType || '—'],
        ['Gender', profile?.gender || '—'],
        ['Date of birth', profile?.dateOfBirth || '—'],
        ['Address', profile?.address || '—'],
        ['Department', profile?.department || '—'],
        ['Designation', profile?.designation || '—'],
        ['Salary', profile?.salary == null ? '—' : String(profile.salary)],
    ]

    async function changePassword(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setPasswordError('')
        setPasswordNotice('')
        if (newPassword.length < 8) {
            setPasswordError('Use at least 8 characters for the new password.')
            return
        }
        if (new TextEncoder().encode(newPassword).length > 72) {
            setPasswordError('The new password must not exceed 72 UTF-8 bytes.')
            return
        }
        setPasswordSaving(true)
        try {
            await updateStaffPassword(member.id, newPassword)
            setPasswordNotice('Password updated. The new value remains available here until you close this profile.')
        } catch (error: unknown) {
            setPasswordError(errorText(error))
        } finally {
            setPasswordSaving(false)
        }
    }

    return (
        <Dialog open fullWidth maxWidth="md" className="sfh-form-dialog" onClose={onClose}>
            <DialogTitle>Employee profile</DialogTitle>
            <DialogContent>
                <div className="staff-dialog-grid">
                    <div className="staff-profile-summary">
                        <Avatar>{member.firstName[0]}{member.lastName[0]}</Avatar>
                        <div><strong>{member.firstName} {member.lastName}</strong><span>{member.email || member.phoneNumber || 'No contact information'}</span></div>
                    </div>
                    {rows.map(([label, value]) => (
                        <div className="staff-profile-field" key={label}>
                            <span>{label}</span>
                            <strong>{value}</strong>
                        </div>
                    ))}
                </div>
                {member.role !== 'admin' && (
                    <>
                        <Alert severity="info" sx={{ mt: 2 }}>
                            The current password cannot be viewed because it is stored as a one-way hash. Set a new password below; you can reveal the new value here until you close the profile.
                        </Alert>
                        <form className="staff-password-form" onSubmit={(event) => void changePassword(event)}>
                            <div className="staff-password-input-row">
                                <TextField
                                    label="New password"
                                    type={passwordVisible ? 'text' : 'password'}
                                    value={newPassword}
                                    onChange={(event) => setNewPassword(event.target.value)}
                                    fullWidth
                                    required
                                    disabled={passwordSaving}
                                    slotProps={{
                                        htmlInput: {
                                            minLength: 8,
                                            maxLength: 72,
                                            autoComplete: 'new-password',
                                        },
                                    }}
                                />
                                <IconButton
                                    type="button"
                                    aria-label={passwordVisible ? 'Hide new password' : 'Show new password'}
                                    title={passwordVisible ? 'Hide new password' : 'Show new password'}
                                    disabled={!newPassword || passwordSaving}
                                    onClick={() => setPasswordVisible((visible) => !visible)}
                                >
                                    {passwordVisible ? <EyeOff size={18} /> : <Eye size={18} />}
                                </IconButton>
                            </div>
                            {passwordError && <Alert severity="error">{passwordError}</Alert>}
                            {passwordNotice && <Alert severity="success">{passwordNotice}</Alert>}
                            <Button type="submit" variant="contained" disabled={passwordSaving || !newPassword}>
                                {passwordSaving ? 'Updating password…' : 'Update password'}
                            </Button>
                        </form>
                    </>
                )}
            </DialogContent>
            <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
        </Dialog>
    )
}

function title(view: View) {
    return { overview: 'Staff overview', list: 'All staff', drafts: 'Saved drafts', create: 'Add staff', roles: 'Staff roles', reports: 'Staff reports', attendance: 'Staff attendance' }[view]
}
function description(view: View) {
    return { overview: 'Review staff profiles, roles, employment status, and onboarding drafts.', list: 'Search, filter, edit, and manage employee profiles.', drafts: 'Continue an employee onboarding draft or check when it will expire.', create: 'Complete guided onboarding and configure job roles.', roles: 'Manage job roles and assigned staff.', reports: 'Review weekly and monthly staff attendance reports.', attendance: 'Record and review daily attendance for this branch.' }[view]
}

function Overview({ staff, drafts, draftsLoading, draftsError, go }: {
    staff: StaffMember[]; drafts: StaffOnboardingDraft[]; draftsLoading: boolean; draftsError: string;
    go: (path: string) => void
}) {
    const { formatDateFromTimestamp } = useDateTimeFormat()
    const active = staff.filter((member) => member.isActive && (!member.profile?.employmentStatus || member.profile.employmentStatus === 'active')).length
    const leave = staff.filter((member) => member.isActive && member.profile?.employmentStatus === 'on_leave').length
    const inactive = staff.length - active - leave
    const activeRate = staff.length ? Math.round((active / staff.length) * 100) : 0
    const cards = [
        ['Total staff', staff.length, UsersRound, 'gold'],
        ['Active staff', active, CircleCheck, 'green'],
        ['On leave', leave, CalendarDays, 'orange'],
        ['Inactive', inactive, UserRound, 'blue'],
    ] as const
    const recent = [...staff].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
    const roleCounts = staff.reduce<Record<string, number>>((counts, member) => {
        getStaffRoleIds(member).forEach((roleId) => { counts[roleId] = (counts[roleId] ?? 0) + 1 })
        return counts
    }, {})
    const roles = Object.entries(roleCounts).sort((a, b) => b[1] - a[1])

    return (
        <>
            <section className="staff-overview-banner">
                <div className="staff-overview-banner-copy">
                    <span><BriefcaseBusiness size={15} /> PEOPLE OVERVIEW</span>
                    <h2>Your team, at a glance</h2>
                    <p>Track team capacity, employment status, and the people behind your operation.</p>
                </div>
                <div className="staff-overview-banner-status">
                    <div className="staff-overview-banner-status-copy">
                        <span>Active team members</span>
                        <strong>{activeRate}%</strong>
                    </div>
                    <div className="staff-overview-progress" role="progressbar" aria-label="Active team members" aria-valuenow={activeRate} aria-valuemin={0} aria-valuemax={100}>
                        <span style={{ width: `${activeRate}%` }} />
                    </div>
                    <span>{active} of {staff.length} team members currently active</span>
                </div>
                <Button className="staff-overview-banner-link" endIcon={<ArrowRight size={16} />} onClick={() => go(routes.staffList)}>
                    View team roster
                </Button>
            </section>
            <section className="staff-metrics-grid">
                {cards.map(([label, value, Icon, tone]) => (
                    <Card className={`staff-metric-card staff-metric-card-${tone}`} key={label}>
                        <CardContent>
                            <span className={`staff-metric-icon staff-metric-icon-${tone}`} aria-hidden="true"><Icon size={20} /></span>
                            <div className="staff-metric-copy"><span>{label}</span><strong>{value}</strong></div>
                        </CardContent>
                    </Card>
                ))}
            </section>
            <section className="staff-overview-grid">
                <Card className="staff-overview-card staff-role-overview"><CardContent>
                    <div className="staff-card-heading">
                        <div><p>TEAM COMPOSITION</p><h2>Staff by role</h2></div>
                        <Button size="small" onClick={() => go(routes.staffRoles)}>Manage roles</Button>
                    </div>
                    <p className="staff-overview-card-intro">How your current team is distributed across roles.</p>
                    {roles.length === 0 ? <div className="staff-empty-state"><UsersRound size={28} /><strong>No role data yet</strong><span>Staff role distribution will appear here.</span></div> : (
                        <div className="staff-role-breakdown">
                            {roles.slice(0, 6).map(([roleId, count], index) => {
                                const percentage = staff.length ? Math.round((count / staff.length) * 100) : 0
                                const label = Object.prototype.hasOwnProperty.call(roleLabel, roleId)
                                    ? roleLabel[roleId as keyof typeof roleLabel]
                                    : roleId.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
                                return (
                                    <div className="staff-role-breakdown-row" key={roleId}>
                                        <div className="staff-role-breakdown-label"><span className={`staff-role-dot staff-role-dot-${index % 4}`} /><strong>{label}</strong><span>{count} {count === 1 ? 'member' : 'members'}</span><b>{percentage}%</b></div>
                                        <div className="staff-role-breakdown-track" aria-hidden="true"><span className={`staff-role-breakdown-fill staff-role-breakdown-fill-${index % 4}`} style={{ width: `${percentage}%` }} /></div>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </CardContent></Card>
                <Card className="staff-overview-card staff-recent-overview"><CardContent>
                    <div className="staff-card-heading">
                        <div><p>RECENT ADDITIONS</p><h2>Recently onboarded</h2></div>
                        <Button size="small" onClick={() => go(routes.staffList)}>View all</Button>
                    </div>
                    <p className="staff-overview-card-intro">The latest people to join your team.</p>
                    {recent.length === 0 ? <div className="staff-empty-state"><UsersRound size={28} /><strong>No staff profiles</strong><span>Add your first team member to get started.</span></div> : recent.map((member) => {
                        const employmentStatus = member.profile?.employmentStatus
                        const status = !member.isActive || employmentStatus === 'inactive'
                            ? 'Inactive'
                            : employmentStatus === 'on_leave' ? 'On leave' : 'Active'
                        const dateLabel = member.createdAt
                            ? `Added ${formatDateFromTimestamp(member.createdAt)}`
                            : 'Recently added'
                        return (
                            <div className="staff-recent-row" key={member.id}>
                                <Avatar>{member.firstName[0]}{member.lastName[0]}</Avatar>
                                <div><strong>{member.firstName} {member.lastName}</strong><span>{member.profile?.employeeId || roleLabel[member.role]} · {dateLabel}</span></div>
                                <Chip size="small" color={status === 'Active' ? 'success' : status === 'On leave' ? 'warning' : 'default'} label={status} />
                            </div>
                        )
                    })}
                </CardContent></Card>
                <Card className="staff-overview-card staff-drafts-overview"><CardContent>
                    <div className="staff-card-heading">
                        <div><p>ONBOARDING IN PROGRESS</p><h2>Saved drafts</h2></div>
                        <Chip size="small" label={draftsLoading ? 'Loading' : `${drafts.length} saved`} />
                    </div>
                    <p className="staff-overview-card-intro">Continue unfinished employee onboarding. Drafts are removed 60 days after their last save.</p>
                    {draftsError ? <Alert severity="error">{draftsError}</Alert> : draftsLoading ? (
                        <ApiLoadingIndicator label="Loading saved drafts…" compact />
                    ) : drafts.length === 0 ? (
                        <div className="staff-empty-state"><Save size={24} /><strong>No saved drafts</strong><span>Drafts you save during onboarding will appear here.</span></div>
                    ) : (
                        <div className="staff-draft-preview-list">
                            {drafts.slice(0, 3).map((draft) => (
                                <div className="staff-draft-preview" key={draft.id}>
                                    <strong>{[draft.draft.form.firstName, draft.draft.form.lastName].filter(Boolean).join(' ') || 'New staff profile'}</strong>
                                    <span>Last saved {formatDateFromTimestamp(draft.updatedAt)}</span>
                                </div>
                            ))}
                        </div>
                    )}
                    <Button size="small" endIcon={<ArrowRight size={15} />} onClick={() => go(routes.staffDrafts)}>View drafts</Button>
                </CardContent></Card>
            </section>
        </>
    )
}

function DraftsView({ drafts, loading, error, refresh, go }: {
    drafts: StaffOnboardingDraft[]; loading: boolean; error: string;
    refresh: () => Promise<void>;
    go: (path: string, state?: { resumeDraft: StaffOnboardingDraft }) => void
}) {
    const { formatDateFromTimestamp } = useDateTimeFormat()
    const retentionMs = 60 * 24 * 60 * 60 * 1000

    return (
        <Card className="staff-table-card"><CardContent>
            <div className="staff-drafts-heading">
                <div>
                    <h2>Employee onboarding drafts</h2>
                    <p>Drafts are automatically deleted 60 days after their most recent save.</p>
                </div>
                <Button variant="outlined" onClick={() => void refresh()}>Refresh</Button>
            </div>
            {error ? <Alert severity="error">{error}</Alert> : loading ? (
                <ApiLoadingIndicator label="Loading saved drafts…" compact />
            ) : drafts.length === 0 ? (
                <Alert severity="info">There are no saved onboarding drafts.</Alert>
            ) : (
                <Table size="small" className="staff-table-mui">
                    <TableHead><TableRow><TableCell>Employee</TableCell><TableCell>Last saved</TableCell><TableCell>Expires</TableCell><TableCell>Progress</TableCell><TableCell align="right">Action</TableCell></TableRow></TableHead>
                    <TableBody>{drafts.map((draft) => {
                        const name = [draft.draft.form.firstName, draft.draft.form.lastName].filter(Boolean).join(' ') || 'New staff profile'
                        const expiry = new Date(new Date(draft.updatedAt).getTime() + retentionMs)
                        const expiryLabel = Number.isNaN(expiry.getTime()) ? '—' : formatDateFromTimestamp(expiry.toISOString())
                        return (
                            <TableRow key={draft.id} hover>
                                <TableCell><strong>{name}</strong></TableCell>
                                <TableCell>{formatDateFromTimestamp(draft.updatedAt)}</TableCell>
                                <TableCell>{expiryLabel}</TableCell>
                                <TableCell>Step {Math.min(draft.draft.step + 1, 5)} of 5</TableCell>
                                <TableCell align="right">
                                    <Button size="small" variant="contained" endIcon={<ArrowRight size={15} />} onClick={() => go(routes.staffCreate, { resumeDraft: draft })}>Continue</Button>
                                </TableCell>
                            </TableRow>
                        )
                    })}</TableBody>
                </Table>
            )}
        </CardContent></Card>
    )
}

function downloadCsv(rows: (string | number)[][], filename: string) {
    const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.click()
    URL.revokeObjectURL(url)
}

function EditDialog({ member, onClose, reload, setNotice, setError }: {
    member: StaffMember; onClose: () => void; reload: () => Promise<void>;
    setNotice: (value: string) => void; setError: (value: string) => void
}) {
    const [form, setForm] = useState({
        firstName: member.firstName, lastName: member.lastName, role: member.role === 'admin' ? 'employee' : member.role,
        joiningDate: member.profile?.joiningDate ?? '', employmentStatus: member.profile?.employmentStatus ?? 'active',
    })
    async function submit(event: FormEvent) {
        event.preventDefault()
        try {
            const input: StaffUpdateInput = {
                firstName: form.firstName, lastName: form.lastName, role: form.role,
                joiningDate: form.joiningDate || undefined, employmentStatus: form.employmentStatus as StaffEmploymentStatus
            }
            await updateStaff(member.id, input)
            setNotice('Staff details updated.')
            onClose()
            await reload()
        } catch (error) { setError(errorText(error)) }
    }
    return (
        <Dialog open fullWidth maxWidth="sm" className="sfh-form-dialog" onClose={onClose}><DialogTitle>Edit staff profile</DialogTitle>
            <form className="sfh-dialog-form" onSubmit={(event) => void submit(event)}><DialogContent className="staff-dialog-grid">
                <TextField label="First name" value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} required />
                <TextField label="Last name" value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} required />
                <AppSelect label="Role" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as StaffRole })} options={[
                    { value: 'manager', label: 'Manager' },
                    { value: 'cashier', label: 'Cashier' },
                    { value: 'employee', label: 'Employee' },
                ]} />
                <AppSelect label="Status" value={form.employmentStatus} onChange={(event) => setForm({ ...form, employmentStatus: event.target.value as StaffEmploymentStatus })} options={[
                    { value: 'active', label: 'Active' },
                    { value: 'on_leave', label: 'On leave' },
                    { value: 'inactive', label: 'Inactive' },
                ]} />
                <AppDatePicker label="Joining date" value={form.joiningDate} onChange={(value) => setForm({ ...form, joiningDate: value })} />
            </DialogContent><DialogActions><Button variant="outlined" onClick={onClose}>Cancel</Button><Button variant="contained" type="submit">Save</Button></DialogActions></form>
        </Dialog>
    )
}

function AssignmentDialog({ member, roles, onClose, reload, setNotice, setError }: {
    member: StaffMember; roles: StaffJobRole[]; onClose: () => void; reload: () => Promise<void>;
    setNotice: (value: string) => void; setError: (value: string) => void
}) {
    const { getTodayDateKey } = useDateTimeFormat()
    const [assignments, setAssignments] = useState<StaffRoleAssignment[]>([])
    const [roleId, setRoleId] = useState('')
    const [loading, setLoading] = useState(true)
    useEffect(() => { getStaffRoleAssignments(member.id).then((response) => setAssignments(response.data ?? [])).catch((error) => setError(errorText(error))).finally(() => setLoading(false)) }, [member.id, setError])
    async function add() {
        if (!roleId) return setError('Select a role.')
        if (assignments.some((item) => item.roleId === roleId && item.status === 'active')) return setError('This role is already assigned.')
        try { await assignStaffRole(member.id, { roleId, effectiveFrom: getTodayDateKey() }); const response = await getStaffRoleAssignments(member.id); setAssignments(response.data ?? []); setNotice('Role assigned.'); await reload() } catch (error) { setError(errorText(error)) }
    }
    async function remove(assignment: StaffRoleAssignment) {
        try { await removeStaffRole(member.id, assignment.id); const response = await getStaffRoleAssignments(member.id); setAssignments(response.data ?? []); setNotice('Role removed.'); await reload() } catch (error) { setError(errorText(error)) }
    }
    return (
        <Dialog open fullWidth maxWidth="md" className="sfh-form-dialog" onClose={onClose}
            slotProps={{
                paper: {
                    sx: {
                        width: 'min(720px, calc(100vw - 32px))',
                        maxWidth: '720px',
                        '@media (max-width: 640px)': {
                            width: 'calc(100vw - 16px)',
                            maxHeight: 'calc(100vh - 16px)',
                        },
                    },
                },
            }}>
            <DialogTitle>Assigned roles — {member.firstName} {member.lastName}</DialogTitle>
            <DialogContent>
                <div className="role-assignment-form">
                    <AppSelect value={roleId} onChange={(event) => setRoleId(event.target.value)} displayEmpty options={[
                        { value: '', label: 'Select a role', disabled: true },
                        ...roles.map((role) => ({ value: role.id, label: role.name })),
                    ]} />
                    <AppDatePicker label="Effective from" value={getTodayDateKey()} disabled />
                    <Button variant="contained" onClick={() => void add()}><Plus size={16} /> Add</Button>
                </div>
                {loading ? (
                    <ApiLoadingIndicator label="Loading role assignments…" compact />
                ) : (
                    <Table size="small" className="role-assignment-table">
                        <TableHead>
                            <TableRow>
                                <TableCell>Role</TableCell>
                                <TableCell>Status</TableCell>
                                <TableCell align="right">Action</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {assignments.map((item) => (
                                <TableRow key={item.id}>
                                    <TableCell>{roles.find((role) => role.id === item.roleId)?.name || item.roleId}</TableCell>
                                    <TableCell>
                                        <span className={`role-assignment-status role-assignment-status-${item.status}`}>
                                            {item.status === 'active' ? 'Active' : 'Inactive'}
                                        </span>
                                    </TableCell>
                                    <TableCell align="right">
                                        <AppTooltip title={`Remove ${roles.find((role) => role.id === item.roleId)?.name || item.roleId} role`}>
                                            <button
                                                className="role-assignment-remove"
                                                type="button"
                                                aria-label={`Remove ${roles.find((role) => role.id === item.roleId)?.name || item.roleId} role`}
                                                onClick={() => void remove(item)}
                                            >
                                                <Icon name="delete" size={14} />
                                            </button>
                                        </AppTooltip>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </DialogContent><DialogActions><Button onClick={onClose}>Close</Button></DialogActions></Dialog>
    )
}

function Onboarding({ roles, savedDraft, onResumeConsumed, onClose, onCreated, setError }: {
    roles: StaffJobRole[]; savedDraft?: StaffOnboardingDraft; onResumeConsumed: () => void;
    onClose: () => void; onCreated: (member: StaffMember) => void; setError: (value: string) => void
}) {
    const { getTodayDateKey } = useDateTimeFormat()
    const steps = [
        { title: 'Personal', description: 'Identity and contact', icon: UserRound },
        { title: 'Address', description: 'Home address', icon: MapPin },
        { title: 'Employment', description: 'Work details', icon: BriefcaseBusiness },
        { title: 'Roles', description: 'Assign responsibilities', icon: ShieldCheck },
        { title: 'Review', description: 'Confirm and submit', icon: CircleCheck },
    ]
    const emptyOnboardingForm = {
        firstName: '', lastName: '', gender: '', dob: '', email: '', phone: '', alternatePhone: '',
        employeeId: '', joiningDate: getTodayDateKey(), employmentType: 'full_time',
        status: 'active' as StaffEmploymentStatus,
        door: '', street: '', city: '', district: '', state: '', country: 'India', pin: '',
    }
    type OnboardingDraft = {
        form?: Partial<typeof emptyOnboardingForm> & { password?: string }
        selected?: Record<string, number | ''>
        step?: number
        highestStep?: number
        branchId?: string
    }
    const readDraft = (): OnboardingDraft => {
        try {
            const draft = localStorage.getItem('sfh-staff-onboarding-draft')
            if (!draft) return {}
            const parsed = JSON.parse(draft) as OnboardingDraft
            if (parsed.form && 'password' in parsed.form) {
                const safeForm = { ...parsed.form }
                delete safeForm.password
                const sanitizedDraft = { ...parsed, form: safeForm }
                localStorage.setItem('sfh-staff-onboarding-draft', JSON.stringify(sanitizedDraft))
                return sanitizedDraft
            }
            return parsed
        } catch {
            localStorage.removeItem('sfh-staff-onboarding-draft')
            return {}
        }
    }
    const [initialDraft] = useState<OnboardingDraft>(() => savedDraft?.draft ?? readDraft())
    const [branches, setBranches] = useState<Branch[]>([])
    const [branchId, setBranchId] = useState(initialDraft.branchId || getActiveBranchId() || '')
    const [branchesLoading, setBranchesLoading] = useState(true)
    const [branchError, setBranchError] = useState('')
    const [employeeIdError, setEmployeeIdError] = useState('')
    const restoreStep = (value: number | undefined) => (
        typeof value === 'number' && Number.isInteger(value) && value >= 0
            ? Math.min(value, steps.length - 1)
            : 0
    )
    const initialStep = restoreStep(initialDraft.step)
    const [step, setStep] = useState(initialStep)
    const [highestStep, setHighestStep] = useState(Math.max(initialStep, restoreStep(initialDraft.highestStep)))
    const [saving, setSaving] = useState(false)
    const [savingDraft, setSavingDraft] = useState(false)
    const [draftId, setDraftId] = useState<string | undefined>(() => savedDraft?.id)
    const [drafts, setDrafts] = useState<StaffOnboardingDraft[]>([])
    const [draftsOpen, setDraftsOpen] = useState(false)
    const [draftsLoading, setDraftsLoading] = useState(false)
    const [draftsError, setDraftsError] = useState('')
    const [success, setSuccess] = useState(false)
    const [createdStaff, setCreatedStaff] = useState<StaffMember | null>(null)
    const [temporaryPassword, setTemporaryPassword] = useState('')
    const [validationMessage, setValidationMessage] = useState('')
    const [draftMessage, setDraftMessage] = useState<{ text: string; severity: 'success' | 'error' } | null>(() =>
        savedDraft ? { text: 'Draft opened. Continue where you left off.', severity: 'success' } : null,
    )
    const [form, setForm] = useState<typeof emptyOnboardingForm>(() => {
        const savedForm = { ...initialDraft.form }
        delete savedForm.password
        return {
            ...emptyOnboardingForm,
            ...savedForm,
            employeeId: '',
            email: normalizeEmailInput(initialDraft.form?.email ?? ''),
            phone: normalizePhoneInput(initialDraft.form?.phone ?? ''),
            alternatePhone: normalizePhoneInput(initialDraft.form?.alternatePhone ?? ''),
            pin: (initialDraft.form?.pin ?? '').replace(/\D/g, ''),
        }
    })
    const [employeeIdLoading, setEmployeeIdLoading] = useState(true)
    const [employeeIdRefresh, setEmployeeIdRefresh] = useState(0)
    const [selected, setSelected] = useState<Record<string, number | ''>>(initialDraft.selected ?? {})
    const resumeDraftId = savedDraft?.id
    useEffect(() => {
        if (resumeDraftId) onResumeConsumed()
    }, [resumeDraftId, onResumeConsumed])

    useEffect(() => {
        let active = true
        getBranches()
            .then((response) => {
                if (!Array.isArray(response.data)) throw new Error('The server did not return a branch list.')
                if (!active) return
                setBranches(response.data)
                const preferredBranchId = initialDraft.branchId || getActiveBranchId()
                const branch = response.data.find((item) => item.id === preferredBranchId)
                    ?? response.data.find((item) => item.code === 'MAIN')
                    ?? response.data[0]
                setBranchId(branch?.id ?? '')
                setBranchError(branch ? '' : 'Create a branch before onboarding staff.')
            })
            .catch((loadError: unknown) => {
                if (active) setBranchError(errorText(loadError))
            })
            .finally(() => {
                if (active) setBranchesLoading(false)
            })
        return () => { active = false }
    }, [initialDraft.branchId])
    useEffect(() => {
        if (branchesLoading || !branchId) return
        let active = true
        getNextStaffEmployeeId(branchId)
            .then((response) => {
                const employeeId = response.data?.employeeId
                if (!employeeId) throw new Error('The server returned no next employee ID.')
                if (active) setForm((current) => ({ ...current, employeeId }))
            })
            .catch((loadError: unknown) => {
                if (active) setEmployeeIdError(errorText(loadError))
            })
            .finally(() => {
                if (active) setEmployeeIdLoading(false)
            })
        return () => { active = false }
    }, [branchId, branchesLoading, employeeIdRefresh])
    const roleOptions = useMemo(
        () => roles.filter((role) => ['manager', 'cashier', 'employee'].includes(role.id)),
        [roles],
    )
    const capitalizeFields = new Set<keyof typeof form>([
        'firstName', 'lastName', 'door', 'street', 'city', 'district', 'state', 'country',
    ])
    const setField = (field: keyof typeof form, value: string) => {
        const normalizedValue = field === 'email'
            ? normalizeEmailInput(value)
            : field === 'pin'
                ? value.replace(/\D/g, '')
            : field === 'phone' || field === 'alternatePhone'
                ? normalizePhoneInput(value)
                : capitalizeFields.has(field)
                    ? value.replace(/^(\s*[a-z])/i, (firstLetter) => firstLetter.toUpperCase())
                    : value
        setForm((current) => ({ ...current, [field]: normalizedValue }))
    }
    function validateStep(targetStep = step) {
        setValidationMessage('')
        if (targetStep === 0 && (!form.firstName.trim() || !form.lastName.trim())) {
            setValidationMessage('Enter the staff member’s first and last name.')
            return false
        }
        if (targetStep === 0 && !form.email.trim() && !form.phone.trim()) {
            setValidationMessage('Add an email address or phone number.')
            return false
        }
        if (targetStep === 0 && form.email && !isValidEmail(form.email)) {
            setValidationMessage('Enter a valid email address.')
            return false
        }
        if (targetStep === 0 && form.phone && !isValidPhoneNumber(form.phone)) {
            setValidationMessage('Enter a phone number with 7–15 digits.')
            return false
        }
        if (targetStep === 0 && form.alternatePhone && !isValidPhoneNumber(form.alternatePhone)) {
            setValidationMessage('Enter an alternate phone number with 7–15 digits.')
            return false
        }
        if (targetStep === 2 && !form.joiningDate) {
            setValidationMessage('Select a joining date.')
            return false
        }
        if (targetStep === 2 && !branchId) {
            setValidationMessage('Select a branch for this staff member.')
            return false
        }
        if (targetStep === 3 && Object.keys(selected).length === 0) {
            setValidationMessage('Select at least one role.')
            return false
        }
        return true
    }

    function continueStep() {
        if (!validateStep()) return
        const next = Math.min(step + 1, steps.length - 1)
        setHighestStep((current) => Math.max(current, next))
        setStep(next)
    }

    function clearLegacyBrowserDraft() {
        try {
            localStorage.removeItem('sfh-staff-onboarding-draft')
            return true
        } catch {
            return false
        }
    }

    async function saveDraft() {
        setSavingDraft(true)
        try {
            const draft: StaffOnboardingDraftData = { form, selected, step, highestStep, branchId }
            const savedDraft = await saveStaffOnboardingDraft(draft, draftId)
            setDraftId(savedDraft.id)
            const legacyDraftRemoved = clearLegacyBrowserDraft()
            setValidationMessage('')
            setError('')
            setDraftMessage({
                text: legacyDraftRemoved
                    ? 'Draft saved to your account.'
                    : 'Draft saved to your account, but the older browser copy could not be removed.',
                severity: legacyDraftRemoved ? 'success' : 'error',
            })
        } catch (saveError: unknown) {
            setDraftMessage({ text: `Could not save draft: ${errorText(saveError)}`, severity: 'error' })
        } finally {
            setSavingDraft(false)
        }
    }

    async function showSavedDrafts() {
        setDraftsOpen(true)
        setDraftsLoading(true)
        setDrafts([])
        setDraftsError('')
        try {
            const savedDrafts = await getStaffOnboardingDrafts()
            setDrafts(savedDrafts)
        } catch (loadError: unknown) {
            setDraftsError(`Could not load saved drafts: ${errorText(loadError)}`)
        } finally {
            setDraftsLoading(false)
        }
    }

    function resumeDraft(savedDraft: StaffOnboardingDraft) {
        const draft = savedDraft.draft
        const restoredStep = restoreStep(draft.step)
        setForm({
            ...emptyOnboardingForm,
            ...draft.form,
            employeeId: '',
            pin: draft.form.pin.replace(/\D/g, ''),
        })
        setSelected(draft.selected)
        setBranchId(draft.branchId)
        setStep(restoredStep)
        setHighestStep(Math.max(restoredStep, restoreStep(draft.highestStep)))
        setDraftId(savedDraft.id)
        setEmployeeIdLoading(Boolean(draft.branchId))
        setEmployeeIdError('')
        setEmployeeIdRefresh((current) => current + 1)
        setValidationMessage('')
        const legacyDraftRemoved = clearLegacyBrowserDraft()
        setDraftMessage({
            text: legacyDraftRemoved
                ? 'Draft opened. Continue where you left off.'
                : 'Draft opened, but an older browser copy could not be removed.',
            severity: legacyDraftRemoved ? 'success' : 'error',
        })
        setDraftsOpen(false)
    }

    async function submit() {
        for (let index = 0; index < 5; index += 1) {
            if (!validateStep(index)) {
                setStep(index)
                return
            }
        }
        setSaving(true)
        try {
            const primaryRole: StaffRole =
                selected.manager !== undefined ? 'manager'
                    : selected.cashier !== undefined ? 'cashier'
                        : 'employee'
            const response = await createStaff({
                firstName: form.firstName, lastName: form.lastName,
                email: normalizeEmailInput(form.email) || undefined,
                phoneNumber: normalizePhoneInput(form.phone) || undefined,
                employeeId: form.employeeId, role: primaryRole,
                joiningDate: form.joiningDate,
                employmentStatus: form.status, address: [form.door, form.street, form.city, form.district, form.state, form.country, form.pin].filter(Boolean).join(', '),
                gender: form.gender || undefined,
                dateOfBirth: form.dob || undefined,
                alternatePhone: normalizePhoneInput(form.alternatePhone) || undefined,
                employmentType: form.employmentType,
                roles: Object.keys(selected).map((roleId) => ({ roleId: roleId as StaffRole })),
            }, branchId)
            if (response.data) {
                const warnings: string[] = []
                if (draftId) {
                    try {
                        await deleteStaffOnboardingDraft(draftId)
                    } catch (deleteError: unknown) {
                        warnings.push(`the saved draft could not be removed (${errorText(deleteError)})`)
                    }
                }
                if (!clearLegacyBrowserDraft()) warnings.push('the older browser draft could not be removed')
                if (warnings.length) setError(`Staff was onboarded, but ${warnings.join('; ')}.`)
                setCreatedStaff(response.data.staff)
                setTemporaryPassword(response.data.temporaryPassword)
                setSuccess(true)
            }
        } catch (error) { setError(errorText(error)) } finally { setSaving(false) }
    }

    if (success) {
        return (
            <Dialog open fullWidth maxWidth="sm" onClose={onClose} aria-labelledby="staff-onboarding-success-title">
                <DialogContent>
                    <Card className="staff-wizard-card staff-success-card"><CardContent>
                        <div className="staff-success-icon"><Check size={34} /></div>
                        <p className="staff-success-kicker">ONBOARDING COMPLETE</p>
                        <h2 id="staff-onboarding-success-title">{form.firstName} {form.lastName} has been added</h2>
                        <p>Copy this automatically generated temporary password and share it securely. It will not be shown again.</p>
                        <TextField
                            label="Temporary password"
                            value={temporaryPassword}
                            fullWidth
                            slotProps={{ htmlInput: { readOnly: true } }}
                        />
                        <div className="staff-wizard-actions">
                            <Button
                                variant="outlined"
                                startIcon={<Copy size={16} />}
                                onClick={() => void (async () => {
                                    try {
                                        if (!navigator.clipboard) throw new Error('Clipboard access is unavailable.')
                                        await navigator.clipboard.writeText(temporaryPassword)
                                    } catch {
                                        setError('Could not copy the temporary password. Select and copy it manually.')
                                    }
                                })()}
                            >
                                Copy password
                            </Button>
                            <Button
                                variant="contained"
                                disabled={!createdStaff}
                                onClick={() => { if (createdStaff) onCreated(createdStaff) }}
                            >
                                Done
                            </Button>
                        </div>
                    </CardContent></Card>
                </DialogContent>
            </Dialog>
        )
    }

    return (
        <>
        <Dialog
            open
            fullWidth
            maxWidth="md"
            className="sfh-form-dialog staff-onboarding-dialog"
            onClose={onClose}
            aria-labelledby="staff-onboarding-title"
            slotProps={{
                paper: {
                    sx: {
                        width: 'min(1020px, calc(100vw - 32px))',
                        maxWidth: '1020px',
                        '@media (max-width: 640px)': {
                            width: 'calc(100vw - 16px)',
                            maxHeight: 'calc(100vh - 16px)',
                        },
                    },
                },
            }}
        >
            <DialogTitle id="staff-onboarding-title">
                <div className="staff-onboarding-title-copy">
                    <span>Staff onboarding</span>
                    <small>{form.firstName || form.lastName ? `${form.firstName} ${form.lastName}`.trim() : 'New employee profile'}</small>
                </div>
                <IconButton className="staff-onboarding-close" aria-label="Close staff onboarding" onClick={onClose} size="small">
                    <X size={18} />
                </IconButton>
            </DialogTitle>
            <DialogContent dividers className="staff-onboarding-content">
                <div className="staff-wizard-content">
                    <div className="premium-stepper-header">
                        <div>
                            <p>STAFF ONBOARDING</p>
                            <span>Step {step + 1} of {steps.length}</span>
                        </div>
                        <div className="premium-progress-track"><span style={{ width: `${((step + 1) / steps.length) * 100}%` }} /></div>
                    </div>
                    <nav className="premium-stepper" aria-label="Onboarding progress">
                        {steps.map((item, index) => {
                            const Icon = item.icon
                            const completed = index < step
                            const active = index === step
                            return (
                                <button
                                    type="button"
                                    key={item.title}
                                    className={`premium-step${completed ? ' completed' : ''}${active ? ' active' : ''}`}
                                    disabled={index > highestStep}
                                    onClick={() => { if (index < step || validateStep(index)) setStep(index) }}
                                >
                                    <span className="premium-step-indicator">{completed ? <Check size={16} /> : <Icon size={16} />}</span>
                                    <span className="premium-step-copy"><strong>{item.title}</strong><small>{item.description}</small></span>
                                </button>
                            )
                        })}
                    </nav>

                    {branchError && <Alert severity="error" className="staff-inline-alert">{branchError}</Alert>}
                    {validationMessage && <AutoDismissMessage message={validationMessage} onDismiss={() => setValidationMessage('')}><Alert severity="error" className="staff-inline-alert">{validationMessage}</Alert></AutoDismissMessage>}
                    {draftMessage && <AutoDismissMessage message={draftMessage.text} onDismiss={() => setDraftMessage(null)}><Alert severity={draftMessage.severity} className="staff-inline-alert" role={draftMessage.severity === 'error' ? 'alert' : 'status'}>{draftMessage.text}</Alert></AutoDismissMessage>}

                    <div className="staff-wizard-body premium-step-content" key={step}>
                        {step === 0 && (
                            <section>
                                <div className="premium-section-heading"><p>Personal information</p><h2>Tell us about the staff member</h2><span>Add identity and contact information.</span></div>
                                <div className="staff-form-grid-mui">
                                    <TextField label="First name" value={form.firstName} onChange={(event) => setField('firstName', event.target.value)} required />
                                    <TextField label="Last name" value={form.lastName} onChange={(event) => setField('lastName', event.target.value)} required />
                                    <AppSelect label="Gender" value={form.gender} onChange={(event) => setField('gender', event.target.value)} options={[
                                        { value: 'female', label: 'Female' },
                                        { value: 'male', label: 'Male' },
                                        { value: 'other', label: 'Other' },
                                    ]} />
                                    <AppDatePicker label="Date of birth" value={form.dob} onChange={(value) => setField('dob', value)} />
                                    <AppEmailField label="Email address" value={form.email} onValueChange={(value) => setField('email', value)} />
                                    <AppPhoneField label="Phone number" value={form.phone} onValueChange={(value) => setField('phone', value)} />
                                    <AppPhoneField label="Alternate phone" value={form.alternatePhone} onValueChange={(value) => setField('alternatePhone', value)} />
                                    <Alert severity="info" className="staff-form-full-width">
                                        A secure temporary password will be generated automatically after onboarding and shown once.
                                    </Alert>
                                </div>
                            </section>
                        )}
                        {step === 1 && (
                            <section>
                                <div className="premium-section-heading"><p>Address</p><h2>Home and contact address</h2><span>Enter the staff member’s residential details.</span></div>
                                <div className="staff-form-grid-mui">
                                    <TextField label="Door number" value={form.door} onChange={(event) => setField('door', event.target.value)} />
                                    <TextField label="Street" value={form.street} onChange={(event) => setField('street', event.target.value)} />
                                    <TextField label="Village / City" value={form.city} onChange={(event) => setField('city', event.target.value)} />
                                    <TextField label="District" value={form.district} onChange={(event) => setField('district', event.target.value)} />
                                    <TextField label="State" value={form.state} onChange={(event) => setField('state', event.target.value)} />
                                    <TextField label="Country" value={form.country} onChange={(event) => setField('country', event.target.value)} />
                                    <TextField label="PIN code" value={form.pin} onChange={(event) => setField('pin', event.target.value)} slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '[0-9]*' } }} />
                                </div>
                            </section>
                        )}
                        {step === 2 && (
                            <section>
                                <div className="premium-section-heading"><p>Employment</p><h2>Joining and employment status</h2><span>Configure the work arrangement and start date.</span></div>
                                <div className="staff-form-grid-mui">
                                    <AppSelect
                                        label="Assigned branch"
                                        value={branchId}
                                        onChange={(event) => {
                                            setBranchId(event.target.value)
                                            setBranchError('')
                                            setEmployeeIdLoading(true)
                                            setEmployeeIdError('')
                                            setForm((current) => ({ ...current, employeeId: '' }))
                                        }}
                                        required
                                        disabled={branchesLoading || branches.length === 0}
                                        options={[
                                            { value: '', label: branchesLoading ? 'Loading branches…' : 'Select a branch', disabled: true },
                                            ...branches.map((branch) => ({ value: branch.id, label: `${branch.name} (${branch.code})` })),
                                        ]}
                                    />
                                    <TextField
                                        label="Employee ID"
                                        value={employeeIdLoading ? 'Loading…' : form.employeeId}
                                        disabled
                                        helperText={employeeIdError || 'Generated automatically for the selected branch.'}
                                    />
                                    <AppDatePicker label="Joining date" value={form.joiningDate} onChange={(value) => setField('joiningDate', value)} required />
                                    <AppSelect label="Employment type" value={form.employmentType} onChange={(event) => setField('employmentType', event.target.value)} options={[
                                        { value: 'full_time', label: 'Full-time' },
                                        { value: 'part_time', label: 'Part-time' },
                                        { value: 'temporary', label: 'Temporary' },
                                        { value: 'contract', label: 'Contract' },
                                    ]} />
                                    <AppSelect label="Employment status" value={form.status} onChange={(event) => setField('status', event.target.value)} options={[
                                        { value: 'active', label: 'Active' },
                                        { value: 'on_leave', label: 'On leave' },
                                    ]} />
                                </div>
                            </section>
                        )}
                        {step === 3 && (
                            <section>
                                <div className="premium-section-heading"><p>Job roles</p><h2>Assign responsibilities</h2><span>Select every role this employee can perform.</span></div>
                                <div className="role-selection-grid">{roleOptions.map((role) => <label className={`role-selection-card${selected[role.id] !== undefined ? ' selected' : ''}`} key={role.id}><input type="checkbox" checked={selected[role.id] !== undefined} onChange={(event) => setSelected((current) => { const next = { ...current }; if (event.target.checked) next[role.id] = 0; else delete next[role.id]; return next })} /><span className="role-selection-check">{selected[role.id] !== undefined && <Check size={13} />}</span><div><strong>{role.name}</strong><span>Eligible for this branch’s role pool</span></div></label>)}</div>
                            </section>
                        )}
                        {step === 4 && (
                            <section>
                                <div className="premium-section-heading"><p>Final review</p><h2>Review before onboarding</h2><span>Confirm the details and submit the staff profile.</span></div>
                                <div className="staff-review-grid"><Card variant="outlined"><CardContent><p>Employee</p><strong>{form.firstName} {form.lastName}</strong><span>{form.employeeId} · {form.email || form.phone}</span></CardContent></Card><Card variant="outlined"><CardContent><p>Employment</p><strong>{form.employmentType.replace('_', '-')}</strong><span>{form.status} · {branches.find((branch) => branch.id === branchId)?.name || 'Branch not selected'}</span></CardContent></Card><Card variant="outlined"><CardContent><p>Assigned roles</p><strong>{Object.keys(selected).length} assigned</strong><span>{Object.keys(selected).map((id) => roleOptions.find((role) => role.id === id)?.name || id).join(' · ')}</span></CardContent></Card></div>
                            </section>
                        )}
                    </div>

                    <div className="staff-wizard-actions">
                        <Button className="wizard-secondary-action" variant="outlined" disabled={step === 0} startIcon={<ArrowLeft size={16} />} onClick={() => setStep((value) => Math.max(0, value - 1))}>Previous</Button>
                        <Button className="wizard-draft-action" variant="text" startIcon={<Save size={16} />} disabled={savingDraft} onClick={() => void saveDraft()}>{savingDraft ? 'Saving…' : 'Save draft'}</Button>
                        <Button className="wizard-draft-list-action" variant="text" disabled={branchesLoading} onClick={() => void showSavedDrafts()}>Saved drafts</Button>
                        {step < steps.length - 1
                            ? <Button className="wizard-primary-action" variant="contained" endIcon={<ArrowRight size={16} />} onClick={continueStep}>Continue</Button>
                            : <Button className="wizard-primary-action" variant="contained" disabled={saving || !branchId || Object.keys(selected).length === 0} onClick={() => void submit()}>{saving ? 'Creating staff…' : 'Submit & onboard'}</Button>}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
        <Dialog open={draftsOpen} fullWidth maxWidth="sm" onClose={() => setDraftsOpen(false)}>
            <DialogTitle>Saved onboarding drafts</DialogTitle>
            <DialogContent dividers>
                {draftsLoading ? (
                    <ApiLoadingIndicator label="Loading saved drafts…" compact />
                ) : draftsError ? (
                    <Alert severity="error">{draftsError}</Alert>
                ) : drafts.length === 0 ? (
                    <Alert severity="info">No saved onboarding drafts yet.</Alert>
                ) : (
                    <div className="staff-saved-drafts">
                        {drafts.map((savedDraft) => {
                            const name = [savedDraft.draft.form.firstName, savedDraft.draft.form.lastName]
                                .filter(Boolean)
                                .join(' ') || 'New staff profile'
                            return (
                                <Button
                                    key={savedDraft.id}
                                    variant="outlined"
                                    fullWidth
                                    aria-label={`Resume draft for ${name}`}
                                    onClick={() => resumeDraft(savedDraft)}
                                    sx={{ justifyContent: 'space-between', gap: 2, py: 1.25, textAlign: 'left' }}
                                >
                                    <span>{name}</span>
                                    <span>{new Date(savedDraft.updatedAt).toLocaleString()}</span>
                                </Button>
                            )
                        })}
                    </div>
                )}
            </DialogContent>
            <DialogActions>
                <Button variant="outlined" onClick={() => setDraftsOpen(false)}>Close</Button>
            </DialogActions>
        </Dialog>
        </>
    )
}

function RolesView({ roles, staff }: { roles: StaffJobRole[]; staff: StaffMember[] }) {
    const [search, setSearch] = useState('')
    const filtered = roles.filter((role) => `${role.id} ${role.name}`.toLowerCase().includes(search.toLowerCase()))
    const assignedStaffCounts = staff.reduce<Map<string, number>>((counts, member) => {
        if (!member.isActive || member.profile?.employmentStatus === 'inactive') return counts
        getStaffRoleIds(member).forEach((roleId) => counts.set(roleId, (counts.get(roleId) ?? 0) + 1))
        return counts
    }, new Map())

    return (
        <Card className="staff-table-card"><CardContent><div className="staff-toolbar-mui"><TextField size="small" label="Search roles" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
            <Table size="small" className="staff-table-mui"><TableHead><TableRow><TableCell>Role</TableCell><TableCell>Role code</TableCell><TableCell>Assigned staff</TableCell><TableCell>Status</TableCell></TableRow></TableHead>
                <TableBody>{filtered.map((role) => <TableRow key={role.id}><TableCell><strong>{role.name}</strong></TableCell><TableCell>{role.id}</TableCell><TableCell>{assignedStaffCounts.get(role.id) ?? 0}</TableCell><TableCell><Chip size="small" color="success" label="Active" /></TableCell></TableRow>)}</TableBody>
            </Table>
        </CardContent></Card>
    )
}

function ReportsView({ staff, setError }: { staff: StaffMember[]; setError: (value: string) => void }) {
    const { formatDateOnly, getTodayDateKey } = useDateTimeFormat()
    const today = getTodayDateKey()
    const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly')
    const [weekDate, setWeekDate] = useState(today)
    const [month, setMonth] = useState(today.slice(0, 7))
    const [report, setReport] = useState<StaffAttendanceReport>({ staff: [], records: [] })
    const [loadedRangeKey, setLoadedRangeKey] = useState('')
    const [loadFailed, setLoadFailed] = useState(false)
    const range = useMemo(() => getAttendanceReportRange(period, period === 'weekly' ? weekDate : month), [period, weekDate, month])
    const rangeKey = `${range.startDate}:${range.endDate}`
    const loading = loadedRangeKey !== rangeKey

    function exportReport() {
        const rows = [['Employee ID', 'Name', 'Role', 'Status'],
            ...staff.map((member) => [
                member.profile?.employeeId || '',
                `${member.firstName} ${member.lastName}`,
                roleLabel[member.role],
                member.profile?.employmentStatus || 'active',
            ])]
        downloadCsv(rows, 'staff-directory-report.csv')
    }

    useEffect(() => {
        let active = true
        getStaffAttendanceReport(range.startDate, range.endDate)
            .then((response) => {
                if (active) {
                    setReport(response.data ?? { staff: [], records: [] })
                    setLoadFailed(false)
                    setError('')
                }
            })
            .catch((error: unknown) => {
                if (active) {
                    setLoadFailed(true)
                    setError(errorText(error))
                }
            })
            .finally(() => {
                if (active) setLoadedRangeKey(rangeKey)
            })
        return () => { active = false }
    }, [range.startDate, range.endDate, rangeKey, setError])

    const days = useMemo(
        () => getDaysInRange(range.startDate, range.endDate, formatDateOnly),
        [formatDateOnly, range.startDate, range.endDate],
    )
    const attendanceByStaff = useMemo(() => {
        const byStaff = new Map<string, Map<string, StaffAttendanceStatus>>()
        for (const record of report.records) {
            const byDate = byStaff.get(record.staffId) ?? new Map<string, StaffAttendanceStatus>()
            byDate.set(record.attendanceDate, record.status)
            byStaff.set(record.staffId, byDate)
        }
        return byStaff
    }, [report.records])

    function exportAttendanceReport() {
        const rows: (string | number)[][] = [
            ['Employee ID', 'Name', 'Role', ...days.map(({ key }) => key), 'Present', 'Absent', 'Half day', 'Leave'],
            ...report.staff.map((member) => {
                const byDate = attendanceByStaff.get(member.staffId)
                const statuses = days.map(({ key }) => byDate?.get(key) ?? null)
                const count = (status: StaffAttendanceStatus) => statuses.filter((value) => value === status).length
                return [
                    member.employeeId || '',
                    `${member.firstName} ${member.lastName}`,
                    roleLabel[member.role],
                    ...statuses.map((status) => status ? attendanceStatusCode[status] : '—'),
                    count('present'),
                    count('absent'),
                    count('half_day'),
                    count('leave'),
                ]
            }),
        ]
        downloadCsv(rows, `staff-attendance-${period}-${range.startDate}-to-${range.endDate}.csv`)
    }

    const inputDate = period === 'weekly' ? weekDate : month
    const reportTitle = period === 'weekly' ? 'Weekly attendance' : 'Monthly attendance'

    return (
        <div className="staff-reports">
            <section className="staff-filter-card">
                <p>Export the current staff directory.</p>
                <Button variant="contained" startIcon={<Download size={16} />} onClick={exportReport}>Export directory CSV</Button>
            </section>
            <Card className="staff-table-card staff-attendance-report-card"><CardContent>
                <div className="staff-attendance-report-heading">
                    <div><p className="eyebrow">ATTENDANCE SUMMARY</p><h2>{reportTitle}</h2><span>{formatDateOnly(range.startDate)} – {formatDateOnly(range.endDate)}</span></div>
                    <div className="staff-attendance-report-toolbar">
                        <AppSelect
                            size="small"
                            label="Report period"
                            value={period}
                            onChange={(event) => setPeriod(event.target.value as 'weekly' | 'monthly')}
                            options={[
                                { value: 'weekly', label: 'Weekly' },
                                { value: 'monthly', label: 'Monthly' },
                            ]}
                        />
                        <TextField
                            size="small"
                            label={period === 'weekly' ? 'Choose a week' : 'Choose a month'}
                            type={period === 'weekly' ? 'date' : 'month'}
                            value={inputDate}
                            onChange={(event) => {
                                if (!event.target.value) return
                                if (period === 'weekly') setWeekDate(event.target.value)
                                else setMonth(event.target.value)
                            }}
                            slotProps={{ inputLabel: { shrink: true } }}
                        />
                        <Button variant="outlined" startIcon={<Download size={16} />} onClick={exportAttendanceReport} disabled={loading || loadFailed}>
                            Export attendance
                        </Button>
                    </div>
                </div>
                <div className="staff-attendance-report-legend" aria-label="Attendance status legend">
                    {Object.entries(attendanceStatusCode).map(([status, code]) => (
                        <span key={status}><b className={`staff-attendance-mark staff-attendance-mark-${status}`}>{code}</b>{attendanceStatusLabel[status as StaffAttendanceStatus]}</span>
                    ))}
                    <span><b className="staff-attendance-mark staff-attendance-mark-unmarked">—</b>Not marked</span>
                </div>
                {loading ? (
                    <ApiLoadingIndicator label="Loading attendance report…" compact />
                ) : loadFailed ? (
                    <div className="staff-empty-state"><strong>Attendance report could not be loaded.</strong></div>
                ) : report.staff.length === 0 ? (
                    <div className="staff-empty-state"><UsersRound size={28} /><strong>No active staff in this branch</strong></div>
                ) : (
                    <div className="staff-attendance-report-scroll">
                        <Table size="small" className="staff-table-mui staff-attendance-report-table">
                            <TableHead><TableRow>
                                <TableCell>Staff member</TableCell>
                                <TableCell>Role</TableCell>
                                {days.map(({ key, label }) => <TableCell align="center" key={key}>{label}</TableCell>)}
                                <TableCell align="center">P</TableCell>
                                <TableCell align="center">A</TableCell>
                                <TableCell align="center">HD</TableCell>
                                <TableCell align="center">L</TableCell>
                            </TableRow></TableHead>
                            <TableBody>{report.staff.map((member) => {
                                const byDate = attendanceByStaff.get(member.staffId)
                                const statuses = days.map(({ key }) => byDate?.get(key) ?? null)
                                const count = (status: StaffAttendanceStatus) => statuses.filter((value) => value === status).length
                                return <TableRow key={member.staffId} hover>
                                    <TableCell><div className="staff-report-person"><strong>{member.firstName} {member.lastName}</strong><span>{member.employeeId || 'No employee ID'}</span></div></TableCell>
                                    <TableCell>{roleLabel[member.role]}</TableCell>
                                    {statuses.map((status, index) => (
                                        <TableCell align="center" key={days[index].key}>
                                            <span
                                                className={`staff-attendance-mark staff-attendance-mark-${status ?? 'unmarked'}`}
                                                aria-label={`${days[index].label}: ${status ? attendanceStatusLabel[status] : 'Not marked'}`}
                                            >{status ? attendanceStatusCode[status] : '—'}</span>
                                        </TableCell>
                                    ))}
                                    <TableCell align="center">{count('present')}</TableCell>
                                    <TableCell align="center">{count('absent')}</TableCell>
                                    <TableCell align="center">{count('half_day')}</TableCell>
                                    <TableCell align="center">{count('leave')}</TableCell>
                                </TableRow>
                            })}</TableBody>
                        </Table>
                    </div>
                )}
            </CardContent></Card>
        </div>
    )
}

const attendanceStatusLabel: Record<StaffAttendanceStatus, string> = {
    present: 'Present',
    absent: 'Absent',
    half_day: 'Half day',
    leave: 'Leave',
}

const attendanceStatusCode: Record<StaffAttendanceStatus, string> = {
    present: 'P',
    absent: 'A',
    half_day: 'HD',
    leave: 'L',
}

function getAttendanceReportRange(period: 'weekly' | 'monthly', value: string) {
    if (period === 'weekly') {
        const start = new Date(`${value}T00:00:00.000Z`)
        start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7))
        const end = new Date(start)
        end.setUTCDate(end.getUTCDate() + 6)
        return { startDate: toDateKey(start), endDate: toDateKey(end) }
    }

    const [year, month] = value.split('-').map(Number)
    return {
        startDate: `${value}-01`,
        endDate: toDateKey(new Date(Date.UTC(year, month, 0))),
    }
}

function getDaysInRange(
    startDate: string,
    endDate: string,
    formatDate: (date: string) => string,
) {
    const days: Array<{ key: string; label: string }> = []
    const current = new Date(`${startDate}T00:00:00.000Z`)
    const end = new Date(`${endDate}T00:00:00.000Z`)
    while (current <= end) {
        const key = toDateKey(current)
        days.push({
            key,
            label: formatDate(key),
        })
        current.setUTCDate(current.getUTCDate() + 1)
    }
    return days
}

function toDateKey(date: Date) {
    const year = date.getUTCFullYear()
    const month = String(date.getUTCMonth() + 1).padStart(2, '0')
    const day = String(date.getUTCDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

function isAttendanceStatus(value: string): value is StaffAttendanceStatus {
    return Object.prototype.hasOwnProperty.call(attendanceStatusLabel, value)
}

function AttendanceView({
    setError,
    setNotice,
}: {
    setError: (value: string) => void
    setNotice: (value: string) => void
}) {
    const { formatDateOnly, getTodayDateKey } = useDateTimeFormat()
    const [date, setDate] = useState(getTodayDateKey)
    const [staff, setStaff] = useState<StaffAttendanceEntry[]>([])
    const [loadedDate, setLoadedDate] = useState('')
    const [loadFailed, setLoadFailed] = useState(false)
    const [saving, setSaving] = useState(false)
    const loading = loadedDate !== date

    useEffect(() => {
        let active = true
        getStaffAttendance(date)
            .then((response) => {
                if (active) {
                    setStaff(response.data ?? [])
                    setLoadFailed(false)
                    setError('')
                }
            })
            .catch((error: unknown) => {
                if (active) {
                    setLoadFailed(true)
                    setError(errorText(error))
                }
            })
            .finally(() => {
                if (active) setLoadedDate(date)
            })
        return () => { active = false }
    }, [date, setError])

    const markedCount = staff.filter((member) => member.attendanceStatus !== null).length
    const complete = staff.length > 0 && markedCount === staff.length

    function setStatus(staffId: string, value: string) {
        setStaff((current) => current.map((member) => member.staffId === staffId
            ? { ...member, attendanceStatus: isAttendanceStatus(value) ? value : null }
            : member))
    }

    async function save() {
        if (!complete) {
            setError('Choose an attendance status for every active staff member before saving.')
            return
        }
        const records = staff.flatMap((member) => member.attendanceStatus
            ? [{ staffId: member.staffId, status: member.attendanceStatus }]
            : [])
        setSaving(true)
        try {
            const response = await updateStaffAttendance(date, records)
            setStaff(response.data ?? [])
            setNotice(`Attendance saved for ${formatDateOnly(date)}.`)
            setError('')
        } catch (error) {
            setError(errorText(error))
        } finally {
            setSaving(false)
        }
    }

    return (
        <Card className="staff-table-card staff-attendance-card"><CardContent>
            <div className="staff-attendance-toolbar">
                <AppDatePicker
                    label="Attendance date"
                    required
                    value={date}
                    onChange={(value) => {
                        if (!value) return
                        setStaff([])
                        setLoadFailed(false)
                        setError('')
                        setDate(value)
                    }}
                />
                <span className="staff-attendance-progress">
                    {loading ? 'Loading attendance…' : `${markedCount} of ${staff.length} marked`}
                </span>
                <Button variant="contained" onClick={() => void save()} disabled={loading || saving || !complete}>
                    {saving ? 'Saving…' : 'Save attendance'}
                </Button>
            </div>
            {loading ? (
                <ApiLoadingIndicator label="Loading branch attendance…" compact />
            ) : loadFailed ? (
                <div className="staff-empty-state"><strong>Attendance could not be loaded for this date.</strong></div>
            ) : staff.length === 0 ? (
                <div className="staff-empty-state"><UsersRound size={28} /><strong>No active staff in this branch</strong></div>
            ) : (
                <Table size="small" className="staff-table-mui staff-attendance-table">
                    <TableHead><TableRow><TableCell>Staff member</TableCell><TableCell>Employee ID</TableCell><TableCell>Role</TableCell><TableCell>Attendance</TableCell></TableRow></TableHead>
                    <TableBody>{staff.map((member) => (
                        <TableRow key={member.staffId} hover>
                            <TableCell>
                                <div className="staff-person">
                                    <Avatar>{member.firstName[0]}{member.lastName[0]}</Avatar>
                                    <div><strong>{member.firstName} {member.lastName}</strong></div>
                                </div>
                            </TableCell>
                            <TableCell>{member.employeeId || '—'}</TableCell>
                            <TableCell>{roleLabel[member.role]}</TableCell>
                            <TableCell>
                                <AppSelect
                                    size="small"
                                    aria-label={`Attendance for ${member.firstName} ${member.lastName}`}
                                    value={member.attendanceStatus ?? ''}
                                    onChange={(event) => setStatus(member.staffId, event.target.value)}
                                    options={[
                                        { value: '', label: 'Not marked' },
                                        ...Object.entries(attendanceStatusLabel).map(([value, label]) => ({ value, label })),
                                    ]}
                                />
                            </TableCell>
                        </TableRow>
                    ))}</TableBody>
                </Table>
            )}
        </CardContent></Card>
    )
}