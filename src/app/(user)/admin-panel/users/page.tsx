'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import Spinner from '@/components/Spinner'
import StatTile from '@/components/ui/StatTile'
import EmptyState from '@/components/ui/EmptyState'
import SearchableSelect from '@/components/ui/SearchableSelect'
import UserViewModal from '@/components/adminUsers/UserViewModal'
import UserFormModal from '@/components/adminUsers/UserFormModal'
import UserDeleteModal from '@/components/adminUsers/UserDeleteModal'
import UserArchiveModal from '@/components/adminUsers/UserArchiveModal'
import UserUnarchiveModal from '@/components/adminUsers/UserUnarchiveModal'
import UserImpersonateModal from '@/components/adminUsers/UserImpersonateModal'
import {
  RoleBadge,
  TeachesChip,
  STATUS_META,
  StatusBadge,
  UserAvatar,
  UserStatus,
  canImpersonate,
  canManageUser,
  formatDate,
  statusOf,
} from '@/components/adminUsers/userDisplay'
import { AccessRoleChip } from '@/components/adminRoles/roleDisplay'
import { useAccess } from '@/hooks/useAccess'
import { getSchoolUsers } from '@/services/adminUserService'
import { SchoolRole, SchoolUser } from '@/services/types/adminUser'
import type { PreviewView } from '@/lib/previewViews'
import { useUserStore } from '@/store/useUserStore'
import { useFilterParams, useDebouncedParam } from '@/hooks/useFilterParams'
import {
  ArchiveBoxArrowDownIcon,
  ArchiveBoxIcon,
  ArrowUturnLeftIcon,
  EyeIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  TrashIcon,
  UserPlusIcon,
  UsersIcon,
} from '@heroicons/react/24/outline'

type RoleFilter = 'ALL' | SchoolRole
type StatusFilter = 'ALL' | UserStatus

const ROLE_TABS: { value: RoleFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ADMIN', label: 'Admins' },
  { value: 'TEACHER', label: 'Teachers' },
  { value: 'PARENT', label: 'Parents' },
]

// The access-role filter: any, the built-ins only, or one custom role (by id).
const ACCESS_ANY = 'ALL'
const ACCESS_BUILT_IN = 'builtin'

