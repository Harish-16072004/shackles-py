import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
    CheckCircle2,
    ChevronLeft,
    Clock,
    ExternalLink,
    FileText,
    Presentation,
    Upload,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { safeHref } from '../lib/safeHref';

const ABSTRACT_EXTS = ['.doc', '.docx', '.pdf'];
const ABSTRACT_MAX_BYTES = 10 * 1024 * 1024;
const PRESENTATION_EXTS = ['.ppt', '.pptx'];
const PRESENTATION_MAX_BYTES = 25 * 1024 * 1024;

function formatDateTime(iso) {
    if (!iso) return null;
    try {
        return new Intl.DateTimeFormat('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
        }).format(new Date(iso));
    } catch {
        return iso;
    }
}

function formatBytes(bytes) {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function validateFile(file, allowedExts, maxBytes, label) {
    if (!file) return `Please select a ${label} file.`;
    const lower = (file.name || '').toLowerCase();
    const ok = allowedExts.some((ext) => lower.endsWith(ext));
    if (!ok) {
        return `Invalid ${label} format. Please select a ${allowedExts.join(', ')} file.`;
    }
    if (file.size === 0) return 'Selected file is empty.';
    if (file.size > maxBytes) {
        return `File is too large. Maximum size is ${maxBytes / (1024 * 1024)} MB.`;
    }
    return null;
}

export default function SubmitAbstract() {
    const { teamId } = useParams();
    const { user } = useAuth();
    const [team, setTeam] = useState(null);
    const [paper, setPaper] = useState(null);
    const [abstractFile, setAbstractFile] = useState(null);
    const [presentationFile, setPresentationFile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busyKind, setBusyKind] = useState(null); // 'abstract' | 'presentation' | null
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [loadError, setLoadError] = useState('');

    useEffect(() => {
        setLoading(true);
        setLoadError('');
        Promise.all([
            api.getTeam(teamId).catch((err) => {
                setLoadError(err.message || 'Failed to load team details.');
                return null;
            }),
            api.getTeamPaper(teamId).catch(() => null),
        ])
            .then(([t, p]) => {
                setTeam(t);
                setPaper(p);
            })
            .finally(() => setLoading(false));
    }, [teamId]);

    const isLeader =
        Boolean(user && team && team.leader_user_id === user.id) || user?.role === 'ADMIN';

    const abstractDeadlinePassed =
        Boolean(paper?.abstract_deadline) && new Date(paper.abstract_deadline) < new Date();
    const presentationDeadlinePassed =
        Boolean(paper?.presentation_deadline) &&
        new Date(paper.presentation_deadline) < new Date();

    const handleAbstractSubmit = async (e) => {
        e.preventDefault();
        setMessage('');
        setError('');
        const validationErr = validateFile(
            abstractFile,
            ABSTRACT_EXTS,
            ABSTRACT_MAX_BYTES,
            'abstract'
        );
        if (validationErr) {
            setError(validationErr);
            return;
        }
        setBusyKind('abstract');
        try {
            const res = await api.uploadAbstractFile(teamId, abstractFile);
            setPaper(res);
            setAbstractFile(null);
            setMessage('Abstract document uploaded successfully.');
            const input = document.getElementById('abstract-file-input');
            if (input) input.value = '';
        } catch (err) {
            setError(err.message || 'Failed to upload abstract document.');
        } finally {
            setBusyKind(null);
        }
    };

    const handlePresentationSubmit = async (e) => {
        e.preventDefault();
        setMessage('');
        setError('');
        const validationErr = validateFile(
            presentationFile,
            PRESENTATION_EXTS,
            PRESENTATION_MAX_BYTES,
            'presentation'
        );
        if (validationErr) {
            setError(validationErr);
            return;
        }
        setBusyKind('presentation');
        try {
            const res = await api.uploadPresentationFile(teamId, presentationFile);
            setPaper(res);
            setPresentationFile(null);
            setMessage('Presentation uploaded successfully.');
            const input = document.getElementById('presentation-file-input');
            if (input) input.value = '';
        } catch (err) {
            setError(err.message || 'Failed to upload presentation.');
        } finally {
            setBusyKind(null);
        }
    };

    const statusBadgeClass =
        paper?.selection_status === 'SELECTED'
            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
            : paper?.selection_status === 'REJECTED'
              ? 'bg-red-100 text-red-800 border-red-200'
              : 'bg-amber-100 text-amber-800 border-amber-200';

    return (
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 md:gap-8">
            <Link
                to="/userDashboard"
                className="inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-gray-900"
            >
                <ChevronLeft className="h-4 w-4" />
                Back to Dashboard
            </Link>

            <section className="rounded-2xl border border-gray-200 bg-white p-6 md:p-8 shadow-xs">
                <div className="mb-6 border-b border-gray-100 pb-6 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                    <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-gray-500 mb-1">
                            Document Submission
                        </p>
                        <h1 className="text-2xl font-bold text-gray-900 md:text-3xl">
                            {loading
                                ? 'Loading...'
                                : team?.event?.name || paper?.event_name || 'Paper Submission'}
                        </h1>
                        {team && (
                            <p className="mt-2 text-sm text-gray-600">
                                Team: <span className="font-semibold text-gray-900">{team.name}</span>
                                {team.team_code && (
                                    <span className="ml-2 font-mono text-xs text-gray-500">
                                        ({team.team_code})
                                    </span>
                                )}
                            </p>
                        )}
                    </div>
                    {paper && (
                        <span
                            className={`self-start inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusBadgeClass}`}
                        >
                            {paper.selection_status || 'PENDING'}
                        </span>
                    )}
                </div>

                {loadError && (
                    <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                        {loadError}
                    </div>
                )}
                {message && (
                    <div className="mb-4 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span>{message}</span>
                    </div>
                )}
                {error && (
                    <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                        {error}
                    </div>
                )}

                {loading ? (
                    <p className="text-sm text-gray-500">Loading submission details...</p>
                ) : !paper ? (
                    <div className="rounded-lg bg-amber-50 p-4 border border-amber-200 space-y-2">
                        <p className="text-sm font-medium text-amber-900">
                            Submission is not open for this team yet.
                        </p>
                        <p className="text-sm text-amber-800">
                            {!team?.event?.requires_document_submission
                                ? 'Document submission is not enabled for this event.'
                                : team?.status !== 'LOCKED'
                                  ? 'Please lock your team first to unlock document submission.'
                                  : 'No submission record was found for this team.'}
                        </p>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {!isLeader && (
                            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
                                Only the team leader can upload or replace documents. You can view
                                the current submission status below.
                            </div>
                        )}

                        {/* Phase 1: Abstract Upload */}
                        <div className="rounded-xl border border-gray-200 bg-gray-50/40 p-5 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <FileText className="h-5 w-5 text-gray-700" />
                                    <div>
                                        <h2 className="text-base font-semibold text-gray-900">
                                            Phase 1: Abstract Submission
                                        </h2>
                                        <p className="text-xs text-gray-500">
                                            Accepted formats: .doc, .docx, .pdf (max 10 MB)
                                        </p>
                                    </div>
                                </div>
                                {paper.abstract_deadline && (
                                    <span
                                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                                            abstractDeadlinePassed
                                                ? 'bg-red-100 text-red-700'
                                                : 'bg-gray-200 text-gray-700'
                                        }`}
                                    >
                                        <Clock className="h-3.5 w-3.5" />
                                        Due: {formatDateTime(paper.abstract_deadline)}
                                    </span>
                                )}
                            </div>

                            {(paper.abstract_download_url || paper.abstract_url) && (
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-emerald-800">
                                            Uploaded Abstract
                                        </p>
                                        <p className="text-sm text-emerald-900 truncate">
                                            {paper.abstract_file_name || 'Abstract document'}
                                        </p>
                                        {paper.abstract_submitted_at && (
                                            <p className="text-xs text-emerald-700">
                                                Submitted {formatDateTime(paper.abstract_submitted_at)}
                                            </p>
                                        )}
                                    </div>
                                    <a
                                        href={safeHref(paper.abstract_download_url || paper.abstract_url) || '#'}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                                    >
                                        View / Download
                                        <ExternalLink className="h-3.5 w-3.5" />
                                    </a>
                                </div>
                            )}

                            {isLeader && (
                                <form onSubmit={handleAbstractSubmit} className="space-y-3">
                                    <label
                                        htmlFor="abstract-file-input"
                                        className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-white px-4 py-6 text-center hover:border-gray-400 transition-colors cursor-pointer"
                                    >
                                        <Upload className="h-6 w-6 text-gray-400 mb-2" />
                                        <span className="text-sm font-medium text-gray-800">
                                            {abstractFile
                                                ? `${abstractFile.name} (${formatBytes(abstractFile.size)})`
                                                : paper.abstract_url
                                                  ? 'Click to select a new file to replace your abstract'
                                                  : 'Click to select your abstract from this device'}
                                        </span>
                                        <span className="mt-1 text-xs text-gray-500">
                                            .doc, .docx, or .pdf — up to 10 MB
                                        </span>
                                        <input
                                            id="abstract-file-input"
                                            type="file"
                                            accept=".doc,.docx,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf"
                                            disabled={abstractDeadlinePassed || busyKind === 'abstract'}
                                            onChange={(e) => {
                                                setError('');
                                                setAbstractFile(e.target.files?.[0] || null);
                                            }}
                                            className="sr-only"
                                        />
                                    </label>
                                    <button
                                        type="submit"
                                        disabled={
                                            !abstractFile ||
                                            abstractDeadlinePassed ||
                                            busyKind === 'abstract'
                                        }
                                        className="btn-primary text-sm cursor-pointer disabled:opacity-50"
                                    >
                                        {busyKind === 'abstract'
                                            ? 'Uploading Abstract...'
                                            : paper.abstract_url
                                              ? 'Replace Abstract'
                                              : 'Upload Abstract'}
                                    </button>
                                </form>
                            )}
                        </div>

                        {/* Review Note when Rejected or Selected */}
                        {paper.selection_note && (
                            <div
                                className={`rounded-xl border p-4 text-sm ${
                                    paper.selection_status === 'SELECTED'
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                        : 'border-red-200 bg-red-50 text-red-900'
                                }`}
                            >
                                <p className="font-semibold mb-1">Organizer Note</p>
                                <p>{paper.selection_note}</p>
                            </div>
                        )}

                        {paper.selection_status === 'REJECTED' && (
                            <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 text-sm text-red-800">
                                Your abstract was not selected for the final presentation round.
                                Thank you for participating!
                            </div>
                        )}

                        {/* Phase 2/3: Presentation Upload (only when SELECTED) */}
                        {paper.selection_status === 'SELECTED' && (
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <Presentation className="h-5 w-5 text-emerald-700" />
                                        <div>
                                            <h2 className="text-base font-semibold text-emerald-900">
                                                Final Presentation Submission
                                            </h2>
                                            <p className="text-xs text-emerald-700">
                                                Congratulations! Your abstract was selected. Accepted
                                                formats: .ppt, .pptx (max 25 MB)
                                            </p>
                                        </div>
                                    </div>
                                    {paper.presentation_deadline && (
                                        <span
                                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                                                presentationDeadlinePassed
                                                    ? 'bg-red-100 text-red-700'
                                                    : 'bg-emerald-100 text-emerald-800'
                                            }`}
                                        >
                                            <Clock className="h-3.5 w-3.5" />
                                            Due: {formatDateTime(paper.presentation_deadline)}
                                        </span>
                                    )}
                                </div>

                                {(paper.presentation_download_url || paper.presentation_url) && (
                                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-300 bg-white p-3">
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-emerald-800">
                                                Uploaded Presentation
                                            </p>
                                            <p className="text-sm text-gray-900 truncate">
                                                {paper.presentation_file_name || 'Presentation file'}
                                            </p>
                                            {paper.presentation_submitted_at && (
                                                <p className="text-xs text-gray-500">
                                                    Submitted{' '}
                                                    {formatDateTime(paper.presentation_submitted_at)}
                                                </p>
                                            )}
                                        </div>
                                        <a
                                            href={
                                                safeHref(
                                                    paper.presentation_download_url ||
                                                        paper.presentation_url
                                                ) || '#'
                                            }
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                                        >
                                            View / Download
                                            <ExternalLink className="h-3.5 w-3.5" />
                                        </a>
                                    </div>
                                )}

                                {isLeader && (
                                    <form onSubmit={handlePresentationSubmit} className="space-y-3">
                                        <label
                                            htmlFor="presentation-file-input"
                                            className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-emerald-300 bg-white px-4 py-6 text-center hover:border-emerald-500 transition-colors cursor-pointer"
                                        >
                                            <Upload className="h-6 w-6 text-emerald-500 mb-2" />
                                            <span className="text-sm font-medium text-gray-800">
                                                {presentationFile
                                                    ? `${presentationFile.name} (${formatBytes(presentationFile.size)})`
                                                    : paper.presentation_url
                                                      ? 'Click to select a new presentation to replace'
                                                      : 'Click to select your presentation from this device'}
                                            </span>
                                            <span className="mt-1 text-xs text-gray-500">
                                                .ppt or .pptx — up to 25 MB
                                            </span>
                                            <input
                                                id="presentation-file-input"
                                                type="file"
                                                accept=".ppt,.pptx,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                                                disabled={
                                                    presentationDeadlinePassed ||
                                                    busyKind === 'presentation'
                                                }
                                                onChange={(e) => {
                                                    setError('');
                                                    setPresentationFile(
                                                        e.target.files?.[0] || null
                                                    );
                                                }}
                                                className="sr-only"
                                            />
                                        </label>
                                        <button
                                            type="submit"
                                            disabled={
                                                !presentationFile ||
                                                presentationDeadlinePassed ||
                                                busyKind === 'presentation'
                                            }
                                            className="inline-flex items-center justify-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                                        >
                                            {busyKind === 'presentation'
                                                ? 'Uploading Presentation...'
                                                : paper.presentation_url
                                                  ? 'Replace Presentation'
                                                  : 'Upload Presentation'}
                                        </button>
                                    </form>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </section>
        </div>
    );
}
