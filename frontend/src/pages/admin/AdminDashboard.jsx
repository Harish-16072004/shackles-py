import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';

export default function AdminDashboard() {
    const [stats, setStats] = useState(null);
    const [error, setError] = useState('');

    const loadStats = useCallback(async () => {
        try {
            const data = await api.getDashboardStats();
            setStats(data);
            setError('');
        } catch (err) {
            setError(err.message || 'Failed to load dashboard statistics.');
        }
    }, []);

    useEffect(() => {
        loadStats();
        const interval = setInterval(loadStats, 60000);
        return () => clearInterval(interval);
    }, [loadStats]);

    const activeYear = stats?.active_year || import.meta.env.VITE_ACTIVE_YEAR || 2026;
    const totalRegistrations = stats?.total_registered_participants ?? stats?.total_users ?? 0;
    const verifiedPayments = stats?.verified_payments ?? 0;
    const pendingPayments = stats?.pending_payments ?? 0;
    const generalOnly = stats?.general_only ?? 0;
    const workshopOnly = stats?.workshop_only ?? 0;
    const bothTypes = stats?.both_types ?? 0;
    const kitsIssued = stats?.kits_issued ?? 0;
    const totalAccommodations = stats?.total_accommodations ?? 0;
    const maleAccommodations = stats?.male_accommodations ?? 0;
    const femaleAccommodations = stats?.female_accommodations ?? 0;

    const events = Array.isArray(stats?.events) ? stats.events : [];
    const workshopEvents = events.filter(
        (ev) =>
            (ev.name || '').toLowerCase().includes('workshop') ||
            (ev.category || '').toUpperCase() === 'WORKSHOP'
    );
    const technicalEvents = events.filter((ev) => {
        const type = (ev.type || '').toUpperCase();
        return type === 'TECHNICAL' && !(ev.name || '').toLowerCase().includes('workshop');
    });
    const nonTechnicalEvents = events.filter((ev) => {
        const type = (ev.type || '').toUpperCase();
        return type === 'NON-TECHNICAL' && !(ev.name || '').toLowerCase().includes('workshop');
    });
    const specialEvents = events.filter((ev) => {
        const type = (ev.type || '').toUpperCase();
        return type === 'SPECIAL' && !(ev.name || '').toLowerCase().includes('workshop');
    });
    const maxRegistrations = Math.max(1, ...events.map((ev) => ev.registration_count || 0));

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="max-w-7xl mx-auto">
                {/* Header */}
                <div className="mb-8 md:mb-12">
                    <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900">
                        Admin Dashboard
                    </h1>
                    <p className="text-gray-600 mt-2 text-sm sm:text-base">
                        SHACKLES {activeYear} Statistics &amp; Management
                    </p>
                </div>

                {error && (
                    <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        {error}
                    </div>
                )}

                {/* Overview Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 mb-8">
                    {/* Total Registrations */}
                    <div className="bg-white rounded-lg shadow-md p-4 sm:p-6 border-l-4 border-cyan-500">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-gray-600 font-semibold text-sm uppercase tracking-wide">
                                Total Registrations
                            </h3>
                            <div className="bg-cyan-100 p-3 rounded-lg">
                                <svg className="w-6 h-6 text-cyan-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" />
                                </svg>
                            </div>
                        </div>
                        <p className="text-3xl sm:text-4xl font-bold text-gray-900">{totalRegistrations}</p>
                    </div>

                    {/* Verified Payments */}
                    <div className="bg-white rounded-lg shadow-md p-4 sm:p-6 border-l-4 border-green-500">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-gray-600 font-semibold text-sm uppercase tracking-wide">
                                Verified Payments
                            </h3>
                            <div className="bg-green-100 p-3 rounded-lg">
                                <svg className="w-6 h-6 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path
                                        fillRule="evenodd"
                                        d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                        clipRule="evenodd"
                                    />
                                </svg>
                            </div>
                        </div>
                        <p className="text-3xl sm:text-4xl font-bold text-gray-900">{verifiedPayments}</p>
                    </div>

                    {/* Pending Payments */}
                    <div className="bg-white rounded-lg shadow-md p-4 sm:p-6 border-l-4 border-orange-500">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-gray-600 font-semibold text-sm uppercase tracking-wide">
                                Pending Payments Verification
                            </h3>
                            <div className="bg-orange-100 p-3 rounded-lg">
                                <svg className="w-6 h-6 text-orange-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path
                                        fillRule="evenodd"
                                        d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v3.586L7.707 9.293a1 1 0 00-1.414 1.414l3 3a1 1 0 001.414 0l3-3a1 1 0 00-1.414-1.414L11 10.586V7z"
                                        clipRule="evenodd"
                                    />
                                </svg>
                            </div>
                        </div>
                        <p className="text-3xl sm:text-4xl font-bold text-gray-900">{pendingPayments}</p>
                    </div>
                </div>

                {/* Pass Mix Cards */}
                <div className="mb-8">
                    <h2 className="text-lg font-bold text-gray-900 mb-4">Registration Types</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                        {/* General Only */}
                        <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-blue-500">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-gray-600 font-semibold text-sm uppercase tracking-wide">
                                    General Only
                                </h3>
                                <div className="bg-blue-100 p-3 rounded-lg">
                                    <svg className="w-6 h-6 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                                        <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v2h8v-2zM16 11a2 2 0 100-4 2 2 0 000 4z" />
                                    </svg>
                                </div>
                            </div>
                            <p className="text-4xl font-bold text-gray-900">{generalOnly}</p>
                        </div>

                        {/* Workshop Only */}
                        <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-yellow-500">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-gray-600 font-semibold text-sm uppercase tracking-wide">
                                    Workshop Only
                                </h3>
                                <div className="bg-yellow-100 p-3 rounded-lg">
                                    <svg className="w-6 h-6 text-yellow-600" fill="currentColor" viewBox="0 0 20 20">
                                        <path
                                            fillRule="evenodd"
                                            d="M4 4a2 2 0 00-2 2v4a2 2 0 002 2V6h10a2 2 0 00-2-2H4zm2 6a2 2 0 012-2h8a2 2 0 012 2v4a2 2 0 01-2 2H8a2 2 0 01-2-2v-4zm6 4a2 2 0 100-4 2 2 0 000 4z"
                                            clipRule="evenodd"
                                        />
                                    </svg>
                                </div>
                            </div>
                            <p className="text-4xl font-bold text-gray-900">{workshopOnly}</p>
                        </div>

                        {/* Both */}
                        <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-pink-500">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-gray-600 font-semibold text-sm uppercase tracking-wide">
                                    Combo (Both)
                                </h3>
                                <div className="bg-pink-100 p-3 rounded-lg">
                                    <svg className="w-6 h-6 text-pink-600" fill="currentColor" viewBox="0 0 20 20">
                                        <path
                                            fillRule="evenodd"
                                            d="M5.5 13a3.5 3.5 0 01-.369-6.98 4 4 0 117.753-1.3A4.5 4.5 0 1113.5 13H11V9.413l1.293 1.293a1 1 0 001.414-1.414l-3-3a1 1 0 00-1.414 0l-3 3a1 1 0 001.414 1.414L9 9.414V13H5.5z"
                                            clipRule="evenodd"
                                        />
                                    </svg>
                                </div>
                            </div>
                            <p className="text-4xl font-bold text-gray-900">{bothTypes}</p>
                        </div>
                    </div>
                </div>

                {/* Logistics Cards */}
                <div className="mb-8">
                    <h2 className="text-lg font-bold text-gray-900 mb-4">Logistics &amp; Kit Distribution</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                        {/* Kits Issued */}
                        <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-teal-500">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-gray-600 font-semibold text-sm uppercase tracking-wide">
                                    Kits Issued
                                </h3>
                                <div className="bg-teal-100 p-3 rounded-lg">
                                    <svg className="w-6 h-6 text-teal-600" fill="currentColor" viewBox="0 0 20 20">
                                        <path d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm12 12H4V5h12v10z" />
                                    </svg>
                                </div>
                            </div>
                            <p className="text-4xl font-bold text-gray-900">{kitsIssued}</p>
                        </div>

                        {/* Total Accommodations */}
                        <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-indigo-500">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-gray-600 font-semibold text-sm uppercase tracking-wide">
                                    Total Accommodations
                                </h3>
                                <div className="bg-indigo-100 p-3 rounded-lg">
                                    <svg className="w-6 h-6 text-indigo-600" fill="currentColor" viewBox="0 0 20 20">
                                        <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
                                    </svg>
                                </div>
                            </div>
                            <p className="text-4xl font-bold text-gray-900">{totalAccommodations}</p>
                        </div>

                        {/* Male Accommodations */}
                        <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-blue-500">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-gray-600 font-semibold text-sm uppercase tracking-wide">
                                    Male
                                </h3>
                                <div className="bg-blue-100 p-3 rounded-lg">
                                    <svg className="w-6 h-6 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                                        <path d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" />
                                    </svg>
                                </div>
                            </div>
                            <p className="text-4xl font-bold text-gray-900">{maleAccommodations}</p>
                        </div>

                        {/* Female Accommodations */}
                        <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-pink-500">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-gray-600 font-semibold text-sm uppercase tracking-wide">
                                    Female
                                </h3>
                                <div className="bg-pink-100 p-3 rounded-lg">
                                    <svg className="w-6 h-6 text-pink-600" fill="currentColor" viewBox="0 0 20 20">
                                        <path d="M10 1a4.5 4.5 0 110 9A4.5 4.5 0 0110 1zM2 19.5A5.5 5.5 0 1118 19.5H2z" />
                                    </svg>
                                </div>
                            </div>
                            <p className="text-4xl font-bold text-gray-900">{femaleAccommodations}</p>
                        </div>
                    </div>
                </div>

                {/* Quick Actions Section */}
                <div className="mt-8 md:mt-12">
                    <h2 className="text-lg font-bold text-gray-900 mb-4 sm:mb-6">Quick Actions</h2>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                        <Link
                            to="/admin/users"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-blue-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6 sm:w-8 sm:h-8 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M10.5 1.5H5.75A2.25 2.25 0 003.5 3.75v12.5A2.25 2.25 0 005.75 18.5h8.5a2.25 2.25 0 002.25-2.25V6.75M10.5 1.5v5.25m0 0H6M10.5 6.75h4.5" />
                                    <path d="M7 11h6M7 14h6" />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">Manage Users</p>
                        </Link>

                        <Link
                            to="/admin/events"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-purple-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6 sm:w-8 sm:h-8 text-purple-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path
                                        fillRule="evenodd"
                                        d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v2h16V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h12a1 1 0 100-2H6z"
                                        clipRule="evenodd"
                                    />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">Manage Events</p>
                        </Link>

                        <Link
                            to="/admin/event-registrations"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-green-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6 sm:w-8 sm:h-8 text-green-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M5.5 13a3.5 3.5 0 01-.369-6.98 4 4 0 117.753-1.3A4.5 4.5 0 1113.5 13H11V9.413l1.293 1.293a1 1 0 001.414-1.414l-3-3a1 1 0 00-1.414 0l-3 3a1 1 0 001.414 1.414L9 9.414V13H5.5z" />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">View Registrations</p>
                        </Link>

                        <Link
                            to="/admin/payments"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-orange-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6 sm:w-8 sm:h-8 text-orange-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M4 4a2 2 0 00-2 2v4a2 2 0 002 2V6h10a2 2 0 00-2-2H4zm2 6a2 2 0 012-2h8a2 2 0 012 2v4a2 2 0 01-2 2H8a2 2 0 01-2-2v-4zm6 4a1 1 0 100-2 1 1 0 000 2z" />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">Verify Payments</p>
                        </Link>

                        <Link
                            to="/admin/onspot-registration"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-emerald-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6 sm:w-8 sm:h-8 text-emerald-700" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M10 2a6 6 0 00-6 6v2H3a1 1 0 000 2h14a1 1 0 100-2h-1V8a6 6 0 00-6-6zm-3 8V8a3 3 0 116 0v2H7zm-1 3a1 1 0 011-1h6a1 1 0 011 1v2H6v-2z" />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">On-Spot Console</p>
                        </Link>

                        <Link
                            to="/admin/accommodations"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-pink-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6 sm:w-8 sm:h-8 text-pink-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">Accommodations</p>
                        </Link>

                        <Link
                            to="/admin/messages"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-indigo-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6 sm:w-8 sm:h-8 text-indigo-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" />
                                    <path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">Contact Messages</p>
                        </Link>

                        <Link
                            to="/admin/scanner"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-cyan-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6 sm:w-8 sm:h-8 text-cyan-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M3 4a1 1 0 011-1h3a1 1 0 011 1v3a1 1 0 11-2 0V5H4a1 1 0 01-1-1zm11-1a1 1 0 100 2h1v2a1 1 0 102 0V4a1 1 0 00-1-1h-2zM3 14a1 1 0 00-1 1v2a1 1 0 001 1h2a1 1 0 100-2H4v-1a1 1 0 00-1-1zm14 0a1 1 0 00-1 1v1h-1a1 1 0 100 2h2a1 1 0 001-1v-2a1 1 0 00-1-1z" />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">QR Scanner</p>
                        </Link>

                        <Link
                            to="/admin/users?kit=ISSUED"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-red-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6 sm:w-8 sm:h-8 text-red-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M4 4a2 2 0 012-2h4l2 2h4a2 2 0 012 2v6a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">Kit Distribution</p>
                        </Link>

                        <Link
                            to="/admin/id-cards"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-rose-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg
                                    className="w-6 h-6 sm:w-8 sm:h-8 text-rose-600"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    viewBox="0 0 24 24"
                                >
                                    <rect x="3" y="4" width="18" height="16" rx="2" />
                                    <circle cx="9" cy="10" r="2" />
                                    <path d="M15 8h2M15 12h2M6 16h12" strokeLinecap="round" />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">ID Card Generator</p>
                        </Link>

                        <Link
                            to="/admin/audit-logs"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-gray-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6 sm:w-8 sm:h-8 text-gray-700" fill="currentColor" viewBox="0 0 20 20">
                                    <path
                                        fillRule="evenodd"
                                        d="M10 2a1 1 0 011 1v1h5a1 1 0 011 1v12a1 1 0 01-1 1H4a1 1 0 01-1-1V5a1 1 0 011-1h5V3a1 1 0 011-1zm-4 7a1 1 0 000 2h8a1 1 0 100-2H6zm0 4a1 1 0 000 2h5a1 1 0 100-2H6z"
                                        clipRule="evenodd"
                                    />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">Audit Logs</p>
                        </Link>

                        <Link
                            to="/admin/marking"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-violet-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6 sm:w-8 sm:h-8 text-violet-700" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M5 3a2 2 0 00-2 2v12a1 1 0 001.447.894L10 15.118l5.553 2.776A1 1 0 0017 17V5a2 2 0 00-2-2H5zm2 4a1 1 0 000 2h6a1 1 0 100-2H7zm0 4a1 1 0 000 2h3a1 1 0 100-2H7z" />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">Marking &amp; Scoring</p>
                        </Link>

                        <Link
                            to="/admin/liveDashboard"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-lime-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6 sm:w-8 sm:h-8 text-lime-700" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M3 3a1 1 0 000 2h14a1 1 0 100-2H3zm2 4a1 1 0 00-1 1v8a1 1 0 001 1h10a1 1 0 001-1V8a1 1 0 00-1-1H5zm1 7l2.2-2.2 1.8 1.8 3.2-3.2 1.4 1.4-4.6 4.6-1.8-1.8L7 16l-1-1z" />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">Live Dashboard</p>
                        </Link>

                        <Link
                            to="/admin/staff-management"
                            className="bg-white rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow text-center"
                        >
                            <div className="bg-yellow-100 w-12 h-12 sm:w-16 sm:h-16 rounded-lg flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6 sm:w-8 sm:h-8 text-yellow-600" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z" />
                                </svg>
                            </div>
                            <p className="text-gray-900 font-semibold text-sm">Volunteer Assignment</p>
                        </Link>
                    </div>
                </div>

                {/* Event-wise Registrations */}
                <div className="mt-8 md:mt-12">
                    <h2 className="text-lg font-bold text-gray-900 mb-4 sm:mb-6">
                        Event-wise Registrations
                    </h2>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                        {[
                            { title: 'Technical Events', items: technicalEvents, empty: 'No technical events found.' },
                            { title: 'Non-Technical Events', items: nonTechnicalEvents, empty: 'No non-technical events found.' },
                            { title: 'Special Events', items: specialEvents, empty: 'No special events found.' },
                            { title: 'Workshops', items: workshopEvents, empty: 'No workshops found.' },
                        ].map((section) => (
                            <div key={section.title} className="bg-white rounded-lg shadow-md p-4 sm:p-6">
                                <h3 className="text-md font-bold text-gray-900 mb-4">{section.title}</h3>
                                <div className="space-y-4">
                                    {section.items.length === 0 && (
                                        <p className="text-gray-500 text-sm">{section.empty}</p>
                                    )}
                                    {section.items.map((ev) => {
                                        const count = ev.registration_count || 0;
                                        const width = Math.round((count / maxRegistrations) * 100);
                                        return (
                                            <div key={ev.id} className="flex items-center gap-2 sm:gap-4">
                                                <div className="w-24 sm:w-48 text-xs sm:text-sm font-medium text-gray-700 truncate">
                                                    {ev.name}
                                                </div>
                                                <div className="flex-1">
                                                    <div className="h-3 bg-gray-100 rounded-full">
                                                        <div
                                                            className="h-3 bg-blue-500 rounded-full"
                                                            style={{ width: `${width}%` }}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="w-12 text-right text-sm font-semibold text-gray-900">
                                                    {count}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
