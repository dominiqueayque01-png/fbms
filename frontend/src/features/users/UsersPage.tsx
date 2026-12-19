import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, Briefcase } from 'lucide-react';
import { ActionModal } from '../../components/ActionModal';
import { ApiError, apiRequest } from '../../lib/api-client';
import { BusinessUnitCode, RoleCode, SafeUser, StaffAssignment } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';

export function UsersPage() {
  const { hasPermission } = useAuth();
  const canManageUsers = hasPermission('users:manage');
  const canManageStaff = hasPermission('staff:manage');

  const [users, setUsers] = useState<SafeUser[]>([]);
  const [staff, setStaff] = useState<StaffAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = useState<SafeUser | null>(null);

  // New user form
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<RoleCode>('STAFF');

  // New staff assignment form
  const [staffName, setStaffName] = useState('');
  const [staffBu, setStaffBu] = useState<BusinessUnitCode | ''>('KARINDERYA');
  const [responsibility, setResponsibility] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [userList, staffList] = await Promise.all([
        apiRequest<SafeUser[]>('/users'),
        apiRequest<StaffAssignment[]>('/users/staff-assignments'),
      ]);
      setUsers(userList);
      setStaff(staffList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/users', {
        method: 'POST',
        body: {
          username: username.trim(),
          fullName: fullName.trim(),
          password,
          roles: [role],
        },
      });
      setUsername('');
      setFullName('');
      setPassword('');
      setSuccessMsg('User account created.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create user.');
    }
  };

  const handleConfirmToggleActive = async () => {
    if (!toggleTarget) return;
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest(`/users/${toggleTarget.id}`, {
        method: 'PATCH',
        body: { isActive: !toggleTarget.isActive },
      });
      setSuccessMsg(`Updated status for @${toggleTarget.username}.`);
      setToggleTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update user.');
      setToggleTarget(null);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/users/staff-assignments', {
        method: 'POST',
        body: {
          displayName: staffName.trim(),
          businessUnitCode: staffBu || null,
          responsibility: responsibility.trim(),
        },
      });
      setStaffName('');
      setResponsibility('');
      setSuccessMsg('Operational staff assignment saved.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save staff assignment.');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Users &amp; Family Staff Assignments</h2>
        <p className="text-sm text-slate-600">
          Application login accounts and operational family responsibilities are managed separately.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {successMsg}
        </div>
      )}

      {/* Application Users */}
      <section className="space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Application Login Accounts</h3>

        {canManageUsers && (
          <form
            onSubmit={handleCreateUser}
            className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
          >
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (8+ chars)"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as RoleCode)}
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            >
              <option value="STAFF">Staff</option>
              <option value="VIEWER">Viewer</option>
              <option value="ADMIN">Administrator</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <UserPlus className="h-4 w-4" />
              Add User
            </button>
          </form>
        )}

        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Business Units</th>
                <th className="px-4 py-3">Status</th>
                {canManageUsers && <th className="px-4 py-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    Loading users…
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{u.fullName}</p>
                      <p className="text-xs text-slate-500">@{u.username}</p>
                    </td>
                    <td className="px-4 py-3">{u.roles.map((r) => r.name).join(', ')}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {u.businessUnitAccess
                        .filter((a) => a.canRead)
                        .map((a) => a.businessUnitName || a.businessUnitCode)
                        .join(', ') || 'None'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          u.isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {u.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {canManageUsers && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setToggleTarget(u)}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {u.isActive ? 'Deactivate' : 'Reactivate'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Operational Staff Assignments */}
      <section className="space-y-4">
        <h3 className="text-base font-semibold text-slate-900">
          Operational Responsibilities (No Login Required)
        </h3>

        {canManageStaff && (
          <form
            onSubmit={handleCreateStaff}
            className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
          >
            <input
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Family Member (e.g., Mother)"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <select
              value={staffBu}
              onChange={(e) => setStaffBu(e.target.value as BusinessUnitCode | '')}
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            >
              <option value="KARINDERYA">Karinderya</option>
              <option value="SARI_SARI_STORE">Sari-Sari Store</option>
              <option value="">Shared / General</option>
            </select>
            <input
              type="text"
              required
              value={responsibility}
              onChange={(e) => setResponsibility(e.target.value)}
              placeholder="Operational responsibility"
              className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <Briefcase className="h-4 w-4" />
              Save Assignment
            </button>
          </form>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {staff.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <p className="font-semibold text-slate-900">{item.displayName}</p>
              <p className="mt-1 text-sm text-slate-700">{item.responsibility}</p>
              <p className="mt-2 text-xs text-slate-500">
                {item.businessUnit ? item.businessUnit.name : 'Shared / General'}
              </p>
            </div>
          ))}
        </div>
      </section>

      <ActionModal
        open={Boolean(toggleTarget)}
        title={
          toggleTarget
            ? `${toggleTarget.isActive ? 'Deactivate' : 'Reactivate'} @${toggleTarget.username}`
            : ''
        }
        description={
          toggleTarget
            ? `Are you sure you want to ${
                toggleTarget.isActive ? 'deactivate' : 'reactivate'
              } ${toggleTarget.fullName}'s account?`
            : undefined
        }
        confirmLabel={toggleTarget?.isActive ? 'Deactivate' : 'Reactivate'}
        danger={Boolean(toggleTarget?.isActive)}
        onCancel={() => setToggleTarget(null)}
        onConfirm={handleConfirmToggleActive}
      />
    </div>
  );
}
