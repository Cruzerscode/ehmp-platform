import React, { useMemo, useState } from 'react';
import { Camera, Plus, Search, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react';
import { useEHMP } from '../context/EHMPContext';
import { formatRelativeTime, getInitials, isValidEmail } from '../services/formatters';
import { PlatformRole, PlatformUser } from '../types/ehmp';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { FormField, inputClassName } from '../components/ui/FormField';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { ProfileAvatarModal } from '../components/ui/ProfileAvatarModal';
import { StatusIndicator } from '../components/ui/StatusIndicator';

const ROLES: PlatformRole[] = [
  'Super Administrator',
  'Operations Manager',
  'Billing Administrator',
  'Deployment Engineer',
  'Compliance Auditor',
];

export function PlatformUsersPage() {
  const { state, addPlatformUser, updatePlatformUser, removePlatformUser } = useEHMP();
  const [search, setSearch] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [avatarTarget, setAvatarTarget] = useState<PlatformUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PlatformUser | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<PlatformRole>('Operations Manager');
  const [department, setDepartment] = useState('Customer Onboarding');
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return state.users;
    return state.users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
    );
  }, [state.users, search]);

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    addPlatformUser({ name, email, role, department });
    setName('');
    setEmail('');
    setDepartment('Customer Onboarding');
    setError('');
    setInviteOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta="Internal Access Control · Operator Directory"
        title="Platform Users"
        description="Manage platform-owner staff accounts, internal RBAC roles, profile photos, and MFA posture."
        actions={
          <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setInviteOpen(true)}>
            Invite User
          </Button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, role, or department..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#E52421] focus:ring-2 focus:ring-[#E52421]/15"
            />
          </div>
          <span className="text-xs text-slate-500 hidden sm:inline">
            {state.users.length} internal {state.users.length === 1 ? 'operator' : 'operators'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F8FAFC] text-[12px] font-medium text-slate-500">
                <th className="py-3 px-5">User</th>
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-3 hidden md:table-cell">Department</th>
                <th className="py-3 px-3 hidden sm:table-cell">MFA</th>
                <th className="py-3 px-3">Last Active</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13.5px]">
              {filtered.map((user) => {
                const isPrimary = user.id === 'usr-super-admin';
                const canUpdatePhoto = user.role === 'Super Administrator';
                return (
                  <tr key={user.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-3">
                        <div className="relative group shrink-0">
                          <div className="w-9 h-9 rounded-full overflow-hidden border border-slate-200 bg-[#14171D] flex items-center justify-center">
                            {user.avatarUrl ? (
                              <img
                                src={user.avatarUrl}
                                alt={user.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <span className="font-display text-xs font-bold text-white select-none">
                                {getInitials(user.name)}
                              </span>
                            )}
                          </div>
                          {canUpdatePhoto ? (
                            <button
                              type="button"
                              onClick={() => setAvatarTarget(user)}
                              title={`Change photo for ${user.name}`}
                              aria-label={`Change photo for ${user.name}`}
                              className="absolute inset-0 rounded-full bg-[#0B0D10]/60 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 flex items-center justify-center transition-opacity"
                            >
                              <Camera className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#14171D] truncate">{user.name}</p>
                          <p className="text-xs text-slate-500 truncate">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        aria-label={`Role for ${user.name}`}
                        value={user.role}
                        disabled={isPrimary}
                        onChange={(e) =>
                          updatePlatformUser(user.id, { role: e.target.value as PlatformRole })
                        }
                        className="text-xs text-slate-800 bg-white border border-slate-200 rounded-md px-2 py-1 disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:border-[#E52421]"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 hidden md:table-cell">
                      {user.department}
                    </td>
                    <td className="py-3 px-3 hidden sm:table-cell">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium ${
                          user.mfaEnabled ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {user.mfaEnabled ? (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" /> Enabled
                          </>
                        ) : (
                          <>
                            <ShieldOff className="w-3.5 h-3.5" /> Pending
                          </>
                        )}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {formatRelativeTime(user.lastActive)}
                    </td>
                    <td className="py-3 px-3">
                      <StatusIndicator status={user.status} compact />
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        {canUpdatePhoto ? (
                          <button
                            type="button"
                            onClick={() => setAvatarTarget(user)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#14171D] hover:text-[#E52421] transition-colors"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            Photo
                          </button>
                        ) : null}
                        {!isPrimary ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                updatePlatformUser(user.id, {
                                  status: user.status === 'suspended' ? 'active' : 'suspended',
                                })
                              }
                              className="text-xs font-semibold text-[#E52421] hover:underline"
                            >
                              {user.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(user)}
                              aria-label={`Remove ${user.name}`}
                              title={`Remove ${user.name}`}
                              className="p-1 text-slate-400 hover:text-[#E52421] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-400">Primary</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Platform User"
        description="Adds a new operator account to the platform directory."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleInvite}>
              Add Invite
            </Button>
          </>
        }
      >
        <form onSubmit={handleInvite} className="space-y-4">
          {error ? (
            <p className="text-xs text-[#E52421]" role="alert">
              {error}
            </p>
          ) : null}
          <FormField label="Full name" htmlFor="pu-name" required>
            <input
              id="pu-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Adewale Johnson"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Work email" htmlFor="pu-email" required>
            <input
              id="pu-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="a.johnson@multiv8x.com"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Role" htmlFor="pu-role">
            <select
              id="pu-role"
              value={role}
              onChange={(e) => setRole(e.target.value as PlatformRole)}
              className={inputClassName}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Department" htmlFor="pu-dept">
            <input
              id="pu-dept"
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className={inputClassName}
            />
          </FormField>
        </form>
      </Modal>

      <ProfileAvatarModal
        open={Boolean(avatarTarget)}
        user={avatarTarget}
        onClose={() => setAvatarTarget(null)}
        onSave={(userId, avatarUrl) => updatePlatformUser(userId, { avatarUrl })}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) removePlatformUser(deleteTarget.id);
        }}
        title="Remove platform user?"
        description={
          deleteTarget
            ? `This removes ${deleteTarget.name} (${deleteTarget.email}) from the operator directory.`
            : ''
        }
        confirmLabel="Remove User"
        destructive
      />
    </div>
  );
}