const UsersContent = () => {
  const currentUserId = useUserStore((s) => s.user.id)
  // `users` holders manage everyone but full admins; full admins also preview
  // staff and parents and reach the Roles page from here.
  const { fullAdmin } = useAccess()
  // Filters live in the URL (and the page's filter memory) so Back, refresh
  // and sidebar re-clicks restore them. Modal/selection state stays local.
  const filters = useFilterParams()
  const { get, setParams } = filters
  const [users, setUsers] = useState<SchoolUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [search, setSearch] = useDebouncedParam(filters, 'q')
  const showArchived = get('archived') === '1'
  const roleFilter = get('role', 'ALL') as RoleFilter
  const statusFilter = get('status', 'ALL') as StatusFilter
  const accessFilter = get('access', ACCESS_ANY)

  const [viewing, setViewing] = useState<SchoolUser | null>(null)
  const [editing, setEditing] = useState<SchoolUser | null>(null)
  const [deleting, setDeleting] = useState<SchoolUser | null>(null)
  const [archiving, setArchiving] = useState<SchoolUser | null>(null)
  const [unarchiving, setUnarchiving] = useState<SchoolUser | null>(null)
  const [previewing, setPreviewing] = useState<{ user: SchoolUser; view?: PreviewView } | null>(null)
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await getSchoolUsers()
      setUsers(res.data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // The Active / Archived tabs split the list; everything below works on one side.
  const active = useMemo(() => users.filter((u) => !u.isArchived), [users])
  const archived = useMemo(() => users.filter((u) => u.isArchived), [users])
  const pool = showArchived ? archived : active

  const counts = useMemo(
    () => ({
      total: pool.length,
      ADMIN: pool.filter((u) => u.role === 'ADMIN').length,
      TEACHER: pool.filter((u) => u.role === 'TEACHER').length,
      PARENT: pool.filter((u) => u.role === 'PARENT').length,
      needsAttention: active.filter((u) => statusOf(u) !== 'active').length,
      archived: archived.length,
    }),
    [pool, active, archived]
  )

  // The custom roles anyone here holds, so the filter only offers what exists.
  const accessOptions = useMemo(() => {
    const seen = new Map<string, string>()
    users.forEach((u) => {
      if (u.role !== 'PARENT' && u.accessRoleId) seen.set(u.accessRoleId, u.accessRoleName ?? 'Custom role')
    })
    return [
      { value: ACCESS_ANY, label: 'Any access role' },
      { value: ACCESS_BUILT_IN, label: 'Built-in Admin or Teacher' },
      ...[...seen].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label })),
    ]
  }, [users])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return pool.filter(
      (u) =>
        (roleFilter === 'ALL' || u.role === roleFilter) &&
        (showArchived || statusFilter === 'ALL' || statusOf(u) === statusFilter) &&
        (accessFilter === ACCESS_ANY ||
          (u.role !== 'PARENT' && (accessFilter === ACCESS_BUILT_IN ? !u.accessRoleId : u.accessRoleId === accessFilter))) &&
        (!q || u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
    )
  }, [pool, search, roleFilter, statusFilter, accessFilter, showArchived])

  const upsert = (saved: SchoolUser) => {
    setUsers((prev) => {
      const exists = prev.some((u) => u.userId === saved.userId)
      const next = exists ? prev.map((u) => (u.userId === saved.userId ? saved : u)) : [...prev, saved]
      return next.sort((a, b) =>
        `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`)
      )
    })
    // Keep an open detail modal in sync with the edit.
    setViewing((v) => (v && v.userId === saved.userId ? saved : v))
  }

  const remove = (userId: string) => {
    setUsers((prev) => prev.filter((u) => u.userId !== userId))
    setViewing(null)
  }

  const hasFilters = search || roleFilter !== 'ALL' || accessFilter !== ACCESS_ANY || (!showArchived && statusFilter !== 'ALL')

  const activeStatuses = (Object.keys(STATUS_META) as UserStatus[]).filter((s) => s !== 'archived')

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-72 pt-20 min-h-screen bg-slate-50">
        <div className="p-6 lg:p-8 max-w-6xl mx-auto">
          <AdminBackLink />
          {/* Header */}
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl lg:text-3xl font-bold text-slate-900">Users</h1>
              <p className="text-slate-500 mt-1">Everyone with a SchoolMule account at your school</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {fullAdmin && (
                <Link
                  href="/admin-panel/roles"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
                >
                  <LockClosedIcon className="h-5 w-5 text-slate-500" />
                  Roles
                </Link>
              )}
              <button
                onClick={() => setAdding(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-all hover:from-cyan-600 hover:to-teal-600 cursor-pointer"
              >
                <UserPlusIcon className="h-5 w-5" />
                Add user
              </button>
            </div>
          </div>

          {/* Stats */}
          <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
            <StatTile label="Total users" value={active.length} />
            <StatTile label="Admins" value={active.filter((u) => u.role === 'ADMIN').length} />
            <StatTile label="Teachers" value={active.filter((u) => u.role === 'TEACHER').length} />
            <StatTile label="Parents" value={active.filter((u) => u.role === 'PARENT').length} />
            <StatTile
              label="Pending or no access"
              value={counts.needsAttention}
              tone={counts.needsAttention > 0 ? 'warn' : 'neutral'}
            />
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100">
            {/* Toolbar */}
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Active or archived">
                  <button
                    role="tab"
                    aria-selected={!showArchived}
                    onClick={() => setParams({ archived: null })}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                      !showArchived ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Active
                  </button>
                  <button
                    role="tab"
                    aria-selected={showArchived}
                    onClick={() => setParams({ archived: '1' })}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                      showArchived ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <ArchiveBoxIcon className="h-4 w-4" />
                    Archived
                    <span className="font-mono tabular-nums text-xs text-slate-400">{counts.archived}</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Filter by role">
                  {ROLE_TABS.map((tab) => {
                    const active = roleFilter === tab.value
                    const count = tab.value === 'ALL' ? counts.total : counts[tab.value]
                    return (
                      <button
                        key={tab.value}
                        role="tab"
                        aria-selected={active}
                        onClick={() => setParams({ role: tab.value === 'ALL' ? null : tab.value })}
                        className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                          active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {tab.label}
                        <span className="ml-1.5 font-mono tabular-nums text-xs text-slate-400">{count}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                {roleFilter !== 'PARENT' && accessOptions.length > 2 && (
                  <SearchableSelect
                    value={accessOptions.some((o) => o.value === accessFilter) ? accessFilter : ACCESS_ANY}
                    onChange={(v) => setParams({ access: v === ACCESS_ANY ? null : v })}
                    options={accessOptions}
                    ariaLabel="Filter by access role"
                    className="sm:w-52"
                    triggerClassName="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700 focus:ring-cyan-500"
                  />
                )}
                {!showArchived && (
                  <SearchableSelect
                    value={statusFilter}
                    onChange={(v) => setParams({ status: v === 'ALL' ? null : v })}
                    options={[
                      { value: 'ALL', label: 'Any status' },
                      ...activeStatuses.map((s) => ({ value: s, label: STATUS_META[s].label })),
                    ]}
                    ariaLabel="Filter by status"
                    className="sm:w-44"
                    triggerClassName="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-700 focus:ring-cyan-500"
                  />
                )}
                <div className="relative sm:w-64">
                  <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name or email"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
              </div>
            </div>

            {/* Content */}
            {loading ? (
              <div className="flex justify-center py-16">
                <Spinner size="lg" />
              </div>
            ) : error ? (
              <EmptyState
                icon={UsersIcon}
                title="Couldn't load users"
                description={error}
                iconClassName="text-rose-300"
                action={
                  <button onClick={load} className="text-sm font-medium text-cyan-600 hover:text-cyan-700 cursor-pointer">
                    Try again
                  </button>
                }
              />
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={UsersIcon}
                title={
                  showArchived && archived.length === 0
                    ? 'No archived users'
                    : users.length === 0
                      ? 'No users yet'
                      : 'No matching users'
                }
                description={
                  showArchived && archived.length === 0
                    ? 'Archive staff who have left the school to keep their records without deleting them.'
                    : users.length === 0
                      ? 'Add your staff and parents, or share your school signup link.'
                      : 'Try a different search or filter.'
                }
                action={
                  hasFilters ? (
                    <button
                      onClick={() => setParams({ q: null, role: null, status: null, access: null })}
                      className="text-sm font-medium text-cyan-600 hover:text-cyan-700 cursor-pointer"
                    >
                      Clear filters
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="max-h-[calc(100vh-24rem)] min-h-[16rem] overflow-auto">
                <table className="w-full">
                  <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">User</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Role</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Status</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        {showArchived ? 'Archived' : 'Joined'}
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {filtered.map((u) => {
                      const isSelf = u.userId === currentUserId
                      const canManage = canManageUser(u, fullAdmin)
                      return (
                        <tr
                          key={u.userId}
                          onClick={() => setViewing(u)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setViewing(u)
                            }
                          }}
                          tabIndex={0}
                          aria-label={`View ${u.fullName}`}
                          className={`group cursor-pointer transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-500 ${
                            u.isArchived ? 'opacity-75' : ''
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <UserAvatar user={u} />
                              <div className="min-w-0">
                                <div className="truncate text-sm font-medium text-slate-900">
                                  {u.fullName}
                                  {isSelf && <span className="ml-1.5 text-xs font-normal text-slate-400">(you)</span>}
                                </div>
                                <div className="truncate text-xs text-slate-500">{u.email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <RoleBadge role={u.role} title={u.staffTitle} />
                              <TeachesChip user={u} />
                              <AccessRoleChip name={u.role === 'PARENT' ? null : u.accessRoleName} />
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <StatusBadge user={u} />
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-500">
                            {formatDate(u.isArchived ? u.archivedAt : u.createdAt)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                              {canImpersonate(u, currentUserId, fullAdmin) && (
                                <button
                                  onClick={() => setPreviewing({ user: u })}
                                  title="View as (read-only)"
                                  aria-label={`View SchoolMule as ${u.fullName}`}
                                  className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-violet-50 hover:text-violet-600 cursor-pointer"
                                >
                                  <EyeIcon className="h-4 w-4" />
                                </button>
                              )}
                              {!canManage ? (
                                <span title="Only full admins can change an Admin's account" className="p-2 text-slate-300">
                                  <LockClosedIcon className="h-4 w-4" />
                                </span>
                              ) : u.isArchived ? (
                                <button
                                  onClick={() => setUnarchiving(u)}
                                  title="Restore"
                                  aria-label={`Restore ${u.fullName}`}
                                  className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-cyan-50 hover:text-cyan-600 cursor-pointer"
                                >
                                  <ArrowUturnLeftIcon className="h-4 w-4" />
                                </button>
                              ) : (
                                <button
                                  onClick={() => setEditing(u)}
                                  title="Edit"
                                  aria-label={`Edit ${u.fullName}`}
                                  className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-cyan-50 hover:text-cyan-600 cursor-pointer"
                                >
                                  <PencilSquareIcon className="h-4 w-4" />
                                </button>
                              )}
                              {canManage && !isSelf && !u.isArchived && (
                                <button
                                  onClick={() => setArchiving(u)}
                                  title="Archive"
                                  aria-label={`Archive ${u.fullName}`}
                                  className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-amber-50 hover:text-amber-600 cursor-pointer"
                                >
                                  <ArchiveBoxArrowDownIcon className="h-4 w-4" />
                                </button>
                              )}
                              {canManage && !isSelf && (
                                <button
                                  onClick={() => setDeleting(u)}
                                  title="Delete"
                                  aria-label={`Delete ${u.fullName}`}
                                  className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                >
                                  <TrashIcon className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>

      {viewing && (
        <UserViewModal
          isOpen={Boolean(viewing)}
          onClose={() => setViewing(null)}
          user={viewing}
          onEdit={() => setEditing(viewing)}
          onDelete={() => setDeleting(viewing)}
          onArchive={() => setArchiving(viewing)}
          onUnarchive={() => setUnarchiving(viewing)}
          onImpersonate={(view) => setPreviewing({ user: viewing, view })}
        />
      )}
      {previewing && (
        <UserImpersonateModal
          isOpen={Boolean(previewing)}
          onClose={() => setPreviewing(null)}
          user={previewing.user}
          view={previewing.view}
        />
      )}
      {archiving && (
        <UserArchiveModal
          isOpen={Boolean(archiving)}
          onClose={() => setArchiving(null)}
          user={archiving}
          onArchived={(saved) => {
            upsert(saved)
            setViewing(null)
          }}
        />
      )}
      {unarchiving && (
        <UserUnarchiveModal
          isOpen={Boolean(unarchiving)}
          onClose={() => setUnarchiving(null)}
          user={unarchiving}
          onRestored={(saved) => {
            upsert(saved)
            setViewing(null)
          }}
        />
      )}
      {(adding || editing) && (
        <UserFormModal
          isOpen
          onClose={() => {
            setAdding(false)
            setEditing(null)
          }}
          user={editing}
          onSaved={upsert}
        />
      )}
      {deleting && (
        <UserDeleteModal
          isOpen={Boolean(deleting)}
          onClose={() => setDeleting(null)}
          user={deleting}
          onDeleted={remove}
        />
      )}
    </>
  )
}

const UsersPage = () => (
  <Suspense fallback={<main className="lg:ml-72 pt-20 min-h-screen bg-slate-50" />}>
    <UsersContent />
  </Suspense>
)

export default UsersPage
