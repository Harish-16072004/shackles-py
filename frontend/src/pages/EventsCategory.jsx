import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Calendar, MapPin, Users, User, X, ExternalLink, ChevronRight, ChevronLeft } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { safeHref } from '../lib/safeHref';

function formatSchedule(date, endDate) {
    if (!date) return 'TBD';
    const start = new Date(date).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
    });
    if (!endDate) return start;
    const end = new Date(endDate).toLocaleString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
    });
    return `${start} – ${end}`;
}

function formatShortDate(date) {
    if (!date) return 'TBD';
    return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

const TEAM_NAME_REGEX = /^[A-Za-z0-9 _-]{3,40}$/;

function validateTeamName(name) {
    const trimmed = name.trim();
    if (!trimmed) return 'Team name is required.';
    if (!TEAM_NAME_REGEX.test(trimmed)) {
        return 'Team Name should be 3-40 characters consisting of letters, numbers, spaces, - or _ only.';
    }
    return null;
}

const accentMap = {
    TECHNICAL: {
        border: 'border-rose-200',
        bg: 'bg-rose-50',
        text: 'text-rose-600',
        badge: 'bg-rose-100 text-rose-700',
        hoverBorder: 'hover:border-rose-400',
        cardGlow: 'hover:shadow-rose-100/60',
    },
    'NON-TECHNICAL': {
        border: 'border-cyan-200',
        bg: 'bg-cyan-50',
        text: 'text-cyan-600',
        badge: 'bg-cyan-100 text-cyan-700',
        hoverBorder: 'hover:border-cyan-400',
        cardGlow: 'hover:shadow-cyan-100/60',
    },
    SPECIAL: {
        border: 'border-emerald-200',
        bg: 'bg-emerald-50',
        text: 'text-emerald-600',
        badge: 'bg-emerald-100 text-emerald-700',
        hoverBorder: 'hover:border-emerald-400',
        cardGlow: 'hover:shadow-emerald-100/60',
    },
    WORKSHOP: {
        border: 'border-amber-200',
        bg: 'bg-amber-50',
        text: 'text-amber-600',
        badge: 'bg-amber-100 text-amber-700',
        hoverBorder: 'hover:border-amber-400',
        cardGlow: 'hover:shadow-amber-100/60',
    },
};

export default function EventsCategory({ title, category, typeFilter }) {
    const { user } = useAuth();
    const [searchParams] = useSearchParams();
    const accentKey = category === 'WORKSHOP' ? 'WORKSHOP' : (typeFilter || 'TECHNICAL').toUpperCase();
    const accent = accentMap[accentKey] || accentMap.TECHNICAL;

    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedEvent, setSelectedEvent] = useState(null);
    const [teamName, setTeamName] = useState('');
    const [joinCode, setJoinCode] = useState(searchParams.get('joinCode') || searchParams.get('teamCode') || '');
    const [latestTeamCode, setLatestTeamCode] = useState(null);
    const [registering, setRegistering] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const [feedbackType, setFeedbackType] = useState('error');
    const [myTeamsByEventId, setMyTeamsByEventId] = useState({});
    const [individualEventIds, setIndividualEventIds] = useState([]);

    const fetchMyRegistrations = useCallback(async () => {
        if (!user) return;
        try {
            const [regs, teams] = await Promise.all([
                api.listMyRegistrations().catch(() => []),
                api.listMyTeams().catch(() => []),
            ]);
            const teamMap = {};
            (Array.isArray(teams) ? teams : []).forEach((t) => {
                teamMap[t.event_id] = t;
            });
            setMyTeamsByEventId(teamMap);
            setIndividualEventIds(
                (Array.isArray(regs) ? regs : []).filter((r) => !r.team_id).map((r) => r.event_id)
            );
        } catch {
            // ignore
        }
    }, [user]);

    useEffect(() => {
        let active = true;
        setLoading(true);
        const params = {};
        if (category) params.category = category;
        if (typeFilter) params.type = typeFilter;
        api.listEvents(params)
            .then((data) => {
                if (active) setEvents(Array.isArray(data) ? data : []);
            })
            .catch(() => {
                if (active) setEvents([]);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [category, typeFilter]);

    useEffect(() => {
        fetchMyRegistrations();
    }, [fetchMyRegistrations]);

    useEffect(() => {
        const handler = (e) => {
            if (e.key === 'Escape') setSelectedEvent(null);
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, []);

    const isTeamEvent = (mode) => mode === 'TEAM';
    const isRegistered = (eventId) => Boolean(myTeamsByEventId[eventId]) || individualEventIds.includes(eventId);

    const handleOpenEvent = (event) => {
        setTeamName('');
        setJoinCode('');
        setLatestTeamCode(null);
        setFeedback(null);
        setRegistering(false);
        setSelectedEvent(event);
    };

    const handleRegisterIndividual = async () => {
        if (!selectedEvent) return;
        setRegistering(true);
        setFeedback(null);
        try {
            await api.registerForEvent(selectedEvent.id);
            setFeedbackType('success');
            setFeedback('Registered successfully!');
            await fetchMyRegistrations();
        } catch (err) {
            setFeedbackType('error');
            setFeedback(err.message || 'Registration failed.');
        } finally {
            setRegistering(false);
        }
    };

    const handleCreateTeam = async () => {
        if (!selectedEvent) return;
        const nameError = validateTeamName(teamName);
        if (nameError) {
            setFeedbackType('error');
            setFeedback(nameError);
            return;
        }
        setRegistering(true);
        setFeedback(null);
        try {
            const res = await api.createTeam({
                event_id: selectedEvent.id,
                name: teamName.trim(),
            });
            setLatestTeamCode(res.join_code || res.team_code || null);
            setFeedbackType('success');
            setFeedback('Team created! Share the code below with teammates.');
            await fetchMyRegistrations();
        } catch (err) {
            setFeedbackType('error');
            setFeedback(err.message || 'Failed to create team.');
        } finally {
            setRegistering(false);
        }
    };

    const handleJoinTeam = async () => {
        if (!selectedEvent || !joinCode.trim()) return;
        setRegistering(true);
        setFeedback(null);
        try {
            await api.joinTeam({
                event_id: selectedEvent.id,
                join_code: joinCode.trim().toUpperCase(),
            });
            setFeedbackType('success');
            setFeedback('Joined team successfully!');
            setJoinCode('');
            await fetchMyRegistrations();
        } catch (err) {
            setFeedbackType('error');
            setFeedback(err.message || 'Failed to join team.');
        } finally {
            setRegistering(false);
        }
    };

    const handleLockTeam = async () => {
        if (!selectedEvent) return;
        const myTeam = myTeamsByEventId[selectedEvent.id];
        if (!myTeam) return;
        if (!window.confirm(`Lock team "${myTeam.name}"? Once locked, only an admin can unlock it.`)) return;
        setRegistering(true);
        setFeedback(null);
        try {
            await api.lockTeam(myTeam.id);
            setFeedbackType('success');
            setFeedback('Team locked successfully!');
            await fetchMyRegistrations();
        } catch (err) {
            setFeedbackType('error');
            setFeedback(err.message || 'Failed to lock team.');
        } finally {
            setRegistering(false);
        }
    };

    return (
        <div className="pb-12">
            <div className="mb-8">
                {category !== 'WORKSHOP' && (
                    <Link
                        to="/events"
                        className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-gray-500 transition hover:text-gray-900"
                    >
                        <ChevronLeft size={16} />
                        Back to Events
                    </Link>
                )}
                <h1 className="text-3xl font-bold tracking-tight text-gray-900">
                    {title || accentKey}
                </h1>
            </div>

            {loading ? (
                <div className="p-8 text-center text-gray-500">Loading {title || accentKey}...</div>
            ) : events.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-200 py-24 text-center">
                    <Calendar size={48} className="mb-4 text-gray-300" />
                    <p className="text-base font-medium text-gray-400">No events in this category yet.</p>
                    <p className="mt-1 text-sm text-gray-400">Check back later or contact the organizers.</p>
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {events.map((event) => {
                        const registered = isRegistered(event.id);
                        const team = isTeamEvent(event.participation_mode);
                        return (
                            <button
                                type="button"
                                key={event.id}
                                onClick={() => handleOpenEvent(event)}
                                className={`group relative flex cursor-pointer flex-col rounded-2xl border-2 bg-white p-5 text-left shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg ${accent.border} ${accent.hoverBorder} ${accent.cardGlow}`}
                            >
                                {registered && (
                                    <span className="absolute right-3 top-3 rounded-full bg-green-100 px-2.5 py-0.5 text-[10px] font-semibold text-green-700">
                                        ✓ Registered
                                    </span>
                                )}
                                <h3 className="pr-20 text-lg font-bold text-gray-900 group-hover:text-gray-700">
                                    {event.name}
                                </h3>
                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                    <span
                                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${accent.badge}`}
                                    >
                                        {team ? <Users size={12} /> : <User size={12} />}
                                        {team ? 'Team' : 'Individual'}
                                    </span>
                                    {event.date && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-600">
                                            <Calendar size={12} />
                                            {formatShortDate(event.date)}
                                        </span>
                                    )}
                                    {team && (event.team_min_size || event.team_max_size) && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-600">
                                            {event.team_min_size ?? 2}–{event.team_max_size ?? 4} members
                                        </span>
                                    )}
                                    {event.trainer_name && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 border border-amber-100">
                                            Trainer: {event.trainer_name}
                                        </span>
                                    )}
                                </div>
                                {event.description && (
                                    <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-gray-500">
                                        {event.description}
                                    </p>
                                )}
                                <div
                                    className={`mt-auto flex items-center gap-1.5 pt-4 text-xs font-semibold uppercase tracking-wide ${accent.text}`}
                                >
                                    <span>View Details</span>
                                    <ChevronRight size={14} className="transition-transform group-hover:translate-x-0.5" />
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}

            {selectedEvent && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
                    onClick={() => setSelectedEvent(null)}
                >
                    <div
                        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="sticky top-0 z-10 flex items-start justify-between rounded-t-2xl border-b border-gray-100 bg-white px-6 pt-6 pb-4">
                            <div className="pr-8">
                                <h2 className="text-xl font-bold text-gray-900">{selectedEvent.name}</h2>
                                <div className="mt-2 flex flex-wrap gap-2">
                                    <span
                                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${accent.badge}`}
                                    >
                                        {isTeamEvent(selectedEvent.participation_mode) ? (
                                            <>
                                                <Users size={12} /> Team Event
                                            </>
                                        ) : (
                                            <>
                                                <User size={12} /> Individual Event
                                            </>
                                        )}
                                    </span>
                                    {(selectedEvent.date || selectedEvent.end_date) && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-600">
                                            <Calendar size={12} />
                                            {formatSchedule(selectedEvent.date, selectedEvent.end_date)}
                                        </span>
                                    )}
                                    {selectedEvent.venue && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-600">
                                            <MapPin size={12} />
                                            {selectedEvent.venue}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedEvent(null)}
                                className="absolute right-4 top-4 rounded-full p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 cursor-pointer"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="space-y-5 px-6 py-5">
                            <div>
                                <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-gray-400">
                                    About
                                </h4>
                                <p className="text-sm leading-relaxed text-gray-600">
                                    {selectedEvent.description || 'No description available.'}
                                </p>
                            </div>

                            {selectedEvent.rules_url && (
                                <div className="space-y-1.5">
                                    <a
                                        href={safeHref(selectedEvent.rules_url) || '#'}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`inline-flex items-center gap-2 rounded-lg border-2 ${accent.border} ${accent.bg} px-4 py-2.5 text-sm font-semibold ${accent.text} transition hover:opacity-80`}
                                    >
                                        <ExternalLink size={15} />
                                        Rules &amp; Regulations
                                    </a>
                                    <p className="text-xs text-gray-500">
                                        Please refer to the Rules &amp; Regulations before registering for this event.
                                    </p>
                                </div>
                            )}

                            <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-4">
                                <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
                                    Registration
                                </h4>

                                {!user ? (
                                    <Link
                                        to="/login"
                                        className="block w-full rounded-lg bg-gray-900 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-gray-800"
                                    >
                                        Login to Register
                                    </Link>
                                ) : isTeamEvent(selectedEvent.participation_mode) ? (
                                    myTeamsByEventId[selectedEvent.id] ? (
                                        (() => {
                                            const myTeam = myTeamsByEventId[selectedEvent.id];
                                            const isLocked = myTeam.status === 'LOCKED';
                                            const isLeader = myTeam.leader_user_id === user.id;
                                            return (
                                                <div className="space-y-3">
                                                    <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3">
                                                        <div className="flex items-center justify-between">
                                                            <p className="text-sm font-semibold text-green-700">✓ Registered</p>
                                                            <span
                                                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                                                    isLocked
                                                                        ? 'bg-emerald-100 text-emerald-800'
                                                                        : 'bg-amber-100 text-amber-800'
                                                                }`}
                                                            >
                                                                {isLocked ? 'Locked' : 'Open'}
                                                            </span>
                                                        </div>
                                                        <p className="mt-1 text-xs text-gray-600">
                                                            Team: <span className="font-semibold text-gray-900">{myTeam.name}</span>
                                                        </p>
                                                        {myTeam.team_code && (
                                                            <div className="mt-2 flex flex-wrap gap-4">
                                                                <div>
                                                                    <p className="text-[10px] font-semibold uppercase text-gray-500">
                                                                        Team Code
                                                                    </p>
                                                                    <p className="font-mono text-base font-bold tracking-widest text-gray-900">
                                                                        {myTeam.team_code}
                                                                    </p>
                                                                </div>
                                                                {!isLocked && myTeam.join_code && (
                                                                    <div>
                                                                        <p className="text-[10px] font-semibold uppercase text-gray-500">
                                                                            Join Code
                                                                        </p>
                                                                        <p className="font-mono text-base font-bold tracking-widest text-gray-900">
                                                                            {myTeam.join_code}
                                                                        </p>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                    {isLeader && !isLocked && (
                                                        <button
                                                            type="button"
                                                            onClick={handleLockTeam}
                                                            disabled={registering}
                                                            className="w-full cursor-pointer rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
                                                        >
                                                            {registering ? 'Locking…' : 'Lock Team'}
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })()
                                    ) : (
                                        <div className="space-y-3">
                                            <div>
                                                <label className="mb-1 block text-xs font-medium text-gray-600">
                                                    Create a new team
                                                </label>
                                                <div className="flex gap-2">
                                                    <input
                                                        value={teamName}
                                                        onChange={(e) => setTeamName(e.target.value)}
                                                        placeholder="Enter team name (3–40 chars)"
                                                        disabled={registering}
                                                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:border-gray-500 focus:outline-none"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={handleCreateTeam}
                                                        disabled={registering || !teamName.trim()}
                                                        className="shrink-0 cursor-pointer rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                                                    >
                                                        Create
                                                    </button>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <div className="h-px flex-1 bg-gray-200" />
                                                <span className="text-xs text-gray-400">or join existing</span>
                                                <div className="h-px flex-1 bg-gray-200" />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs font-medium text-gray-600">
                                                    Join with a code
                                                </label>
                                                <div className="flex gap-2">
                                                    <input
                                                        value={joinCode}
                                                        onChange={(e) => setJoinCode(e.target.value)}
                                                        placeholder="Enter join code"
                                                        disabled={registering}
                                                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm focus:border-gray-500 focus:outline-none"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={handleJoinTeam}
                                                        disabled={registering || !joinCode.trim()}
                                                        className="shrink-0 cursor-pointer rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                                                    >
                                                        Join
                                                    </button>
                                                </div>
                                            </div>
                                            {latestTeamCode && (
                                                <div className="rounded-lg border border-gray-200 bg-white px-4 py-3">
                                                    <p className="text-xs text-gray-500">Team created! Share this code:</p>
                                                    <p className="mt-1 font-mono text-2xl font-bold tracking-widest text-gray-900">
                                                        {latestTeamCode}
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    )
                                ) : individualEventIds.includes(selectedEvent.id) ? (
                                    <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3">
                                        <p className="text-sm font-semibold text-green-700">✓ Registered for this event</p>
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={handleRegisterIndividual}
                                        disabled={registering}
                                        className="w-full cursor-pointer rounded-lg bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
                                    >
                                        {registering ? 'Registering…' : 'Register Now'}
                                    </button>
                                )}

                                {feedback && (
                                    <div
                                        className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                                            feedbackType === 'success'
                                                ? 'border-green-200 bg-green-50 text-green-700'
                                                : 'border-red-200 bg-red-50 text-red-700'
                                        }`}
                                    >
                                        {feedback}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
