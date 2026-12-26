import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { api } from '../../api/client';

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

export default function AdminAccommodations() {
    const [accommodations, setAccommodations] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.listAdminAccommodations()
            .then((d) => setAccommodations(Array.isArray(d) ? d : []))
            .finally(() => setLoading(false));
    }, []);

    const download = async (gender) => {
        const blob = await api.exportAccommodationsCsv(gender);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `accommodations-${gender.toLowerCase()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const total = accommodations.length;
    const male = accommodations.filter((a) => (a.user_gender || '').toUpperCase() === 'MALE').length;
    const female = accommodations.filter((a) => (a.user_gender || '').toUpperCase() === 'FEMALE').length;

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="max-w-6xl mx-auto space-y-6 sm:space-y-8">
                <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
                            Accommodation Management
                        </h1>
                        <p className="text-gray-600 text-sm sm:text-base">
                            Review participant accommodation requests.
                        </p>
                    </div>
                    <div className="flex gap-2 w-full sm:w-auto">
                        <button
                            type="button"
                            onClick={() => download('MALE')}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-sm font-medium cursor-pointer"
                        >
                            <Download className="w-4 h-4" />
                            Download Male
                        </button>
                        <button
                            type="button"
                            onClick={() => download('FEMALE')}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-pink-600 text-white rounded-lg hover:bg-pink-700 transition text-sm font-medium cursor-pointer"
                        >
                            <Download className="w-4 h-4" />
                            Download Female
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
                        <p className="text-xs font-semibold text-gray-500 uppercase">Total Requests</p>
                        <p className="mt-2 text-2xl font-bold text-gray-900">{total}</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
                        <p className="text-xs font-semibold text-gray-500 uppercase">Male</p>
                        <p className="mt-2 text-2xl font-bold text-gray-900">{male}</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
                        <p className="text-xs font-semibold text-gray-500 uppercase">Female</p>
                        <p className="mt-2 text-2xl font-bold text-gray-900">{female}</p>
                    </div>
                </div>

                <div className="bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-100 text-gray-600 uppercase text-xs">
                                <tr>
                                    <th className="px-4 py-3">Name</th>
                                    <th className="px-4 py-3">Email</th>
                                    <th className="px-4 py-3">Phone</th>
                                    <th className="px-4 py-3">College</th>
                                    <th className="px-4 py-3">Gender</th>
                                    <th className="px-4 py-3">Days</th>
                                    <th className="px-4 py-3">Requested</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {loading ? (
                                    <tr>
                                        <td colSpan={7} className="px-6 py-10 text-center text-gray-500 text-sm">
                                            Loading accommodations...
                                        </td>
                                    </tr>
                                ) : accommodations.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="px-6 py-10 text-center text-gray-500 text-sm">
                                            No accommodation requests found.
                                        </td>
                                    </tr>
                                ) : (
                                    accommodations.map((acc) => (
                                        <tr key={acc.id} className="hover:bg-gray-50">
                                            <td className="px-4 py-3 font-semibold text-gray-900">
                                                {acc.user_first_name} {acc.user_last_name}
                                            </td>
                                            <td className="px-4 py-3 text-gray-700">{acc.user_email}</td>
                                            <td className="px-4 py-3 text-gray-700">{acc.user_phone}</td>
                                            <td className="px-4 py-3 text-gray-700">{acc.user_college_name}</td>
                                            <td className="px-4 py-3 text-xs font-semibold text-gray-900">
                                                {acc.user_gender || 'UNKNOWN'}
                                            </td>
                                            <td className="px-4 py-3 text-gray-700 text-xs">
                                                {(acc.days || []).join(', ')}
                                            </td>
                                            <td className="px-4 py-3 text-gray-600 text-xs">
                                                {formatDate(acc.created_at)}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}
