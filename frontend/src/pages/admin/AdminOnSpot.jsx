import { useEffect, useState } from 'react';
import { api } from '../../api/client';

export default function AdminOnSpot() {
    const [tab, setTab] = useState('verify');
    const [profiles, setProfiles] = useState([]);
    const [payments, setPayments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [busyId, setBusyId] = useState(null);

    const loadAll = async () => {
        setLoading(true);
        setError('');
        try {
            const [profRes, payRes] = await Promise.all([
                api.listOnSpotProfiles().catch(() => []),
                api.listAdminPayments('', 'ON_SPOT').catch((err) => {
                    setError(err.message || 'Failed to load on-spot payments.');
                    return [];
                }),
            ]);
            setProfiles(Array.isArray(profRes) ? profRes : []);
            setPayments(Array.isArray(payRes) ? payRes : []);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAll();
    }, []);

    const handleAction = async (userId, action) => {
        let rejection_reason;
        if (action === 'REJECT') {
            const input = window.prompt('Enter rejection reason:');
            rejection_reason = input ? input.trim() : '';
            if (!rejection_reason) return;
        }
        setBusyId(userId);
        setError('');
        try {
            await api.verifyPayment(userId, {
                action,
                rejection_reason: action === 'REJECT' ? rejection_reason : undefined,
            });
            await loadAll();
        } catch (err) {
            setError(err.message || 'Action failed.');
        } finally {
            setBusyId(null);
        }
    };

    const pendingCount = payments.filter((p) => p.status === 'PENDING').length;
    const verifiedCount = payments.filter((p) => p.status === 'VERIFIED').length;
    const rejectedCount = payments.filter((p) => p.status === 'REJECTED').length;
    const cashCount = payments.filter((p) => p.payment_channel === 'CASH').length;
    const onlineCount = payments.filter((p) => p.payment_channel !== 'CASH').length;

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="max-w-7xl mx-auto space-y-6">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
                        On-Spot Registration Console
                    </h1>
                    <p className="text-sm text-gray-600 mt-1">
                        Verify payments and manage the on-spot participant lifecycle.
                    </p>
                </div>

                {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        {error}
                    </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                    <div className="bg-white rounded-lg border p-4">
                        <p className="text-xs text-gray-500 uppercase">Total</p>
                        <p className="text-2xl font-bold text-gray-900">{payments.length}</p>
                    </div>
                    <div className="bg-white rounded-lg border p-4">
                        <p className="text-xs text-gray-500 uppercase">Pending</p>
                        <p className="text-2xl font-bold text-amber-600">{pendingCount}</p>
                    </div>
                    <div className="bg-white rounded-lg border p-4">
                        <p className="text-xs text-gray-500 uppercase">Verified</p>
                        <p className="text-2xl font-bold text-green-600">{verifiedCount}</p>
                    </div>
                    <div className="bg-white rounded-lg border p-4">
                        <p className="text-xs text-gray-500 uppercase">Rejected</p>
                        <p className="text-2xl font-bold text-red-600">{rejectedCount}</p>
                    </div>
                    <div className="bg-white rounded-lg border p-4">
                        <p className="text-xs text-gray-500 uppercase">Cash</p>
                        <p className="text-2xl font-bold text-blue-700">{cashCount}</p>
                    </div>
                    <div className="bg-white rounded-lg border p-4">
                        <p className="text-xs text-gray-500 uppercase">Online</p>
                        <p className="text-2xl font-bold text-purple-700">{onlineCount}</p>
                    </div>
                </div>

                <div className="flex gap-2">
                    {[
                        { key: 'verify', label: `Verify Payments (${payments.length})` },
                        { key: 'users', label: `Kiosk Profiles (${profiles.length})` },
                    ].map((item) => (
                        <button
                            type="button"
                            key={item.key}
                            onClick={() => setTab(item.key)}
                            className={`px-4 py-2 rounded-full text-sm font-semibold border cursor-pointer ${
                                tab === item.key
                                    ? 'bg-gray-900 text-white border-gray-900'
                                    : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
                            }`}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>

                <div className="bg-white rounded-xl border p-4 sm:p-6">
                    {tab === 'verify' ? (
                        <div className="overflow-auto border rounded-lg">
                            <table className="min-w-full text-sm">
                                <thead className="bg-gray-100 text-gray-700">
                                    <tr>
                                        <th className="text-left px-3 py-2">Participant</th>
                                        <th className="text-left px-3 py-2">Channel</th>
                                        <th className="text-left px-3 py-2">Txn ID</th>
                                        <th className="text-left px-3 py-2">Amount</th>
                                        <th className="text-left px-3 py-2">Status</th>
                                        <th className="text-left px-3 py-2">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr>
                                            <td colSpan={6} className="px-3 py-4 text-gray-500">
                                                Loading...
                                            </td>
                                        </tr>
                                    ) : payments.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} className="px-3 py-4 text-gray-500">
                                                No on-spot payments found.
                                            </td>
                                        </tr>
                                    ) : (
                                        payments.map((p) => (
                                            <tr key={p.id} className="border-t">
                                                <td className="px-3 py-3 text-xs">
                                                    <div className="font-semibold text-gray-900">
                                                        {p.user
                                                            ? `${p.user.first_name || ''} ${p.user.last_name || ''}`.trim()
                                                            : p.user_id}
                                                    </div>
                                                    <div className="text-gray-500">{p.user?.email}</div>
                                                </td>
                                                <td className="px-3 py-3 text-xs font-medium">{p.payment_channel}</td>
                                                <td className="px-3 py-3 font-mono text-xs">{p.transaction_id}</td>
                                                <td className="px-3 py-3 text-xs">₹{p.amount}</td>
                                                <td className="px-3 py-3 text-xs font-semibold">{p.status}</td>
                                                <td className="px-3 py-3">
                                                    {p.status === 'PENDING' ? (
                                                        <div className="flex gap-2">
                                                            <button
                                                                type="button"
                                                                disabled={busyId === p.user_id}
                                                                onClick={() => handleAction(p.user_id, 'APPROVE')}
                                                                className="rounded bg-green-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50 cursor-pointer"
                                                            >
                                                                Approve
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={busyId === p.user_id}
                                                                onClick={() => handleAction(p.user_id, 'REJECT')}
                                                                className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                                                            >
                                                                Reject
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <span className="text-xs text-gray-400">
                                                            {p.user?.shackles_id || '--'}
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="overflow-auto border rounded-lg">
                            <table className="min-w-full text-sm">
                                <thead className="bg-gray-100 text-gray-700">
                                    <tr>
                                        <th className="text-left px-3 py-2">User ID</th>
                                        <th className="text-left px-3 py-2">Station</th>
                                        <th className="text-left px-3 py-2">Device</th>
                                        <th className="text-left px-3 py-2">Notes</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr>
                                            <td colSpan={4} className="px-3 py-4 text-gray-500">
                                                Loading...
                                            </td>
                                        </tr>
                                    ) : profiles.length === 0 ? (
                                        <tr>
                                            <td colSpan={4} className="px-3 py-4 text-gray-500">
                                                No kiosk profiles recorded yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        profiles.map((p) => (
                                            <tr key={p.id} className="border-t">
                                                <td className="px-3 py-3 font-mono text-xs">{p.user_id}</td>
                                                <td className="px-3 py-3 text-xs">{p.station_id || '--'}</td>
                                                <td className="px-3 py-3 text-xs">{p.device_id || '--'}</td>
                                                <td className="px-3 py-3 text-xs">{p.notes || '--'}</td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
