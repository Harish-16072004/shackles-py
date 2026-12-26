import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { safeHref } from '../../lib/safeHref';
import { Pagination } from '../../components/ui/Pagination';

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

export default function AdminUsers() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [regType, setRegType] = useState(searchParams.get('type') || '');
    const [paymentStatus, setPaymentStatus] = useState(searchParams.get('payment') || '');
    const [kitStatus, setKitStatus] = useState(searchParams.get('kit') || '');
    const [sort, setSort] = useState(searchParams.get('sort') || 'date-desc');
    const [page, setPage] = useState(Number(searchParams.get('page') || 1));

    const [data, setData] = useState({ items: [], total: 0, page: 1, pages: 1, summary: {} });
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.listAdminUsers({
                registration_type: regType || undefined,
                payment_status: paymentStatus || undefined,
                kit_status: kitStatus || undefined,
                sort,
                page,
                limit: 25,
            });
            setData(res);
        } finally {
            setLoading(false);
        }
    }, [regType, paymentStatus, kitStatus, sort, page]);

    useEffect(() => {
        load();
    }, [load]);

    const applyFilters = (e) => {
        e.preventDefault();
        setPage(1);
        const params = new URLSearchParams();
        if (regType) params.set('type', regType);
        if (paymentStatus) params.set('payment', paymentStatus);
        if (kitStatus) params.set('kit', kitStatus);
        if (sort !== 'date-desc') params.set('sort', sort);
        setSearchParams(params);
    };

    const resetFilters = () => {
        setRegType('');
        setPaymentStatus('');
        setKitStatus('');
        setSort('date-desc');
        setPage(1);
        setSearchParams({});
    };

    const summary = data.summary || {};
    const summaryCards = [
        { label: 'Total Registered', value: summary.total_registered ?? 0 },
        { label: 'Payment Verified', value: summary.verified_payments ?? 0 },
        { label: 'Payment Pending', value: summary.pending_payments ?? 0 },
        { label: 'Payment Rejected', value: summary.rejected_payments ?? 0 },
        { label: 'General Only', value: summary.general_only ?? 0 },
        { label: 'Workshop Only', value: summary.workshop_only ?? 0 },
        { label: 'Both', value: summary.combo ?? 0 },
        { label: 'Kits Issued', value: summary.kits_issued ?? 0 },
    ];

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="max-w-7xl mx-auto space-y-8">
                <div className="flex flex-col gap-2">
                    <h1 className="text-3xl font-bold text-gray-900">User Management</h1>
                    <p className="text-gray-600">Manage participants, payments, and kit status.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {summaryCards.map((card) => (
                        <div key={card.label} className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
                            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{card.label}</p>
                            <p className="mt-2 text-2xl font-bold text-gray-900">{card.value}</p>
                        </div>
                    ))}
                </div>

                <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs flex flex-col gap-3">
                    <form onSubmit={applyFilters} className="flex flex-col md:flex-row gap-3 md:items-center">
                        <div className="flex flex-wrap gap-2 md:flex-nowrap md:w-full">
                            <select
                                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                                value={regType}
                                onChange={(e) => {
                                    setRegType(e.target.value);
                                    setPage(1);
                                }}
                            >
                                <option value="">All types</option>
                                <option value="GENERAL">General</option>
                                <option value="WORKSHOP">Workshop</option>
                                <option value="COMBO">Combo</option>
                            </select>
                            <select
                                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                                value={paymentStatus}
                                onChange={(e) => {
                                    setPaymentStatus(e.target.value);
                                    setPage(1);
                                }}
                            >
                                <option value="">All payment status</option>
                                <option value="PENDING">Pending</option>
                                <option value="VERIFIED">Verified</option>
                                <option value="REJECTED">Rejected</option>
                            </select>
                            <select
                                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                                value={kitStatus}
                                onChange={(e) => {
                                    setKitStatus(e.target.value);
                                    setPage(1);
                                }}
                            >
                                <option value="">All kit status</option>
                                <option value="PENDING">Pending</option>
                                <option value="ISSUED">Issued</option>
                            </select>
                            <select
                                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                                value={sort}
                                onChange={(e) => {
                                    setSort(e.target.value);
                                    setPage(1);
                                }}
                            >
                                <option value="date-desc">Sort by Date (newest)</option>
                                <option value="name-asc">Sort by Name (A-Z)</option>
                                <option value="name-desc">Sort by Name (Z-A)</option>
                                <option value="type">Sort by Type</option>
                            </select>
                        </div>
                        <div className="flex gap-2 md:flex-none">
                            <button
                                type="submit"
                                className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 cursor-pointer"
                            >
                                Apply
                            </button>
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 cursor-pointer"
                            >
                                Reset
                            </button>
                        </div>
                    </form>
                </div>

                <div className="bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-100 text-gray-600 uppercase text-xs">
                                <tr>
                                    <th className="px-4 py-3">Participant ID</th>
                                    <th className="px-4 py-3">Name</th>
                                    <th className="px-4 py-3">Email</th>
                                    <th className="px-4 py-3">Phone</th>
                                    <th className="px-4 py-3">College</th>
                                    <th className="px-4 py-3">Type</th>
                                    <th className="px-4 py-3">Payment</th>
                                    <th className="px-4 py-3">Kit Status</th>
                                    <th className="px-4 py-3">Registered</th>
                                    <th className="px-4 py-3">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {loading ? (
                                    <tr>
                                        <td colSpan={10} className="px-6 py-10 text-center text-gray-500 text-sm">
                                            Loading participants...
                                        </td>
                                    </tr>
                                ) : data.items.length === 0 ? (
                                    <tr>
                                        <td colSpan={10} className="px-6 py-10 text-center text-gray-500 text-sm">
                                            No participants match this filter.
                                        </td>
                                    </tr>
                                ) : (
                                    data.items.map((user) => (
                                        <tr key={user.id} className="hover:bg-gray-50">
                                            <td className="px-4 py-3 align-top text-xs font-mono text-gray-700">
                                                {user.shackles_id || '--'}
                                            </td>
                                            <td className="px-4 py-3 align-top">
                                                <div className="font-semibold text-gray-900">
                                                    {user.first_name} {user.last_name}
                                                </div>
                                                <div className="text-xs text-gray-500">
                                                    {user.department} • Year {user.year_of_study}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 align-top text-gray-700">{user.email}</td>
                                            <td className="px-4 py-3 align-top text-gray-700">{user.phone}</td>
                                            <td className="px-4 py-3 align-top text-gray-700">{user.college_name}</td>
                                            <td className="px-4 py-3 align-top">
                                                <span
                                                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${
                                                        user.registration_type === 'GENERAL'
                                                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                                                            : user.registration_type === 'WORKSHOP'
                                                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                                                              : 'bg-orange-50 text-orange-700 border-orange-200'
                                                    }`}
                                                >
                                                    {user.registration_type}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 align-top">
                                                <div className="text-xs font-semibold text-gray-900">
                                                    {user.payment?.status || 'PENDING'}
                                                </div>
                                                <div className="text-xs text-gray-500">
                                                    ₹ {user.payment?.amount ?? 0}
                                                </div>
                                                {user.payment?.proof_url ? (
                                                    <a
                                                        className="text-xs text-blue-600 font-semibold hover:underline"
                                                        href={safeHref(user.payment.proof_url) || '#'}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                    >
                                                        Proof
                                                    </a>
                                                ) : (
                                                    <span className="text-xs text-red-500">No proof</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 align-top text-xs font-semibold text-gray-900">
                                                {user.kit_status}
                                            </td>
                                            <td className="px-4 py-3 align-top text-xs text-gray-600">
                                                {formatDate(user.created_at)}
                                            </td>
                                            <td className="px-4 py-3 align-top text-xs text-blue-600 font-semibold">
                                                <Link
                                                    className="hover:underline"
                                                    to={`/admin/payments?status=pending&q=${encodeURIComponent(user.email)}`}
                                                >
                                                    Review payment
                                                </Link>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    <div className="px-4 pb-4">
                        <Pagination page={data.page} pages={data.pages} onPageChange={setPage} />
                    </div>
                </div>
            </div>
        </div>
    );
}
