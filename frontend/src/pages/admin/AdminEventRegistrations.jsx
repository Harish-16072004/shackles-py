import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Crown, Download, Trophy, Users } from 'lucide-react';
import { api } from '../../api/client';

const TYPE_STYLES = {
    TECHNICAL: 'bg-blue-100 text-blue-700',
    'NON-TECHNICAL': 'bg-purple-100 text-purple-700',
    WORKSHOP: 'bg-amber-100 text-amber-700',
    SPECIAL: 'bg-pink-100 text-pink-700',
};
const TYPE_ACCENT = {
    TECHNICAL: 'bg-blue-500',
    'NON-TECHNICAL': 'bg-purple-500',
    WORKSHOP: 'bg-amber-500',
    SPECIAL: 'bg-pink-500',
};

function ChangeLeaderControl({ team, onChanged }) {
    const [open, setOpen] = useState(false);
    const [selectedUserId, setSelectedUserId] = useState('');
    const [busy, setBusy] = useState(false);

    const eligible = team.members.filter((m) => m.user_id !== team.leader_user_id);

    const handleConfirm = async () => {
        if (!selectedUserId) return;
        const chosen = team.members.find((m) => m.user_id === selectedUserId);
        const name = `${chosen?.user_first_name || ''} ${chosen?.user_last_name || ''}`.trim();
        if (
            !window.confirm(
                `Promote "${name}" as leader of team "${team.name}"?\nThe current leader will be demoted to member.`
            )
        ) {
            return;
        }
        setBusy(true);
        try {
            await api.changeTeamLeader(team.id, selectedUserId);
            setOpen(false);
            setSelectedUserId('');
            await onChanged('Team leader updated successfully.');
        } catch (err) {
            alert(err.message || 'Failed to change leader.');
        } finally {
            setBusy(false);
        }
    };

    if (!open) {
        return (
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-sm border border-amber-300 px-2 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer"
            >
                <Crown size={11} />
                Change Leader
            </button>
        );
    }

    return (
        <div className="flex items-center gap-2 flex-wrap">
            <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="text-xs rounded border border-gray-300 px-2 py-1 bg-white text-gray-800"
            >
                <option value="">Select new leader…</option>
                {eligible.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                        {`${m.user_first_name || ''} ${m.user_last_name || ''}`.trim() || m.user_email}
                    </option>
                ))}
            </select>
            <button
                type="button"
                disabled={!selectedUserId || busy}
                onClick={handleConfirm}
                className="rounded-sm border border-amber-400 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-40 cursor-pointer"
            >
                {busy ? 'Saving...' : 'Confirm'}
            </button>
            <button
                type="button"
                onClick={() => {
                    setOpen(false);
                    setSelectedUserId('');
                }}
                className="rounded-sm border border-gray-300 px-2 py-1 text-[11px] font-semibold text-gray-500 hover:bg-gray-100 cursor-pointer"
            >
                Cancel
            </button>
        </div>
    );
}

