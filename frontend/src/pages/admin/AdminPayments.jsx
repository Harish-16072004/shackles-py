import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { downloadBlob } from '../../lib/downloadBlob';
import { safeHref } from '../../lib/safeHref';

function formatINR(amount) {
    if (amount == null) return '₹0';
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
    }).format(amount);
}

function formatDate(dateStr) {
    if (!dateStr) return '--';
    return new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(new Date(dateStr));
}

export default function AdminPayments() {
    const [searchParams, setSearchParams] = useSearchParams();
    const initial = (searchParams.get('status') || 'PENDING').toUpperCase();
    const qParam = (searchParams.get('q') || '').trim();
    const [activeStatus, setActiveStatus] = useState(
        ['PENDING', 'VERIFIED', 'REJECTED'].includes(initial) ? initial : 'PENDING'
    );
    const [payments, setPayments] = useState([]);
    const [summary, setSummary] = useState({ pending: 0, verified: 0, rejected: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [busyId, setBusyId] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [list, counts] = await Promise.all([
                api.listAdminPayments(activeStatus),
                api.getPaymentsSummary().catch(() => ({ pending: 0, verified: 0, rejected: 0 })),
            ]);
            const raw = Array.isArray(list) ? list : [];
            const filtered = qParam
                ? raw.filter((p) => {
                      const needle = qParam.toLowerCase();
                      return (
                          (p.user?.email || '').toLowerCase().includes(needle) ||
                          (p.user?.first_name || '').toLowerCase().includes(needle) ||
                          (p.user?.last_name || '').toLowerCase().includes(needle) ||
                          (p.transaction_id || '').toLowerCase().includes(needle)
                      );
                  })
                : raw;
            setPayments(filtered);
            setSummary(counts);
        } catch (err) {
            setError(err.message || 'Failed to load payments.');
        } finally {
            setLoading(false);
        }
    }, [activeStatus, qParam]);

    useEffect(() => {
        load();
    }, [load]);

    const selectFilter = (status) => {
        setActiveStatus(status);
        setSearchParams({ status: status.toLowerCase() });
    };

    const handleVerify = async (userId, action) => {
        let rejection_reason;
        if (action === 'REJECT') {
            const input = window.prompt('Enter rejection reason:');
            rejection_reason = input ? input.trim() : '';
            if (!rejection_reason) return;
        }
        setBusyId(userId);
        try {
            await api.verifyPayment(userId, {
                action,
                rejection_reason: action === 'REJECT' ? rejection_reason : undefined,
            });
            await load();
        } catch (err) {
            alert(err.message || 'Action failed');
        } finally {
            setBusyId(null);
        }
    };

    const exportCsv = async () => {
        setError('');
        try {
            const blob = await api.exportPaymentsCsv(activeStatus);
            downloadBlob(blob, `payments-${activeStatus.toLowerCase()}.csv`);
        } catch (err) {
            setError(err.message || 'Export failed.');
        }
    };

    const totalAmount = payments.reduce((sum, p) => sum + (p.amount || 0), 0);

    const filters = [
        { label: `Pending (${summary.pending})`, value: 'PENDING' },
        { label: `Verified (${summary.verified})`, value: 'VERIFIED' },
        { label: `Rejected (${summary.rejected})`, value: 'REJECTED' },
    ];

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="max-w-6xl mx-auto space-y-8">
                {/* Header */}
                <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div className="flex flex-col gap-2">
                        <h1 className="text-3xl font-bold text-gray-900">Payment Verification</h1>
                        <p className="text-gray-600">Review payment proofs and approve participant IDs.</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <Link
                            to="/admin/onspot-registration"
                            className="inline-flex items-center px-4 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                            Open On-Spot Console
                        </Link>
                        <button
                            type="button"
                            onClick={exportCsv}
                            className="inline-flex items-center px-4 py-2 rounded-lg border border-gray-300 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                        >
                            Download {activeStatus.toLowerCase()} CSV
                        </button>
                    </div>
                </div>

                {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        {error}
                    </div>
                )}

                {/* Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Pending</p>
                        <p className="mt-2 text-2xl font-bold text-orange-600">{summary.pending}</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Verified</p>
                        <p className="mt-2 text-2xl font-bold text-green-600">{summary.verified}</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                            Total (filtered)
                        </p>
                        <p className="mt-2 text-2xl font-bold text-gray-900">{payments.length}</p>
                        <p className="text-sm text-gray-500">{formatINR(totalAmount)} total</p>
                    </div>
                </div>

                {/* Filters */}
                <div className="flex flex-wrap gap-3">
                    {filters.map((filter) => {
                        const isActive = filter.value === activeStatus;
                        return (
                            <button
                                type="button"
                                key={filter.value}
                                onClick={() => selectFilter(filter.value)}
                                className={`px-4 py-2 rounded-full text-sm font-semibold border transition-colors cursor-pointer ${
                                    isActive
                                        ? 'bg-gray-900 text-white border-gray-900'
                                        : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
                                }`}
                            >
                                {filter.label}
                            </button>
                        );
                    })}
                </div>

                {/* Payment Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {loading ? (
                        <div className="col-span-full bg-white border border-gray-200 rounded-xl p-10 text-center text-gray-500">
                            Loading payments...
                        </div>
                    ) : payments.length === 0 ? (
                        <div className="col-span-full bg-white border border-gray-200 rounded-xl p-10 text-center text-gray-500">
                            No payments found for this filter.
                        </div>
                    ) : (
                        payments.map((payment) => {
                            const user = payment.user || {};
                            const isPending = payment.status === 'PENDING';
                            const regType = user.registration_type || 'GENERAL';
                            return (
                                <div
                                    key={payment.id}
                                    className="bg-white border border-gray-200 rounded-xl p-5 shadow-xs flex flex-col gap-4"
                                >
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <p className="text-lg font-semibold text-gray-900">
                                                {user.first_name || 'User'} {user.last_name || ''}
                                            </p>
                                            <p className="text-xs text-gray-500">{user.email || payment.user_id}</p>
                                            <p className="text-xs text-gray-500">{user.phone || '--'}</p>
                                        </div>
                                        <span
                                            className={`text-xs font-bold px-3 py-1 rounded-full border ${
                                                regType === 'GENERAL'
                                                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                                                    : regType === 'WORKSHOP'
                                                      ? 'bg-purple-50 text-purple-700 border-purple-200'
                                                      : 'bg-orange-50 text-orange-700 border-orange-200'
                                            }`}
                                        >
                                            {regType}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 text-sm text-gray-700">
                                        <div>
                                            <p className="text-gray-500 text-xs uppercase">College</p>
                                            <p className="font-medium">{user.college_name || '--'}</p>
                                        </div>
                                        <div>
                                            <p className="text-gray-500 text-xs uppercase">Department</p>
                                            <p className="font-medium">
                                                {user.department || '--'} - Year {user.year_of_study || '--'}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-gray-500 text-xs uppercase">Amount</p>
                                            <p className="font-semibold">{formatINR(payment.amount)}</p>
                                        </div>
                                        <div>
                                            <p className="text-gray-500 text-xs uppercase">Registered</p>
                                            <p className="font-medium">{formatDate(user.created_at || payment.created_at)}</p>
                                        </div>
                                        <div>
                                            <p className="text-gray-500 text-xs uppercase">Transaction ID</p>
                                            <p className="font-mono text-xs">{payment.transaction_id || '--'}</p>
                                        </div>
                                        <div>
                                            <p className="text-gray-500 text-xs uppercase">Status</p>
                                            <p className="font-semibold text-gray-900">{payment.status}</p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-3">
                                        {payment.proof_url ? (
                                            <a
                                                className="text-sm font-semibold text-blue-600 hover:underline"
                                                href={safeHref(payment.proof_url) || '#'}
                                                target="_blank"
                                                rel="noreferrer"
                                            >
                                                View payment proof
                                            </a>
                                        ) : (
                                            <span className="text-sm text-red-500">No proof uploaded</span>
                                        )}
                                    </div>

                                    {isPending ? (
                                        <div className="flex gap-3">
                                            <button
                                                type="button"
                                                disabled={busyId === payment.user_id}
                                                onClick={() => handleVerify(payment.user_id, 'APPROVE')}
                                                className="flex-1 bg-green-600 text-white py-2 rounded-lg text-sm font-semibold hover:bg-green-700 transition disabled:opacity-50 cursor-pointer"
                                            >
                                                Verify &amp; Generate ID
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busyId === payment.user_id}
                                                onClick={() => handleVerify(payment.user_id, 'REJECT')}
                                                className="flex-1 bg-white text-red-600 border border-red-200 py-2 rounded-lg text-sm font-semibold hover:bg-red-50 transition disabled:opacity-50 cursor-pointer"
                                            >
                                                Reject
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="space-y-2 text-sm text-gray-600">
                                            <p>
                                                Reviewed on{' '}
                                                {formatDate(payment.verified_at || payment.rejected_at || payment.created_at)}
                                            </p>
                                            <p>Reviewed by {payment.verified_by || '--'}</p>
                                            {user.shackles_id && (
                                                <span className="inline-flex font-mono text-xs bg-gray-900 text-white px-2 py-1 rounded-sm">
                                                    {user.shackles_id}
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
}
