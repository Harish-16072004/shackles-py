import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';

function AllocateMarksView({ eventId }) {
    const [event, setEvent] = useState(null);
    const [rubric, setRubric] = useState(null);
    const [entries, setEntries] = useState([]);
    const [scoresByKey, setScoresByKey] = useState({});
    const [notesByKey, setNotesByKey] = useState({});
    const [loading, setLoading] = useState(true);
    const [savingKey, setSavingKey] = useState(null);
    const [msg, setMsg] = useState('');
    const [err, setErr] = useState('');

    const load = useCallback(async () => {
        if (!eventId) return;
        setLoading(true);
        setErr('');
        try {
            const [ev, rub, regs, teams, lb] = await Promise.all([
                api.getEvent(eventId),
                api.getRubric(eventId).catch(() => null),
                api.listEventRegistrations(eventId).catch(() => []),
                api.listAdminTeams(eventId).catch(() => []),
                api.getLeaderboard(eventId).catch(() => ({ entries: [] })),
            ]);
            setEvent(ev);
            setRubric(rub);

            const lbByTeam = new Map();
            const lbByUser = new Map();
            for (const row of lb?.entries || []) {
                if (row.team_id) lbByTeam.set(row.team_id, row);
                if (row.user_id) lbByUser.set(row.user_id, row);
            }

            const targets = [];
            const initScores = {};
            const initNotes = {};

            if (ev.participation_mode === 'TEAM') {
                for (const t of Array.isArray(teams) ? teams : []) {
                    const key = `team:${t.id}`;
                    const existing = lbByTeam.get(t.id);
                    targets.push({ key, label: t.name, sub: t.team_code, team_id: t.id, user_id: null });
                    initScores[key] = existing?.total_score ?? '';
                    initNotes[key] = existing?.notes || '';
                }
            } else {
                for (const r of Array.isArray(regs) ? regs : []) {
                    const key = `user:${r.user_id}`;
                    const existing = lbByUser.get(r.user_id);
                    const name = `${r.user_first_name || ''} ${r.user_last_name || ''}`.trim() || r.user_email;
                    targets.push({ key, label: name, sub: r.user_shackles_id || r.user_email, team_id: null, user_id: r.user_id });
                    initScores[key] = existing?.total_score ?? '';
                    initNotes[key] = existing?.notes || '';
                }
            }
            setEntries(targets);
            setScoresByKey(initScores);
            setNotesByKey(initNotes);
        } catch (error) {
            setErr(error.message || 'Failed to load scoring data.');
        } finally {
            setLoading(false);
        }
    }, [eventId]);

    useEffect(() => {
        load();
    }, [load]);

    const saveRow = async (entry) => {
        setSavingKey(entry.key);
        setMsg('');
        setErr('');
        try {
            const rawVal = Number(scoresByKey[entry.key]);
            if (Number.isNaN(rawVal) || rawVal < 0) {
                setErr('Enter a valid non-negative score.');
                return;
            }
            await api.upsertScore(eventId, {
                team_id: entry.team_id,
                user_id: entry.user_id,
                scores: { overall: rawVal },
                notes: notesByKey[entry.key] || null,
            });
            setMsg(`Saved score (${rawVal}) for ${entry.label}.`);
        } catch (error) {
            setErr(error.message || 'Failed to save score.');
        } finally {
            setSavingKey(null);
        }
    };

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="max-w-6xl mx-auto space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <Link
                            to="/admin/marking"
                            className="text-sm text-gray-500 hover:text-gray-800 inline-block mb-2"
                        >
                            ‹ Back to Marking &amp; Scoring
                        </Link>
                        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
                            Allocate Marks — {event?.name || 'Event'}
                        </h1>
                        {rubric && (
                            <p className="text-sm text-gray-600 mt-1">
                                Rubric: {rubric.title} · Max Marks: {rubric.max_total_marks} · Judges: {rubric.number_of_judges}
                            </p>
                        )}
                    </div>
                </div>

                {msg && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                        {msg}
                    </div>
                )}
                {err && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                        {err}
                    </div>
                )}

                {loading ? (
                    <div className="rounded-xl bg-white border border-gray-200 p-8 text-center text-gray-500">
                        Loading participants...
                    </div>
                ) : !rubric ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-6 text-sm text-amber-900">
                        Configure a scoring rubric on the{' '}
                        <Link to="/admin/marking" className="font-semibold underline">
                            Marking &amp; Scoring
                        </Link>{' '}
                        page before allocating marks.
                    </div>
                ) : entries.length === 0 ? (
                    <div className="rounded-xl bg-white border border-gray-200 p-8 text-center text-gray-500">
                        No registered teams or participants found for this event.
                    </div>
                ) : (
                    <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                                    <tr>
                                        <th className="px-4 py-3">Team / Participant</th>
                                        <th className="px-4 py-3 w-40">Score (/{rubric.max_total_marks})</th>
                                        <th className="px-4 py-3">Notes</th>
                                        <th className="px-4 py-3 w-28">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {entries.map((entry) => (
                                        <tr key={entry.key}>
                                            <td className="px-4 py-3">
                                                <div className="font-semibold text-gray-900">{entry.label}</div>
                                                <div className="text-xs text-gray-500 font-mono">{entry.sub}</div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={rubric.max_total_marks}
                                                    step="0.01"
                                                    value={scoresByKey[entry.key] ?? ''}
                                                    onChange={(e) =>
                                                        setScoresByKey((prev) => ({
                                                            ...prev,
                                                            [entry.key]: e.target.value,
                                                        }))
                                                    }
                                                    className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                                                />
                                            </td>
                                            <td className="px-4 py-3">
                                                <input
                                                    type="text"
                                                    value={notesByKey[entry.key] || ''}
                                                    onChange={(e) =>
                                                        setNotesByKey((prev) => ({
                                                            ...prev,
                                                            [entry.key]: e.target.value,
                                                        }))
                                                    }
                                                    placeholder="Optional judge notes"
                                                    className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
                                                />
                                            </td>
                                            <td className="px-4 py-3">
                                                <button
                                                    type="button"
                                                    disabled={savingKey === entry.key}
                                                    onClick={() => saveRow(entry)}
                                                    className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 disabled:opacity-50 cursor-pointer"
                                                >
                                                    {savingKey === entry.key ? 'Saving...' : 'Save'}
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function AdminMarking({ mode = 'setup' }) {
    const [searchParams] = useSearchParams();
    const allocateEventId = searchParams.get('eventId') || '';

    const [events, setEvents] = useState([]);
    const [scoringEvent, setScoringEvent] = useState(null);
    const [leaderboardEvent, setLeaderboardEvent] = useState(null);
    const [leaderboard, setLeaderboard] = useState([]);
    const [rubricForm, setRubricForm] = useState({ title: 'Scoring Rubric', max_total_marks: 100, number_of_judges: 1 });
    const [msg, setMsg] = useState('');
    const [err, setErr] = useState('');
    const [savingRubric, setSavingRubric] = useState(false);

    useEffect(() => {
        if (mode === 'allocate') return;
        api.listEvents()
            .then((d) => setEvents(Array.isArray(d) ? d : []))
            .catch((e) => setErr(e.message || 'Failed to load events.'));
    }, [mode]);

    if (mode === 'allocate' && allocateEventId) {
        return <AllocateMarksView eventId={allocateEventId} />;
    }

    const openScoring = async (ev) => {
        setScoringEvent(ev);
        setMsg('');
        setErr('');
        try {
            const r = await api.getRubric(ev.id);
            setRubricForm({
                title: r.title,
                max_total_marks: r.max_total_marks,
                number_of_judges: r.number_of_judges,
            });
        } catch {
            setRubricForm({ title: 'Scoring Rubric', max_total_marks: 100, number_of_judges: 1 });
        }
    };

    const openLeaderboard = async (ev) => {
        setLeaderboardEvent(ev);
        try {
            const d = await api.getLeaderboard(ev.id);
            setLeaderboard(d?.entries || []);
        } catch {
            setLeaderboard([]);
        }
    };

    const saveRubric = async (e) => {
        e.preventDefault();
        if (!scoringEvent) return;
        setSavingRubric(true);
        setMsg('');
        setErr('');
        try {
            await api.upsertRubric(scoringEvent.id, {
                title: rubricForm.title,
                max_total_marks: Number(rubricForm.max_total_marks),
                number_of_judges: Number(rubricForm.number_of_judges),
                criteria: [],
            });
            setMsg('Scoring rubric saved.');
        } catch (error) {
            setErr(error.message || 'Failed to save rubric.');
        } finally {
            setSavingRubric(false);
        }
    };

    const activeYear = import.meta.env.VITE_ACTIVE_YEAR || 2026;

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="max-w-7xl mx-auto">
                <div className="mb-8 md:mb-10">
                    <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900">
                        Marking &amp; Scoring
                    </h1>
                    <p className="text-gray-600 mt-2 text-sm sm:text-base">
                        Configure criteria and review live marks for SHACKLES {activeYear} events.
                    </p>
                </div>

                {err && (
                    <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                        {err}
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 mb-8">
                    <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-violet-500">
                        <p className="text-gray-600 text-sm uppercase tracking-wide font-semibold">
                            Active Events
                        </p>
                        <p className="text-3xl font-bold text-gray-900 mt-2">{events.length}</p>
                    </div>
                    <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-lime-500">
                        <p className="text-gray-600 text-sm uppercase tracking-wide font-semibold">
                            Live Dashboard
                        </p>
                        <Link
                            to="/admin/liveDashboard"
                            className="inline-flex mt-3 text-sm font-semibold text-lime-700 hover:text-lime-800"
                        >
                            Open Live Dashboard
                        </Link>
                    </div>
                    <div className="bg-white rounded-lg shadow-md p-6 border-l-4 border-blue-500">
                        <p className="text-gray-600 text-sm uppercase tracking-wide font-semibold">
                            Event Manager
                        </p>
                        <Link
                            to="/admin/events"
                            className="inline-flex mt-3 text-sm font-semibold text-blue-700 hover:text-blue-800"
                        >
                            Open Event Management
                        </Link>
                    </div>
                </div>

                <div className="bg-white rounded-lg shadow-md p-4 sm:p-6">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-lg font-bold text-gray-900">Event Marking Shortcuts</h2>
                        <Link
                            to="/admin/events"
                            className="text-sm font-semibold text-blue-700 hover:text-blue-800"
                        >
                            Manage All Events
                        </Link>
                    </div>

                    {events.length === 0 ? (
                        <p className="text-sm text-gray-600">No active events found for the current year.</p>
                    ) : (
                        <div className="space-y-3">
                            {events.map((ev) => (
                                <div
                                    key={ev.id}
                                    className="border border-gray-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                                >
                                    <div>
                                        <p className="font-semibold text-gray-900">{ev.name}</p>
                                        <p className="text-sm text-gray-600">
                                            {(ev.type || 'GENERAL').toUpperCase()} | {ev.participation_mode}
                                            {ev.date ? ` | ${new Date(ev.date).toLocaleDateString()}` : ''}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <button
                                            type="button"
                                            onClick={() => openScoring(ev)}
                                            className="px-3 py-2 rounded-md bg-violet-100 text-violet-800 text-sm font-semibold hover:bg-violet-200 transition-colors cursor-pointer"
                                        >
                                            Setup Criteria
                                        </button>
                                        <Link
                                            to={`/admin/marking/allocate?eventId=${ev.id}`}
                                            className="px-3 py-2 rounded-md bg-blue-100 text-blue-800 text-sm font-semibold hover:bg-blue-200 transition-colors"
                                        >
                                            Enter Marks
                                        </Link>
                                        <button
                                            type="button"
                                            onClick={() => openLeaderboard(ev)}
                                            className="px-3 py-2 rounded-md bg-lime-100 text-lime-800 text-sm font-semibold hover:bg-lime-200 transition-colors cursor-pointer"
                                        >
                                            Leaderboard
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {scoringEvent && (
                    <div
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm"
                        onClick={() => setScoringEvent(null)}
                    >
                        <div
                            className="w-full max-w-2xl bg-white border-2 border-gray-900 rounded-2xl p-6 shadow-2xl"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="mb-6 flex items-center justify-between">
                                <div>
                                    <h2 className="text-xl font-bold text-gray-900">
                                        Scoring Setup — {scoringEvent.name}
                                    </h2>
                                    <p className="text-sm text-gray-500">
                                        Configure marking criteria and scoring components
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setScoringEvent(null)}
                                    className="h-8 w-8 rounded-lg border border-gray-200 text-gray-400 hover:text-gray-900 cursor-pointer"
                                >
                                    ✕
                                </button>
                            </div>
                            <form onSubmit={saveRubric} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
                                    <input
                                        value={rubricForm.title}
                                        onChange={(e) => setRubricForm({ ...rubricForm, title: e.target.value })}
                                        className="input-field"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">
                                            Max Total Marks
                                        </label>
                                        <input
                                            type="number"
                                            min={1}
                                            value={rubricForm.max_total_marks}
                                            onChange={(e) =>
                                                setRubricForm({ ...rubricForm, max_total_marks: e.target.value })
                                            }
                                            className="input-field"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">
                                            Number of Judges
                                        </label>
                                        <input
                                            type="number"
                                            min={1}
                                            value={rubricForm.number_of_judges}
                                            onChange={(e) =>
                                                setRubricForm({ ...rubricForm, number_of_judges: e.target.value })
                                            }
                                            className="input-field"
                                        />
                                    </div>
                                </div>
                                {msg && <p className="text-sm text-emerald-700 font-medium">{msg}</p>}
                                <button type="submit" disabled={savingRubric} className="btn-primary cursor-pointer disabled:opacity-50">
                                    {savingRubric ? 'Saving...' : 'Save Rubric'}
                                </button>
                            </form>
                        </div>
                    </div>
                )}

                {leaderboardEvent && (
                    <div
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm"
                        onClick={() => setLeaderboardEvent(null)}
                    >
                        <div
                            className="w-full max-w-4xl bg-white border-2 border-gray-900 rounded-2xl p-6 shadow-2xl max-h-[85vh] overflow-y-auto"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="mb-6 flex items-center justify-between">
                                <div>
                                    <h2 className="text-xl font-bold text-gray-900">
                                        Live Leaderboard — {leaderboardEvent.name}
                                    </h2>
                                    <p className="text-sm text-gray-500">
                                        Real-time aggregated marks and ranking
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setLeaderboardEvent(null)}
                                    className="h-8 w-8 rounded-lg border border-gray-200 text-gray-400 hover:text-gray-900 cursor-pointer"
                                >
                                    ✕
                                </button>
                            </div>
                            {leaderboard.length === 0 ? (
                                <p className="text-sm text-gray-500 py-8 text-center">
                                    No scores recorded for this event yet.
                                </p>
                            ) : (
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                                        <tr>
                                            <th className="px-4 py-3">Rank</th>
                                            <th className="px-4 py-3">Team / Participant</th>
                                            <th className="px-4 py-3 text-right">Score</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {leaderboard.map((row) => (
                                            <tr key={row.id}>
                                                <td className="px-4 py-3 font-bold">#{row.rank}</td>
                                                <td className="px-4 py-3 font-medium">{row.label}</td>
                                                <td className="px-4 py-3 text-right font-bold text-violet-700">
                                                    {row.total_score}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
