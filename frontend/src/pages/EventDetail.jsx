import { useEffect, useState, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import {
    Calendar,
    MapPin,
    Clock,
    AlertCircle,
    CheckCircle2,
    ArrowLeft,
    Plus,
    UserPlus,
} from 'lucide-react';

export default function EventDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();

    const [event, setEvent] = useState(null);
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    // Registration statuses
    const [isRegistered, setIsRegistered] = useState(false);
    const [existingTeam, setExistingTeam] = useState(null);

    // Form inputs for team
    const [createTeamName, setCreateTeamName] = useState('');
    const [joinCode, setJoinCode] = useState('');
    const [activeTab, setActiveTab] = useState('create'); // 'create' or 'join'

    const loadData = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const ev = await api.getEvent(id);
            setEvent(ev);

            if (user) {
                if (ev.participation_mode === 'INDIVIDUAL') {
                    const myRegs = await api.listMyRegistrations();
                    const found = myRegs.find((r) => r.event_id === id);
                    if (found) setIsRegistered(true);
                } else if (ev.participation_mode === 'TEAM') {
                    const myTeams = await api.listMyTeams();
                    const found = myTeams.find((t) => t.event_id === id);
                    if (found) setExistingTeam(found);
                }
            }
        } catch (err) {
            setError(err.message || 'Failed to load event details.');
        } finally {
            setLoading(false);
        }
    }, [id, user]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleIndividualRegister = async () => {
        if (!user) {
            navigate('/login');
            return;
        }
        setActionLoading(true);
        setError('');
        setSuccessMsg('');
        try {
            await api.registerForEvent(id);
            setIsRegistered(true);
            setSuccessMsg('You are successfully registered for this event!');
        } catch (err) {
            setError(err.message || 'Registration failed.');
        } finally {
            setActionLoading(false);
        }
    };

    const handleCreateTeam = async (e) => {
        e.preventDefault();
        if (!user) {
            navigate('/login');
            return;
        }
        if (!createTeamName.trim()) {
            setError('Please enter a team name.');
            return;
        }
        setActionLoading(true);
        setError('');
        setSuccessMsg('');
        try {
            const team = await api.createTeam({
                event_id: id,
                name: createTeamName.trim(),
            });
            setExistingTeam(team);
            setSuccessMsg(`Team "${team.name}" created! Team Code: ${team.team_code}`);
        } catch (err) {
            setError(err.message || 'Could not create team.');
        } finally {
            setActionLoading(false);
        }
    };

    const handleJoinTeam = async (e) => {
        e.preventDefault();
        if (!user) {
            navigate('/login');
            return;
        }
        if (!joinCode.trim()) {
            setError('Please enter the team or join code.');
            return;
        }
        setActionLoading(true);
        setError('');
        setSuccessMsg('');
        try {
            const team = await api.joinTeam({
                event_id: id,
                join_code: joinCode.trim(),
            });
            setExistingTeam(team);
            setSuccessMsg(`Successfully joined team "${team.name}"!`);
        } catch (err) {
            setError(err.message || 'Failed to join team. Check the code.');
        } finally {
            setActionLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="flex-1 flex items-center justify-center min-h-[50vh]">
                <div className="w-8 h-8 border-2 border-zinc-900 border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (!event) {
        return (
            <div className="flex-1 max-w-lg mx-auto py-16 px-4 text-center">
                <AlertCircle size={32} className="mx-auto text-red-500 mb-3" />
                <h2 className="text-lg font-semibold text-zinc-900 mb-1">Event Not Found</h2>
                <p className="text-xs text-zinc-500 mb-4">{error || 'This event does not exist or has been removed.'}</p>
                <Link
                    to="/events"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-zinc-900 text-white rounded-lg text-xs font-medium"
                >
                    <ArrowLeft size={14} /> Back to Events
                </Link>
            </div>
        );
    }

    return (
        <div className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8">
            <Link
                to="/events"
                className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-900 mb-6 font-medium transition"
            >
                <ArrowLeft size={14} /> Back to Catalog
            </Link>

            {/* Top Overview Card */}
            <div className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 mb-8 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <span className="text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded bg-zinc-100 text-zinc-800">
                        {event.category?.replace('_', ' ')}
                    </span>
                    <span className="text-xs font-mono text-zinc-600 bg-zinc-50 border border-zinc-200 px-2 py-1 rounded">
                        {event.participation_mode === 'TEAM'
                            ? `Team Size: ${event.team_min_size || 2} - ${event.team_max_size || 4} Members`
                            : 'Individual Event'}
                    </span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-bold text-zinc-900 mb-3">
                    {event.name}
                </h1>
                <p className="text-sm text-zinc-600 leading-relaxed mb-6 whitespace-pre-line">
                    {event.description || 'No detailed description provided.'}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-zinc-100 text-xs">
                    <div className="flex items-center gap-2.5 text-zinc-600">
                        <MapPin size={16} className="text-zinc-400 shrink-0" />
                        <div>
                            <span className="text-zinc-400 block text-[10px] uppercase font-semibold">Venue</span>
                            <span className="font-medium text-zinc-800">{event.venue || 'Campus Auditorium'}</span>
                        </div>
                    </div>
                    <div className="flex items-center gap-2.5 text-zinc-600">
                        <Calendar size={16} className="text-zinc-400 shrink-0" />
                        <div>
                            <span className="text-zinc-400 block text-[10px] uppercase font-semibold">Schedule Date</span>
                            <span className="font-medium text-zinc-800">
                                {event.date
                                    ? new Date(event.date).toLocaleDateString()
                                    : event.day_label || 'TBA'}
                            </span>
                        </div>
                    </div>
                    <div className="flex items-center gap-2.5 text-zinc-600">
                        <Clock size={16} className="text-zinc-400 shrink-0" />
                        <div>
                            <span className="text-zinc-400 block text-[10px] uppercase font-semibold">Time</span>
                            <span className="font-medium text-zinc-800">
                                {event.is_all_day
                                    ? 'All Day'
                                    : event.date
                                      ? new Date(event.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                      : 'TBA'}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Notification Messages */}
            {error && (
                <div className="p-4 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl mb-6 flex items-start gap-2">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{error}</span>
                </div>
            )}
            {successMsg && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl mb-6 flex items-start gap-2">
                    <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                    <span>{successMsg}</span>
                </div>
            )}

            {/* Registration Action Section */}
            <div className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 shadow-sm">
                <h2 className="text-lg font-bold text-zinc-900 mb-2">Event Registration</h2>

                {!user ? (
                    <div className="p-5 border border-zinc-200 bg-zinc-50 rounded-lg text-center">
                        <p className="text-xs text-zinc-600 mb-3">
                            You must be logged in with a verified account to register for events.
                        </p>
                        <div className="flex items-center justify-center gap-3">
                            <Link
                                to="/login"
                                className="px-4 py-2 bg-zinc-900 text-white rounded-lg text-xs font-medium hover:bg-zinc-800 transition"
                            >
                                Login
                            </Link>
                            <Link
                                to="/register"
                                className="px-4 py-2 border border-zinc-200 bg-white text-zinc-800 rounded-lg text-xs font-medium hover:bg-zinc-50 transition"
                            >
                                Create Account
                            </Link>
                        </div>
                    </div>
                ) : event.participation_mode === 'INDIVIDUAL' ? (
                    <div>
                        {isRegistered ? (
                            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between">
                                <div className="flex items-center gap-2 text-emerald-800 text-xs font-medium">
                                    <CheckCircle2 size={16} />
                                    <span>You are registered for this individual event!</span>
                                </div>
                                <Link
                                    to="/dashboard"
                                    className="px-3 py-1.5 bg-emerald-700 text-white rounded text-xs font-medium hover:bg-emerald-800"
                                >
                                    My Dashboard
                                </Link>
                            </div>
                        ) : (
                            <div>
                                <p className="text-xs text-zinc-600 mb-4">
                                    Click below to register your spot for this solo competition.
                                </p>
                                <button
                                    type="button"
                                    disabled={actionLoading}
                                    onClick={handleIndividualRegister}
                                    className="px-6 py-2.5 bg-zinc-900 text-white text-xs font-medium rounded-lg hover:bg-zinc-800 transition disabled:opacity-50 cursor-pointer"
                                >
                                    {actionLoading ? 'Registering...' : 'Register as Individual'}
                                </button>
                            </div>
                        )}
                    </div>
                ) : (
                    /* TEAM EVENT FLOW */
                    <div>
                        {existingTeam ? (
                            <div className="p-5 bg-zinc-50 border border-zinc-200 rounded-lg">
                                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-3">
                                    <div>
                                        <span className="text-[10px] uppercase font-bold text-zinc-400">Your Team</span>
                                        <h3 className="text-base font-bold text-zinc-900">{existingTeam.name}</h3>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-mono bg-zinc-200 text-zinc-800 px-2 py-1 rounded">
                                            Code: {existingTeam.team_code}
                                        </span>
                                        <Link
                                            to={`/teams/${existingTeam.id}`}
                                            className="px-4 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-lg hover:bg-zinc-800 transition"
                                        >
                                            Manage Team
                                        </Link>
                                    </div>
                                </div>
                                <p className="text-xs text-zinc-500">
                                    Status: <span className="font-semibold">{existingTeam.status}</span> • Members:{' '}
                                    <span className="font-semibold">{existingTeam.member_count}</span>
                                </p>
                            </div>
                        ) : (
                            <div>
                                <div className="flex border-b border-zinc-200 mb-5">
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('create')}
                                        className={`pb-2.5 px-4 text-xs font-medium border-b-2 transition cursor-pointer ${
                                            activeTab === 'create'
                                                ? 'border-zinc-900 text-zinc-900'
                                                : 'border-transparent text-zinc-500 hover:text-zinc-800'
                                        }`}
                                    >
                                        <Plus size={14} className="inline mr-1 -mt-0.5" />
                                        Create New Team
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('join')}
                                        className={`pb-2.5 px-4 text-xs font-medium border-b-2 transition cursor-pointer ${
                                            activeTab === 'join'
                                                ? 'border-zinc-900 text-zinc-900'
                                                : 'border-transparent text-zinc-500 hover:text-zinc-800'
                                        }`}
                                    >
                                        <UserPlus size={14} className="inline mr-1 -mt-0.5" />
                                        Join with Invite / Code
                                    </button>
                                </div>

                                {activeTab === 'create' ? (
                                    <form onSubmit={handleCreateTeam} className="space-y-4 max-w-md">
                                        <div>
                                            <label className="block text-xs font-medium text-zinc-700 mb-1">
                                                Team Name
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                placeholder="e.g. AlgoWarriors"
                                                value={createTeamName}
                                                onChange={(e) => setCreateTeamName(e.target.value)}
                                                className="w-full px-3 py-2 text-xs border border-zinc-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-zinc-900"
                                            />
                                        </div>
                                        <button
                                            type="submit"
                                            disabled={actionLoading}
                                            className="px-5 py-2.5 bg-zinc-900 text-white text-xs font-medium rounded-lg hover:bg-zinc-800 transition disabled:opacity-50 cursor-pointer"
                                        >
                                            {actionLoading ? 'Creating Team...' : 'Create Team & Become Leader'}
                                        </button>
                                    </form>
                                ) : (
                                    <form onSubmit={handleJoinTeam} className="space-y-4 max-w-md">
                                        <div>
                                            <label className="block text-xs font-medium text-zinc-700 mb-1">
                                                Enter Team Code or Join Code
                                            </label>
                                            <input
                                                type="text"
                                                required
                                                placeholder="e.g. TM-9481 or JOIN-XXXX"
                                                value={joinCode}
                                                onChange={(e) => setJoinCode(e.target.value)}
                                                className="w-full px-3 py-2 text-xs border border-zinc-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-zinc-900 font-mono"
                                            />
                                        </div>
                                        <button
                                            type="submit"
                                            disabled={actionLoading}
                                            className="px-5 py-2.5 bg-zinc-900 text-white text-xs font-medium rounded-lg hover:bg-zinc-800 transition disabled:opacity-50 cursor-pointer"
                                        >
                                            {actionLoading ? 'Joining...' : 'Join Team'}
                                        </button>
                                    </form>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
