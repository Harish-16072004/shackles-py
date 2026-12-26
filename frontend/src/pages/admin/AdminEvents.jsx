import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { downloadBlob } from '../../lib/downloadBlob';
import { CreateEventModal, EditEventModal } from './EventModals';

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

function formatDateRange(start, end) {
    if (!start) return '--';
    if (!end || end === start) return formatDate(start);
    return `${formatDate(start)} → ${formatDate(end)}`;
}

export default function AdminEvents() {
    const activeYear = Number(import.meta.env.VITE_ACTIVE_YEAR || 2026);
    const [selectedYear, setSelectedYear] = useState(activeYear);
    const [events, setEvents] = useState([]);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [createType, setCreateType] = useState(null); // 'EVENT' | 'WORKSHOP' | null
    const [editingEvent, setEditingEvent] = useState(null);
    const [error, setError] = useState('');
    const [csvFile, setCsvFile] = useState(null);
    const [dryRun, setDryRun] = useState(true);
    const [importing, setImporting] = useState(false);
    const [importResult, setImportResult] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const params = { year: selectedYear };
            if (search.trim()) params.search = search.trim();
            const d = await api.listEvents(params);
            setEvents(Array.isArray(d) ? d : []);
        } catch (err) {
            setError(err.message || 'Failed to load events.');
        } finally {
            setLoading(false);
        }
    }, [selectedYear, search]);

    useEffect(() => {
        load();
    }, [load]);

    const exportCsv = async () => {
        setError('');
        try {
            const blob = await api.exportEventsCsv();
            downloadBlob(blob, 'events.csv');
        } catch (err) {
            setError(err.message || 'Failed to export events CSV.');
        }
    };

    const exportTemplate = async () => {
        setError('');
        try {
            const blob = await api.exportEventsTemplate();
            const today = new Date().toISOString().slice(0, 10);
            downloadBlob(blob, `events-import-template-${today}.csv`);
        } catch (err) {
            setError(err.message || 'Failed to download template.');
        }
    };

    const handleImportCsv = async (e) => {
        e.preventDefault();
        if (!csvFile) return;
        setImporting(true);
        setError('');
        setImportResult(null);
        try {
            const res = await api.importEventsCsv(csvFile, dryRun);
            setImportResult(res);
            if (!dryRun) {
                setCsvFile(null);
                await load();
            }
        } catch (err) {
            setError(err.message || 'CSV import failed.');
        } finally {
            setImporting(false);
        }
    };

    const totalEvents = events.length;
    const workshopCount = events.filter(
        (e) =>
            e.category === 'WORKSHOP' ||
            (e.type || '').toLowerCase().includes('workshop') ||
            (e.name || '').toLowerCase().includes('workshop')
    ).length;
    const upcomingCount = events.filter((e) => e.date && new Date(e.date) > new Date()).length;

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="max-w-6xl mx-auto space-y-8">
                {/* Header */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div className="flex flex-col gap-1">
                        <h1 className="text-3xl font-bold text-gray-900">Event Management</h1>
                        <p className="text-gray-600 text-sm">
                            Create and manage your symposium events and workshops.
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => setCreateType('EVENT')}
                            className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition-all hover:bg-gray-800 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                        >
                            Add New Event
                        </button>
                        <button
                            type="button"
                            onClick={() => setCreateType('WORKSHOP')}
                            className="inline-flex items-center gap-2 rounded-xl border-2 border-gray-900 bg-white px-5 py-2.5 text-sm font-semibold text-gray-900 shadow-sm transition-all hover:bg-gray-50 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                        >
                            Add New Workshop
                        </button>
                    </div>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
                        <p className="text-xs font-semibold text-gray-500 uppercase">Total Events</p>
                        <p className="mt-2 text-2xl font-bold text-gray-900">{totalEvents}</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
                        <p className="text-xs font-semibold text-gray-500 uppercase">Workshops</p>
                        <p className="mt-2 text-2xl font-bold text-gray-900">{workshopCount}</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
                        <p className="text-xs font-semibold text-gray-500 uppercase">Upcoming</p>
                        <p className="mt-2 text-2xl font-bold text-gray-900">{upcomingCount}</p>
                    </div>
                </div>

                {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        {error}
                    </div>
                )}

                {/* CSV Export / Import */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs space-y-3">
                        <h2 className="text-lg font-bold text-gray-900">CSV Export</h2>
                        <p className="text-sm text-gray-600">
                            Download all events for backup or bulk editing.
                        </p>
                        <button
                            type="button"
                            onClick={exportCsv}
                            className="inline-flex rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                        >
                            Download Events CSV
                        </button>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs space-y-3">
                        <h2 className="text-lg font-bold text-gray-900">CSV Import</h2>
                        <p className="text-sm text-gray-600">
                            Upload events CSV to upsert records (use Dry Run to preview first).
                        </p>
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={exportTemplate}
                                className="inline-flex rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                            >
                                Download CSV Template
                            </button>
                        </div>
                        <form onSubmit={handleImportCsv} className="flex flex-col sm:flex-row gap-2 sm:items-center">
                            <input
                                type="file"
                                accept=".csv,text/csv"
                                onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                                className="block w-full text-xs text-gray-700 file:mr-3 file:rounded-md file:border file:border-gray-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-gray-700 hover:file:bg-gray-50"
                            />
                            <label className="inline-flex items-center gap-1.5 text-xs text-gray-700 whitespace-nowrap">
                                <input
                                    type="checkbox"
                                    checked={dryRun}
                                    onChange={(e) => setDryRun(e.target.checked)}
                                />
                                Dry run
                            </label>
                            <button
                                type="submit"
                                disabled={!csvFile || importing}
                                className="rounded-lg bg-gray-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 disabled:opacity-50 cursor-pointer"
                            >
                                {importing ? 'Importing...' : 'Import'}
                            </button>
                        </form>
                        {importResult && (
                            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800">
                                {importResult.dry_run ? 'Dry run: ' : ''}
                                {importResult.created} created, {importResult.updated} updated,{' '}
                                {importResult.errors?.length || 0} error(s).
                            </div>
                        )}
                    </div>
                </div>

                {/* Year + Search Filters (exact EventFilters.tsx) */}
                <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            load();
                        }}
                        className="flex flex-col md:flex-row gap-3 md:items-center"
                    >
                        <input
                            type="number"
                            min={2000}
                            max={3000}
                            value={selectedYear}
                            onChange={(e) => setSelectedYear(Number(e.target.value) || activeYear)}
                            className="w-full md:w-28 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-gray-900"
                        />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search events"
                            className="w-full md:flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-gray-900"
                        />
                        <button
                            type="submit"
                            className="px-4 py-2 rounded-lg text-sm font-semibold bg-gray-900 text-white hover:bg-gray-800 cursor-pointer"
                        >
                            Apply
                        </button>
                    </form>
                </div>

                {/* Events Table */}
                <div className="bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-100 text-gray-600 uppercase text-xs">
                                <tr>
                                    <th className="px-4 py-3">Name</th>
                                    <th className="px-4 py-3">Category</th>
                                    <th className="px-4 py-3">Type</th>
                                    <th className="px-4 py-3">Mode</th>
                                    <th className="px-4 py-3">Day</th>
                                    <th className="px-4 py-3">Venue</th>
                                    <th className="px-4 py-3">Date</th>
                                    <th className="px-4 py-3">Capacity</th>
                                    <th className="px-4 py-3">Teams</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {loading ? (
                                    <tr>
                                        <td colSpan={11} className="px-6 py-10 text-center text-gray-500 text-sm">
                                            Loading events...
                                        </td>
                                    </tr>
                                ) : events.length === 0 ? (
                                    <tr>
                                        <td colSpan={11} className="px-6 py-10 text-center text-gray-500 text-sm">
                                            No events found.
                                        </td>
                                    </tr>
                                ) : (
                                    events.map((event) => (
                                        <tr key={event.id} className="hover:bg-gray-50 align-top">
                                            <td className="px-4 py-3 font-semibold text-gray-900">{event.name}</td>
                                            <td className="px-4 py-3 text-xs font-bold text-gray-500 uppercase">
                                                {event.category || (event.type === 'WORKSHOP' ? 'WORKSHOP' : 'EVENT')}
                                            </td>
                                            <td className="px-4 py-3 text-gray-700">{event.type || '--'}</td>
                                            <td className="px-4 py-3 text-gray-700">{event.participation_mode}</td>
                                            <td className="px-4 py-3 text-gray-700">{event.day_label || '--'}</td>
                                            <td className="px-4 py-3 text-gray-700">{event.venue || '--'}</td>
                                            <td className="px-4 py-3 text-gray-700">
                                                {event.is_all_day ? 'All Day' : formatDateRange(event.date, event.end_date)}
                                            </td>
                                            <td className="px-4 py-3 text-gray-700">
                                                {event.max_participants ?? 'Unlimited'}
                                            </td>
                                            <td className="px-4 py-3 text-gray-700">
                                                {event.max_teams ?? 'Unlimited'}
                                                {event.participation_mode === 'TEAM' &&
                                                (event.team_min_size || event.team_max_size)
                                                    ? ` (${event.team_min_size ?? '?'}-${event.team_max_size ?? '?'})`
                                                    : ''}
                                            </td>
                                            <td className="px-4 py-3 text-gray-700">
                                                {event.is_active ? 'Active' : 'Inactive'}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex flex-wrap gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingEvent(event)}
                                                        className="rounded-sm border border-gray-300 px-2 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-100 cursor-pointer"
                                                    >
                                                        Edit
                                                    </button>
                                                    {event.requires_document_submission && (
                                                        <Link
                                                            to={`/admin/paper-submissions/${event.id}`}
                                                            className="rounded-sm border border-blue-300 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                                                        >
                                                            Submissions
                                                        </Link>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Exact Create & Edit Event Modals */}
                {editingEvent && (
                    <EditEventModal
                        event={editingEvent}
                        onClose={() => setEditingEvent(null)}
                        onSaved={load}
                    />
                )}
                {createType && (
                    <CreateEventModal
                        createType={createType}
                        selectedYear={selectedYear}
                        onClose={() => setCreateType(null)}
                        onSaved={load}
                    />
                )}
            </div>
        </div>
    );
}
