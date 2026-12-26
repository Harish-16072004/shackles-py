import { useEffect, useState } from 'react';
import { api } from '../../api/client';

export default function AdminStaffManagement() {
    const [activeTab, setActiveTab] = useState('list');
    const [staffUsers, setStaffUsers] = useState([]);
    const [events, setEvents] = useState([]);
    const [message, setMessage] = useState(null);
    const [submitting, setSubmitting] = useState(false);

    const [createForm, setCreateForm] = useState({
        email: '',
        password: '',
        first_name: '',
        last_name: '',
        phone: '',
        role: 'VOLUNTEER',
    });

    const [assignForm, setAssignForm] = useState({ user_id: '', event_id: '', staff_role: 'COORDINATOR' });

    const loadAll = async () => {
        const [coordinators, volunteers, evs] = await Promise.all([
            api.listAdminUsers({ role: 'COORDINATOR', limit: 200 }).catch(() => ({ items: [] })),
            api.listAdminUsers({ role: 'VOLUNTEER', limit: 200 }).catch(() => ({ items: [] })),
            api.listEvents().catch(() => []),
        ]);
        setStaffUsers([...(coordinators.items || []), ...(volunteers.items || [])]);
        setEvents(Array.isArray(evs) ? evs : []);
    };

    useEffect(() => {
        loadAll();
    }, []);

    const handleCreate = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        setMessage(null);
        try {
            await api.createStaff(createForm);
            setMessage({ type: 'success', text: `Created ${createForm.role} account for ${createForm.email}` });
            setCreateForm({ email: '', password: '', first_name: '', last_name: '', phone: '', role: 'VOLUNTEER' });
            await loadAll();
        } catch (err) {
            setMessage({ type: 'error', text: err.message || 'Failed to create staff account.' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleAssign = async (e) => {
        e.preventDefault();
        if (!assignForm.user_id || !assignForm.event_id) return;
        setSubmitting(true);
        setMessage(null);
        try {
            const chosen = staffUsers.find((u) => u.id === assignForm.user_id);
            const roleToAssign = assignForm.staff_role || (chosen?.role === 'VOLUNTEER' ? 'VOLUNTEER' : 'COORDINATOR');
            await api.assignEventStaff(assignForm.event_id, assignForm.user_id, roleToAssign);
            setMessage({ type: 'success', text: 'Staff member assigned to event successfully.' });
            setAssignForm({ user_id: '', event_id: '', staff_role: 'COORDINATOR' });
        } catch (err) {
            setMessage({ type: 'error', text: err.message || 'Failed to assign staff.' });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="max-w-7xl mx-auto">
                <h1 className="text-3xl font-bold text-gray-900 mb-2">Volunteer Management</h1>
                <p className="text-gray-600 mb-6">
                    Create, manage, and assign volunteers and coordinators to events
                </p>

                {message && (
                    <div
                        className={`mb-6 p-4 rounded-lg text-sm font-medium ${
                            message.type === 'success'
                                ? 'bg-green-50 border border-green-200 text-green-800'
                                : 'bg-red-50 border border-red-200 text-red-800'
                        }`}
                    >
                        {message.text}
                    </div>
                )}

                <div className="mb-6 flex flex-wrap gap-2 border-b border-gray-200">
                    {[
                        { id: 'list', label: `Volunteers (${staffUsers.length})` },
                        { id: 'create', label: 'Create Volunteer' },
                        { id: 'assign', label: 'Assign to Event' },
                    ].map((t) => (
                        <button
                            type="button"
                            key={t.id}
                            onClick={() => setActiveTab(t.id)}
                            className={`cursor-pointer px-4 py-2 font-semibold ${
                                activeTab === t.id
                                    ? 'text-blue-600 border-b-2 border-blue-600'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                {activeTab === 'list' && (
                    <div className="bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                                <tr>
                                    <th className="px-4 py-3">Name</th>
                                    <th className="px-4 py-3">Email</th>
                                    <th className="px-4 py-3">Phone</th>
                                    <th className="px-4 py-3">Role</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {staffUsers.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="px-4 py-10 text-center text-gray-500">
                                            No staff accounts found.
                                        </td>
                                    </tr>
                                ) : (
                                    staffUsers.map((u) => (
                                        <tr key={u.id}>
                                            <td className="px-4 py-3 font-semibold text-gray-900">
                                                {u.first_name} {u.last_name}
                                            </td>
                                            <td className="px-4 py-3 text-gray-700">{u.email}</td>
                                            <td className="px-4 py-3 text-gray-700">{u.phone}</td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                                        u.role === 'COORDINATOR'
                                                            ? 'bg-purple-100 text-purple-700'
                                                            : 'bg-blue-100 text-blue-700'
                                                    }`}
                                                >
                                                    {u.role}
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}

                {activeTab === 'create' && (
                    <form
                        onSubmit={handleCreate}
                        className="max-w-xl bg-white border border-gray-200 rounded-xl p-6 shadow-xs space-y-4"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <input
                                required
                                placeholder="First Name"
                                value={createForm.first_name}
                                onChange={(e) => setCreateForm({ ...createForm, first_name: e.target.value })}
                                className="input-field"
                            />
                            <input
                                required
                                placeholder="Last Name"
                                value={createForm.last_name}
                                onChange={(e) => setCreateForm({ ...createForm, last_name: e.target.value })}
                                className="input-field"
                            />
                        </div>
                        <input
                            required
                            type="email"
                            placeholder="Email"
                            value={createForm.email}
                            onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                            className="input-field"
                        />
                        <input
                            required
                            placeholder="Phone"
                            value={createForm.phone}
                            onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                            className="input-field"
                        />
                        <input
                            required
                            type="password"
                            minLength={8}
                            placeholder="Password"
                            value={createForm.password}
                            onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                            className="input-field"
                        />
                        <select
                            value={createForm.role}
                            onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                            className="input-field bg-white"
                        >
                            <option value="VOLUNTEER">VOLUNTEER</option>
                            <option value="COORDINATOR">COORDINATOR</option>
                        </select>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="px-6 py-2.5 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 cursor-pointer"
                        >
                            {submitting ? 'Creating...' : 'Create Account'}
                        </button>
                    </form>
                )}

                {activeTab === 'assign' && (
                    <form
                        onSubmit={handleAssign}
                        className="max-w-xl bg-white border border-gray-200 rounded-xl p-6 shadow-xs space-y-4"
                    >
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Staff Member
                            </label>
                            <select
                                required
                                value={assignForm.user_id}
                                onChange={(e) => setAssignForm({ ...assignForm, user_id: e.target.value })}
                                className="input-field bg-white"
                            >
                                <option value="">Select staff member...</option>
                                {staffUsers.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.first_name} {u.last_name} ({u.role})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Event</label>
                            <select
                                required
                                value={assignForm.event_id}
                                onChange={(e) => setAssignForm({ ...assignForm, event_id: e.target.value })}
                                className="input-field bg-white"
                            >
                                <option value="">Select event...</option>
                                {events.map((ev) => (
                                    <option key={ev.id} value={ev.id}>
                                        {ev.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="px-6 py-2.5 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 cursor-pointer"
                        >
                            {submitting ? 'Assigning...' : 'Assign to Event'}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}
