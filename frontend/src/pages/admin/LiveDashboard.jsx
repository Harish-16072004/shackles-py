import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';

export default function LiveDashboard() {
    const [data, setData] = useState(null);
    const [selectedEventId, setSelectedEventId] = useState('');
    const [leaderboard, setLeaderboard] = useState([]);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        try {
            const res = await api.getLiveDashboard();
            setData(res);
            setError('');
            setSelectedEventId((prev) => prev || res?.events?.[0]?.id || '');
        } catch (err) {
            setError(err.message || 'Failed to refresh live dashboard.');
        }
    }, []);

    useEffect(() => {
        load();
        const id = setInterval(load, 30000);
        return () => clearInterval(id);
    }, [load]);

    useEffect(() => {
        if (!selectedEventId) return undefined;
        let active = true;
        api.getLeaderboard(selectedEventId)
            .then((res) => {
                if (active) setLeaderboard(res?.entries || []);
            })
            .catch(() => {
                if (active) setLeaderboard([]);
            });
        return () => {
            active = false;
        };
    }, [selectedEventId]);

    const events = data?.events || [];
    const selectedEvent = events.find((e) => e.id === selectedEventId) || events[0];
    const activeYear = data?.active_year || import.meta.env.VITE_ACTIVE_YEAR || 2026;

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="max-w-7xl mx-auto space-y-8">
                <div>
                    <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900">
                        Live Dashboard
                    </h1>
                    <p className="text-gray-600 mt-2 text-sm sm:text-base">
                        Real-time event stats and scoring for SHACKLES {activeYear}
                    </p>
                </div>

                {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        {error}
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                    <div className="bg-white rounded-lg shadow-md p-5 border-l-4 border-cyan-500">
                        <p className="text-xs uppercase tracking-wide font-semibold text-gray-500">
                            Total Registrations
                        </p>
                        <p className="text-3xl font-bold text-gray-900 mt-2">
                            {data?.total_registrations ?? 0}
                        </p>
                    </div>
                    <div className="bg-white rounded-lg shadow-md p-5 border-l-4 border-violet-500">
                        <p className="text-xs uppercase tracking-wide font-semibold text-gray-500">
                            Active Events
                        </p>
                        <p className="text-3xl font-bold text-gray-900 mt-2">{events.length}</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
                    <div className="bg-white rounded-lg shadow-md p-6 lg:col-span-1">
                        <h2 className="text-lg font-bold text-gray-900 mb-4">Live Event Stats</h2>
                        <div className="space-y-4">
                            <div className="rounded-lg bg-gray-50 p-4">
                                <p className="text-sm text-gray-600">Checked-In Attendees</p>
                                <p className="text-2xl font-bold text-gray-900 mt-1">
                                    {data?.total_attended ?? 0}
                                </p>
                            </div>
                            <div className="rounded-lg bg-gray-50 p-4">
                                <p className="text-sm text-gray-600">Selected Event</p>
                                <p className="text-lg font-semibold text-gray-900 mt-1">
                                    {selectedEvent ? selectedEvent.name : 'No event selected'}
                                </p>
                            </div>
                        </div>

                        <div className="mt-6">
                            <h3 className="text-sm font-bold uppercase tracking-wide text-gray-500 mb-3">
                                Events
                            </h3>
                            <div className="space-y-2 max-h-[420px] overflow-auto pr-1">
                                {events.map((ev) => {
                                    const isSelected = selectedEvent?.id === ev.id;
                                    return (
                                        <button
                                            type="button"
                                            key={ev.id}
                                            onClick={() => setSelectedEventId(ev.id)}
                                            className={`w-full text-left block rounded-lg border px-4 py-3 transition cursor-pointer ${
                                                isSelected
                                                    ? 'border-cyan-500 bg-cyan-50'
                                                    : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-3">
                                                <div>
                                                    <p className="font-semibold text-gray-900">{ev.name}</p>
                                                    <p className="text-xs text-gray-500">
                                                        {(ev.type || 'GENERAL').toUpperCase()} | {ev.venue || 'TBA'}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-sm font-bold text-gray-900">{ev.registered}</p>
                                                    <p className="text-xs text-gray-500">registrations</p>
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-2">
                        <div className="bg-white rounded-lg shadow-md p-6">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                                <div>
                                    <h2 className="text-lg font-bold text-gray-900">Live Scoreboard</h2>
                                    <p className="text-sm text-gray-600">
                                        Aggregated marks and ranking for the selected event.
                                    </p>
                                </div>
                                <Link
                                    to="/admin/marking"
                                    className="inline-flex items-center justify-center rounded-md bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700"
                                >
                                    Open Marking Hub
                                </Link>
                            </div>

                            {leaderboard.length === 0 ? (
                                <div className="rounded-lg border border-dashed border-gray-300 p-8 text-center text-sm text-gray-600">
                                    No scores recorded for this event yet.
                                </div>
                            ) : (
                                <div className="overflow-x-auto border border-gray-200 rounded-lg">
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                                            <tr>
                                                <th className="px-4 py-3">Rank</th>
                                                <th className="px-4 py-3">Team / Participant</th>
                                                <th className="px-4 py-3 text-right">Total Score</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {leaderboard.map((row) => (
                                                <tr key={row.id}>
                                                    <td className="px-4 py-3 font-bold">#{row.rank}</td>
                                                    <td className="px-4 py-3 font-medium text-gray-900">
                                                        {row.label}
                                                    </td>
                                                    <td className="px-4 py-3 text-right font-bold text-violet-700">
                                                        {row.total_score}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
