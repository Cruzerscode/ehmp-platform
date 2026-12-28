import React, { useMemo, useState } from 'react';
import { Plus, Search, ShieldCheck, ShieldOff } from 'lucide-react';
import { useEHMP } from '../context/EHMPContext';
import { formatRelativeTime, isValidEmail } from '../services/formatters';
import { PlatformRole } from '../types/ehmp';
import { Button } from '../components/ui/Button';
import { FormField, inputClassName } from '../components/ui/FormField';
import { HospitalMark } from '../components/ui/HospitalMark';
import { Modal } from '../components/ui/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusIndicator } from '../components/ui/StatusIndicator';

const ROLES: PlatformRole[] = [
  'Super Administrator',
  'Operations Manager',
  'Billing Administrator',
  'Deployment Engineer',
  'Compliance Auditor',
];

export function PlatformUsersPage() {
  const { state, addPlatformUser, updatePlatformUser } = useEHMP();
  const [search, setSearch] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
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
        meta="Internal Access Control · Demonstration Directory"
        title="Platform Users"
        description="Manage platform-owner staff accounts, internal RBAC roles, and MFA posture. No real authentication emails are sent in this milestone."
        actions={
          <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setInviteOpen(true)}>
            Invite User
          </Button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, role, or department..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <span className="text-xs text-slate-500 hidden sm:inline">
            {state.users.length} internal operators
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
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
              {filtered.map((user) => (
                <tr key={user.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-5">
                    <div className="flex items-center gap-3">
                      <HospitalMark name={user.name} primaryColor="#1E3A5F" size="sm" />
                      <div className="min-w-0">
                        <p className="font-medium text-[#0F172A] truncate">{user.name}</p>
                        <p className="text-xs text-slate-500 truncate">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <select
                      aria-label={`Role for ${user.name}`}
                      value={user.role}
                      onChange={(e) =>
                        updatePlatformUser(user.id, { role: e.target.value as PlatformRole })
                      }
                      className="text-xs text-slate-800 bg-white border border-slate-200 rounded px-2 py-1"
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
                    <button
                      type="button"
                      onClick={() =>
                        updatePlatformUser(user.id, {
                          status: user.status === 'suspended' ? 'active' : 'suspended',
                        })
                      }
                      className="text-xs font-medium text-[#1D4ED8] hover:underline"
                    >
                      {user.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Platform User (Demo)"
        description="Adds a simulated operator account to local browser state."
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
            <p className="text-xs text-red-700" role="alert">
              {error}
            </p>
          ) : null}
          <FormField label="Full name" htmlFor="pu-name" required>
            <input
              id="pu-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Clara Henderson"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Work email" htmlFor="pu-email" required>
            <input
              id="pu-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="c.henderson@ehmp-platform.example"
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
    </div>
  );
}