export default function AdminEventRegistrations() {
    const { eventId } = useParams();
    const [events, setEvents] = useState([]);
    const [regs, setRegs] = useState([]);
    const [teamsMeta, setTeamsMeta] = useState([]);
    const [typeFilter, setTypeFilter] = useState('');
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [successMsg, setSuccessMsg] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    const loadDetail = useCallback(async () => {
        if (!eventId) return;
        setLoading(true);
        try {
            const [r, t, evs] = await Promise.all([
                api.listEventRegistrations(eventId).catch(() => []),
                api.listAdminTeams(eventId).catch(() => []),
                api.listEvents().catch(() => []),
            ]);
            setRegs(Array.isArray(r) ? r : []);
            setTeamsMeta(Array.isArray(t) ? t : []);
            setEvents(Array.isArray(evs) ? evs : []);
        } finally {
            setLoading(false);
        }
    }, [eventId]);

    useEffect(() => {
        if (eventId) {
            loadDetail();
        } else {
            setLoading(true);
            api.listEvents()
                .then((d) => setEvents(Array.isArray(d) ? d : []))
                .finally(() => setLoading(false));
        }
    }, [eventId, loadDetail]);

    const flashSuccess = async (msg) => {
        setSuccessMsg(msg);
        setErrorMsg('');
        await loadDetail();
        setTimeout(() => setSuccessMsg(''), 4000);
    };

    const handleLockTeam = async (team) => {
        if (
            !window.confirm(
                `Lock team "${team.name}"? This will prevent new members from joining and trigger email notifications.`
            )
        ) {
            return;
        }
        try {
            await api.adminLockTeam(team.id);
            await flashSuccess(`Team "${team.name}" locked.`);
        } catch (err) {
            setErrorMsg(err.message || 'Failed to lock team.');
        }
    };

    const handleUnlockTeam = async (team) => {
        if (
            !window.confirm(
                `Unlock team "${team.name}"? This will reopen the team with a fresh join code so members can be added or changed.`
            )
        ) {
            return;
        }
        try {
            await api.adminUnlockTeam(team.id);
            await flashSuccess(`Team "${team.name}" unlocked with a fresh join code.`);
        } catch (err) {
            setErrorMsg(err.message || 'Failed to unlock team.');
        }
    };

    const handleDeleteTeam = async (team) => {
        if (!window.confirm(`Delete team "${team.name}" and all its members from this event?`)) {
            return;
        }
        try {
            await api.deleteTeam(team.id);
            await flashSuccess(`Team "${team.name}" deleted successfully.`);
        } catch (err) {
            setErrorMsg(err.message || 'Failed to delete team.');
        }
    };

    const handleDeleteMember = async (reg, hasTeam) => {
        const fullName = `${reg.user_first_name || ''} ${reg.user_last_name || ''}`.trim() || reg.user_email;
        if (!window.confirm(`Delete ${fullName} from this event registration?`)) return;
        try {
            if (hasTeam && reg.team_id) {
                await api.adminRemoveTeamMember(reg.team_id, reg.user_id);
            } else {
                await api.deleteEventRegistration(eventId, reg.id);
            }
            await flashSuccess(hasTeam ? 'Team member deleted successfully.' : 'Participant deleted successfully.');
        } catch (err) {
            setErrorMsg(err.message || 'Failed to delete member.');
        }
    };

    const exportCsv = async (targetEventId) => {
        const blob = await api.exportRegistrationsCsv(targetEventId);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'registrations.csv';
        a.click();
        URL.revokeObjectURL(url);
    };

    const exportAttendance = async (targetEventId) => {
        const blob = await api.exportAttendanceCsv(targetEventId);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'attendance.csv';
        a.click();
        URL.revokeObjectURL(url);
    };

    if (!eventId) {
        const filtered = events.filter((evt) => {
            if (typeFilter) {
                const t = (evt.type || '').toUpperCase();
                if (typeFilter === 'WORKSHOP') {
                    if (!t.includes('WORKSHOP') && !(evt.name || '').toLowerCase().includes('workshop')) {
                        return false;
                    }
                } else if (t !== typeFilter) {
                    return false;
                }
            }
            if (search.trim()) {
                return (evt.name || '').toLowerCase().includes(search.trim().toLowerCase());
            }
            return true;
        });

        const chips = [
            { label: 'All', value: '' },
            { label: 'Technical', value: 'TECHNICAL' },
            { label: 'Non-Technical', value: 'NON-TECHNICAL' },
            { label: 'Workshop', value: 'WORKSHOP' },
            { label: 'Special', value: 'SPECIAL' },
        ];

        return (
            <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
                <div className="max-w-6xl mx-auto space-y-6">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                        <div>
                            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Event Registrations</h1>
                            <p className="text-gray-500 text-sm mt-1">Manage participants across all events.</p>
                        </div>
                        <span className="text-sm text-gray-600">{filtered.length} events</span>
                    </div>

                    <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <select
                                value={typeFilter}
                                onChange={(e) => setTypeFilter(e.target.value)}
                                className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                            >
                                <option value="">All Types</option>
                                <option value="TECHNICAL">Technical</option>
                                <option value="NON-TECHNICAL">Non-Technical</option>
                                <option value="WORKSHOP">Workshop</option>
                                <option value="SPECIAL">Special</option>
                            </select>
                            <input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search event name"
                                className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                            />
                            <div className="flex gap-2">
                                <Link
                                    to="/admin/events"
                                    className="px-4 py-2 rounded-lg text-sm font-semibold border border-gray-300 text-gray-700 hover:bg-gray-50"
                                >
                                    View all events
                                </Link>
                            </div>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                            {chips.map((c) => (
                                <button
                                    type="button"
                                    key={c.label}
                                    onClick={() => setTypeFilter(c.value)}
                                    className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${
                                        typeFilter === c.value
                                            ? 'border-gray-900 bg-gray-900 text-white'
                                            : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                                    }`}
                                >
                                    {c.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => exportCsv(undefined)}
                        className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                    >
                        <Download size={14} />
                        Export All CSV
                    </button>

                    {loading ? (
                        <div className="bg-white border border-gray-200 rounded-xl p-12 text-center text-gray-500">
                            Loading events...
                        </div>
                    ) : filtered.length === 0 ? (
                        <div className="bg-white border border-gray-200 rounded-xl p-12 text-center text-gray-500">
                            No registrations found.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            {filtered.map((evt) => {
                                const typeKey = (evt.type || '').toUpperCase();
                                return (
                                    <div
                                        key={evt.id}
                                        className="group bg-white border border-gray-200 rounded-2xl shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col"
                                    >
                                        <div className={`h-1 w-full ${TYPE_ACCENT[typeKey] || 'bg-gray-300'}`} />
                                        <div className="p-5 flex flex-col gap-4 flex-1">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <span
                                                        className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full mb-2 ${
                                                            TYPE_STYLES[typeKey] || 'bg-gray-100 text-gray-600'
                                                        }`}
                                                    >
                                                        {evt.type || 'N/A'}
                                                    </span>
                                                    <h3 className="text-base font-bold text-gray-900 truncate">
                                                        {evt.name}
                                                    </h3>
                                                </div>
                                                <div className="flex gap-2 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => exportAttendance(evt.id)}
                                                        title="Download Attendance CSV"
                                                        className="p-2 rounded-lg border border-gray-200 text-emerald-600 hover:bg-emerald-50 cursor-pointer"
                                                    >
                                                        <CheckCircle2 size={15} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => exportCsv(evt.id)}
                                                        title="Download Full CSV"
                                                        className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 cursor-pointer"
                                                    >
                                                        <Download size={15} />
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 text-xs text-gray-500">
                                                <Users size={14} className="text-gray-400" />
                                                <span>{evt.participation_mode}</span>
                                                {evt.venue && <span>· {evt.venue}</span>}
                                            </div>
                                        </div>
                                        <Link
                                            to={`/admin/event-registrations/${evt.id}`}
                                            className="flex items-center justify-between px-5 py-3 border-t border-gray-100 bg-gray-50 hover:bg-gray-100 transition-colors"
                                        >
                                            <span className="text-xs font-semibold text-gray-600">
                                                View participants
                                            </span>
                                            <ArrowRight size={14} className="text-gray-400" />
                                        </Link>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // ── Detail View ──────────────────────────────────────────────────────────
    const currentEvent = events.find((e) => e.id === eventId);
    const typeKey = (currentEvent?.type || '').toUpperCase();
    const attended = regs.filter((r) => r.attended).length;

    const teamMetaById = new Map(teamsMeta.map((t) => [t.id, t]));
    const teamMap = new Map();
    for (const reg of regs) {
        if (!reg.team_id) continue;
        const existing = teamMap.get(reg.team_id);
        if (existing) {
            existing.members.push(reg);
        } else {
            const meta = teamMetaById.get(reg.team_id);
            teamMap.set(reg.team_id, {
                id: reg.team_id,
                name: meta?.name || reg.team_name || 'Team',
                status: meta?.status || 'OPEN',
                team_code: meta?.team_code || null,
                join_code: meta?.join_code || null,
                leader_user_id: meta?.leader_user_id || null,
                members: [reg],
            });
        }
    }
    const teams = Array.from(teamMap.values());
    const individuals = regs.filter((r) => !r.team_id);

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="max-w-4xl mx-auto space-y-6">
                <Link
                    to="/admin/event-registrations"
                    className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-900"
                >
                    <ArrowLeft size={15} />
                    Back to Event Registrations
                </Link>

                {successMsg && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                        ✓ {successMsg}
                    </div>
                )}
                {errorMsg && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        ✗ {errorMsg}
                    </div>
                )}

                {/* Event Header Card */}
                <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
                    <div className={`h-1.5 ${TYPE_ACCENT[typeKey] || 'bg-gray-300'}`} />
                    <div className="p-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                        <div>
                            <span
                                className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full mb-2 ${
                                    TYPE_STYLES[typeKey] || 'bg-gray-100 text-gray-600'
                                }`}
                            >
                                {currentEvent?.type || 'N/A'}
                            </span>
                            <h1 className="text-2xl font-bold text-gray-900">
                                {currentEvent?.name || 'Event'}
                            </h1>
                        </div>
                        <div className="flex flex-wrap gap-2 shrink-0">
                            {currentEvent?.requires_document_submission && (
                                <Link
                                    to={`/admin/paper-submissions/${eventId}`}
                                    className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100"
                                >
                                    Manage Submissions
                                </Link>
                            )}
                            <button
                                type="button"
                                onClick={() => exportAttendance(eventId)}
                                className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                                <CheckCircle2 size={14} />
                                Attendance
                            </button>
                            <button
                                type="button"
                                onClick={() => exportCsv(eventId)}
                                className="inline-flex items-center gap-2 rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                            >
                                <Download size={14} />
                                Full CSV
                            </button>
                        </div>
                    </div>

                    <div className="px-6 pb-6 flex flex-wrap gap-3">
                        <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl px-4 py-2">
                            <Users size={15} className="text-gray-400" />
                            <span className="text-sm font-semibold text-gray-800">{regs.length}</span>
                            <span className="text-sm text-gray-500">total</span>
                        </div>
                        <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2">
                            <CheckCircle2 size={15} className="text-emerald-500" />
                            <span className="text-sm font-semibold text-emerald-700">{attended}</span>
                            <span className="text-sm text-emerald-600">attended</span>
                        </div>
                        {teams.length > 0 && (
                            <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-xl px-4 py-2">
                                <Trophy size={15} className="text-blue-500" />
                                <span className="text-sm font-semibold text-blue-700">{teams.length}</span>
                                <span className="text-sm text-blue-600">
                                    team{teams.length !== 1 ? 's' : ''}
                                </span>
                            </div>
                        )}
                    </div>
                </div>

                {loading && (
                    <div className="bg-white border border-gray-200 rounded-2xl p-12 text-center text-gray-400">
                        Loading participants...
                    </div>
                )}

                {!loading && regs.length === 0 && (
                    <div className="bg-white border border-gray-200 rounded-2xl p-16 text-center text-gray-400">
                        <Users size={32} className="mx-auto mb-3 opacity-30" />
                        <p className="font-medium">No participants registered yet</p>
                    </div>
                )}

                {/* Teams Section */}
                {!loading && teams.length > 0 && (
                    <section className="space-y-3">
                        <h2 className="text-xs font-bold uppercase tracking-widest text-gray-400 px-1">
                            Teams — {teams.length}
                        </h2>
                        <div className="space-y-3">
                            {teams.map((team) => (
                                <div
                                    key={team.id}
                                    className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm"
                                >
                                    <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 gap-3 flex-wrap">
                                        <div className="flex items-center gap-3 flex-wrap">
                                            <div>
                                                <p className="font-bold text-gray-900">{team.name}</p>
                                                <p className="text-xs text-gray-500">
                                                    {team.members.length} member{team.members.length !== 1 ? 's' : ''}
                                                    {team.team_code && (
                                                        <>
                                                            {' '}· Code:{' '}
                                                            <span className="font-mono font-semibold text-gray-800">
                                                                {team.team_code}
                                                            </span>
                                                        </>
                                                    )}
                                                    {team.status !== 'LOCKED' && team.join_code && (
                                                        <>
                                                            {' '}· Join:{' '}
                                                            <span className="font-mono font-semibold text-blue-700">
                                                                {team.join_code}
                                                            </span>
                                                        </>
                                                    )}
                                                </p>
                                            </div>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                                    team.status === 'LOCKED'
                                                        ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                                                        : 'bg-amber-100 text-amber-700 border border-amber-200'
                                                }`}
                                            >
                                                {team.status === 'LOCKED' ? 'Locked' : 'Draft / Open'}
                                            </span>
                                        </div>

                                        <div className="flex items-center gap-2 flex-wrap justify-end">
                                            {team.members.length > 1 && (
                                                <ChangeLeaderControl team={team} onChanged={flashSuccess} />
                                            )}
                                            {team.status !== 'LOCKED' ? (
                                                <button
                                                    type="button"
                                                    onClick={() => handleLockTeam(team)}
                                                    className="rounded-sm border border-emerald-300 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                                >
                                                    Lock Team
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => handleUnlockTeam(team)}
                                                    className="rounded-sm border border-amber-300 px-2 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-50 cursor-pointer"
                                                >
                                                    Unlock Team
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteTeam(team)}
                                                className="rounded-sm border border-red-300 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                                            >
                                                Delete Team
                                            </button>
                                        </div>
                                    </div>

                                    <div className="divide-y divide-gray-100">
                                        {team.members.map((reg) => {
                                            const isLeader =
                                                reg.member_role === 'LEADER' ||
                                                reg.user_id === team.leader_user_id;
                                            const fullName =
                                                `${reg.user_first_name || ''} ${reg.user_last_name || ''}`.trim() ||
                                                reg.user_id;
                                            return (
                                                <div
                                                    key={reg.id}
                                                    className="flex items-center justify-between px-5 py-3 hover:bg-gray-50 transition-colors"
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <div
                                                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                                                isLeader
                                                                    ? 'bg-amber-100 text-amber-700'
                                                                    : 'bg-gray-100 text-gray-500'
                                                            }`}
                                                        >
                                                            {(reg.user_first_name || '?')[0]}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="text-sm font-semibold text-gray-900 truncate">
                                                                {fullName}
                                                                {isLeader && (
                                                                    <span className="ml-2 text-xs font-normal text-amber-600">
                                                                        Leader
                                                                    </span>
                                                                )}
                                                            </p>
                                                            <p className="text-xs text-gray-500 truncate">
                                                                {reg.user_email}
                                                                {reg.user_shackles_id && ` · ${reg.user_shackles_id}`}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        {reg.attended && (
                                                            <CheckCircle2 size={14} className="text-emerald-500" />
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteMember(reg, true)}
                                                            className="rounded-sm border border-red-300 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                                                        >
                                                            Delete Member
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {/* Individual Participants Section */}
                {!loading && individuals.length > 0 && (
                    <section className="space-y-3">
                        <h2 className="text-xs font-bold uppercase tracking-widest text-gray-400 px-1">
                            Individual Participants — {individuals.length}
                        </h2>
                        <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm divide-y divide-gray-100">
                            {individuals.map((reg) => {
                                const fullName =
                                    `${reg.user_first_name || ''} ${reg.user_last_name || ''}`.trim() ||
                                    reg.user_id;
                                return (
                                    <div
                                        key={reg.id}
                                        className="flex items-center justify-between px-5 py-3 hover:bg-gray-50 transition-colors"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-500 shrink-0">
                                                {(reg.user_first_name || '?')[0]}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-gray-900 truncate">
                                                    {fullName}
                                                </p>
                                                <p className="text-xs text-gray-500 truncate">
                                                    {reg.user_email}
                                                    {reg.user_shackles_id && ` · ${reg.user_shackles_id}`}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {reg.attended && (
                                                <CheckCircle2 size={14} className="text-emerald-500" />
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteMember(reg, false)}
                                                className="rounded-sm border border-red-300 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                                            >
                                                Delete Participant
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}
            </div>
        </div>
    );
}
