import { useEffect, useState, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import {
    Lock,
    Trash2,
    Copy,
    ArrowLeft,
    CheckCircle2,
    AlertCircle,
    FileText,
} from 'lucide-react';

export default function TeamDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user, isStaff } = useAuth();

    const [team, setTeam] = useState(null);
    const [paper, setPaper] = useState(null);
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);

    // Form inputs
    const [inviteEmail, setInviteEmail] = useState('');

    // Notifications
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    const loadTeamData = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const data = await api.getTeam(id);
            setTeam(data);

            // Fetch paper submission if any
            try {
                const p = await api.getTeamPaper(id);
                setPaper(p);
            } catch {
                setPaper(null);
            }
        } catch (err) {
            setError(err.message || 'Failed to load team details.');
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        loadTeamData();
    }, [loadTeamData]);

    const isLeader = team?.leader_user_id === user?.id;
    const canManage = isLeader || isStaff;

    const handleSendInvite = async (e) => {
        e.preventDefault();
        if (!inviteEmail.trim()) return;
        setActionLoading(true);
        setError('');
        setSuccessMsg('');
        try {
            await api.sendTeamInvites(id, [inviteEmail.trim()]);
            setSuccessMsg(`Invitation dispatched to ${inviteEmail}!`);
            setInviteEmail('');
        } catch (err) {
            setError(err.message || 'Failed to send invite.');
        } finally {
            setActionLoading(false);
        }
    };

    const handleLockTeam = async () => {
        if (!confirm('Locking this team finalizes your roster. No more members can be added. Proceed?')) {
            return;
        }
        setActionLoading(true);
        setError('');
        setSuccessMsg('');
        try {
            const updated = await api.lockTeam(id);
            setTeam({ ...team, status: updated.status, locked_at: updated.locked_at });
            setSuccessMsg('Team roster has been locked successfully.');
        } catch (err) {
            setError(err.message || 'Could not lock team.');
        } finally {
            setActionLoading(false);
        }
    };

    const handleRemoveMember = async (memberUserId) => {
        if (!confirm('Are you sure you want to remove this member from the team?')) return;
        setActionLoading(true);
        setError('');
        setSuccessMsg('');
        try {
            await api.removeTeamMember(id, memberUserId);
            setSuccessMsg('Member removed.');
            if (memberUserId === user?.id) {
                navigate('/dashboard');
                return;
            }
            await loadTeamData();
        } catch (err) {
            setError(err.message || 'Could not remove member.');
        } finally {
            setActionLoading(false);
        }
    };

    const copyToClipboard = (text) => {
        navigator.clipboard.writeText(text);
        setSuccessMsg('Copied to clipboard!');
        setTimeout(() => setSuccessMsg(''), 2000);
    };

    if (loading) {
        return (
            <div className="flex-1 flex items-center justify-center min-h-[50vh]">
                <div className="w-8 h-8 border-2 border-zinc-900 border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (!team) {
        return (
            <div className="flex-1 max-w-lg mx-auto py-16 px-4 text-center">
                <AlertCircle size={32} className="mx-auto text-red-500 mb-3" />
                <h2 className="text-lg font-semibold text-zinc-900 mb-1">Team Not Found</h2>
                <p className="text-xs text-zinc-500 mb-4">{error || 'Team record could not be loaded.'}</p>
                <Link
                    to="/dashboard"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-zinc-900 text-white rounded-lg text-xs font-medium"
                >
                    <ArrowLeft size={14} /> Return to Dashboard
                </Link>
            </div>
        );
    }

    return (
        <div className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8">
            <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-900 mb-6 font-medium transition"
            >
                <ArrowLeft size={14} /> Back to Dashboard
            </Link>

            {/* Notifications */}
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

            {/* Team Overview Card */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 mb-8 shadow-sm">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-zinc-100 text-zinc-800">
                                {team.team_code}
                            </span>
                            <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded ${team.status === 'LOCKED'
                                        ? 'bg-zinc-900 text-white'
                                        : 'bg-emerald-100 text-emerald-800'
                                    }`}
                            >
                                {team.status}
                            </span>
                        </div>
                        <h1 className="text-2xl font-bold text-zinc-900">{team.name}</h1>
                    </div>

                    {canManage && team.status !== 'LOCKED' && (
                        <button
                            type="button"
                            disabled={actionLoading}
                            onClick={handleLockTeam}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-zinc-900 text-white text-xs font-medium rounded-lg hover:bg-zinc-800 transition disabled:opacity-50 cursor-pointer"
                        >
                            <Lock size={13} />
                            <span>Lock Team Roster</span>
                        </button>
                    )}
                </div>

                {/* Team Join / Invite code box */}
                <div className="mt-6 p-4 bg-zinc-50 border border-zinc-200 rounded-xl flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div>
                        <span className="text-[10px] uppercase font-bold text-zinc-400 block">
                            Sharable Join Code
                        </span>
                        <span className="font-mono font-bold text-base text-zinc-900">
                            {team.join_code || team.team_code}
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => copyToClipboard(team.join_code || team.team_code)}
                            className="px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-zinc-700 hover:bg-zinc-100 flex items-center gap-1.5 transition cursor-pointer"
                        >
                            <Copy size={13} /> Copy Code
                        </button>
                    </div>
                </div>
            </div>

            {/* Roster & Member List */}
            <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 mb-8 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base font-bold text-zinc-900">
                        Team Members ({team.members?.length || team.member_count})
                    </h2>
                </div>

                <div className="divide-y divide-zinc-100">
                    {team.members?.map((m) => (
                        <div
                            key={m.user_id}
                            className="py-3 flex items-center justify-between text-xs"
                        >
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full bg-zinc-100 text-zinc-700 flex items-center justify-center font-bold text-xs uppercase">
                                    {m.first_name?.[0] || 'U'}
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-semibold text-zinc-900">
                                            {m.first_name} {m.last_name}
                                        </span>
                                        {m.user_id === team.leader_user_id && (
                                            <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-medium">
                                                LEADER
                                            </span>
                                        )}
                                    </div>
                                    <span className="text-zinc-500 font-mono text-[11px]">{m.email}</span>
                                </div>
                            </div>

                            {canManage && team.status !== 'LOCKED' && m.user_id !== team.leader_user_id && (
                                <button
                                    type="button"
                                    disabled={actionLoading}
                                    onClick={() => handleRemoveMember(m.user_id)}
                                    className="p-1.5 text-zinc-400 hover:text-red-600 transition"
                                    title="Remove member"
                                >
                                    <Trash2 size={15} />
                                </button>
                            )}
                        </div>
                    ))}
                </div>

                {/* Send Invite Input (Leader/Staff only) */}
                {canManage && team.status !== 'LOCKED' && (
                    <form onSubmit={handleSendInvite} className="mt-6 pt-6 border-t border-zinc-100">
                        <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                            Invite Teammate via Email
                        </label>
                        <div className="flex gap-2">
                            <input
                                type="email"
                                required
                                placeholder="teammate@college.edu"
                                value={inviteEmail}
                                onChange={(e) => setInviteEmail(e.target.value)}
                                className="flex-1 px-3 py-2 text-xs border border-zinc-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-zinc-900"
                            />
                            <button
                                type="submit"
                                disabled={actionLoading}
                                className="px-4 py-2 bg-zinc-900 text-white rounded-lg text-xs font-medium hover:bg-zinc-800 transition disabled:opacity-50 cursor-pointer"
                            >
                                Send Invite
                            </button>
                        </div>
                    </form>
                )}
            </div>

            {/* Paper Submission Panel (only for document-submission events) */}
            {team.event?.requires_document_submission && (
                <div className="bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2">
                            <FileText size={18} className="text-zinc-900" />
                            <h2 className="text-base font-bold text-zinc-900">Document Submission</h2>
                        </div>
                        {team.status === 'LOCKED' && canManage && (
                            <Link
                                to={`/submit-abstract/${team.id}`}
                                className="px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800"
                            >
                                Upload Abstract / Presentation
                            </Link>
                        )}
                    </div>
                    <p className="text-xs text-zinc-500 mb-4">
                        Upload your abstract (.doc, .docx, .pdf) and, if selected, your final presentation (.ppt, .pptx) from the submission page.
                    </p>
                    {paper?.selection_status && (
                        <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg text-xs flex items-center justify-between">
                            <span className="text-zinc-600">Review Status:</span>
                            <span className="font-semibold uppercase tracking-wider font-mono text-zinc-900">
                                {paper.selection_status}
                            </span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}