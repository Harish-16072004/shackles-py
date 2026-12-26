import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ExternalLink, Mail, X } from 'lucide-react';
import { api } from '../../api/client';
import { safeHref } from '../../lib/safeHref';

function toDateTimeLocal(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDateTime(iso) {
    if (!iso) return '--';
    try {
        return new Intl.DateTimeFormat('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
        }).format(new Date(iso));
    } catch {
        return iso;
    }
}

function SelectionModal({ submission, targetStatus, defaultDeadline, onClose, onSaved }) {
    const [status, setStatus] = useState(targetStatus || submission.selection_status || 'SELECTED');
    const [note, setNote] = useState(submission.selection_note || '');
    const [deadline, setDeadline] = useState(
        toDateTimeLocal(submission.presentation_deadline || defaultDeadline)
    );
    const [notify, setNotify] = useState(true);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErr('');
        if (status === 'SELECTED' && notify && !deadline) {
            setErr('Please specify a presentation deadline before sending the selection email.');
            return;
        }
        setBusy(true);
        try {
            const payload = {
                status,
                selection_note: note.trim() || null,
                notify: status === 'PENDING' ? false : notify,
            };
            if (status === 'SELECTED' && deadline) {
                payload.presentation_deadline = new Date(deadline).toISOString();
            }
            const updated = await api.setPaperSelection(submission.team_id, payload);
            onSaved(
                updated,
                payload.notify
                    ? `Team "${submission.team_name || submission.team_id}" marked ${status} and email notifications dispatched.`
                    : `Team "${submission.team_name || submission.team_id}" marked ${status}.`
            );
        } catch (error) {
            setErr(error.message || 'Failed to update selection status.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-gray-200 overflow-hidden">
                <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                    <div>
                        <h3 className="text-lg font-bold text-gray-900">
                            Update Selection Decision
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                            Team: <span className="font-semibold text-gray-800">{submission.team_name || submission.team_id}</span>
                            {submission.team_code && ` (${submission.team_code})`}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {err && (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                            {err}
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            Decision Status
                        </label>
                        <select
                            value={status}
                            onChange={(e) => setStatus(e.target.value)}
                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                        >
                            <option value="SELECTED">SELECTED</option>
                            <option value="REJECTED">REJECTED</option>
                            <option value="PENDING">PENDING</option>
                        </select>
                    </div>

                    {status === 'SELECTED' && (
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1.5">
                                Presentation Submission Deadline (.ppt / .pptx)
                            </label>
                            <input
                                type="datetime-local"
                                value={deadline}
                                onChange={(e) => setDeadline(e.target.value)}
                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                            />
                            <p className="mt-1 text-xs text-gray-500">
                                Shown in the selection email and enforced when the team lead uploads
                                their presentation.
                            </p>
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            Note / Feedback (optional)
                        </label>
                        <textarea
                            rows={3}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder={
                                status === 'SELECTED'
                                    ? 'e.g. Keep presentation under 10 slides.'
                                    : 'Optional feedback for the team...'
                            }
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                        />
                    </div>

                    {status !== 'PENDING' && (
                        <label className="flex items-start gap-2.5 rounded-lg border border-gray-200 bg-gray-50 p-3 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={notify}
                                onChange={(e) => setNotify(e.target.checked)}
                                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-gray-900"
                            />
                            <span className="text-xs text-gray-700 leading-relaxed">
                                <span className="font-semibold text-gray-900">
                                    Send email notification immediately
                                </span>
                                <br />
                                {status === 'SELECTED'
                                    ? `Emails all team members about selection & deadline, and sends the personalized presentation upload link to ${submission.leader_email || 'the team lead'}.`
                                    : 'Emails all team members about the review result.'}
                            </span>
                        </label>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={busy}
                            className={`rounded-lg px-4 py-2 text-sm font-semibold text-white cursor-pointer disabled:opacity-50 ${
                                status === 'SELECTED'
                                    ? 'bg-emerald-600 hover:bg-emerald-700'
                                    : status === 'REJECTED'
                                      ? 'bg-red-600 hover:bg-red-700'
                                      : 'bg-gray-900 hover:bg-gray-800'
                            }`}
                        >
                            {busy
                                ? 'Saving...'
                                : notify && status !== 'PENDING'
                                  ? `Save & Email Team`
                                  : 'Save Status'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default function AdminPaperSubmissions() {
    const { eventId } = useParams();
    const [events, setEvents] = useState([]);
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [abstractDl, setAbstractDl] = useState('');
    const [presentationDl, setPresentationDl] = useState('');
    const [dlMsg, setDlMsg] = useState('');
    const [dlErr, setDlErr] = useState('');
    const [actionMsg, setActionMsg] = useState('');
    const [publishing, setPublishing] = useState(false);
    const [modalState, setModalState] = useState(null); // { submission, targetStatus }

    const loadPapers = useCallback(async () => {
        if (!eventId) return;
        setDlErr('');
        const [papersRes, evs] = await Promise.all([
            api
                .listEventPapers(eventId)
                .then((data) => ({ data, error: null }))
                .catch((err) => ({ data: [], error: err })),
            api.listEvents().catch(() => []),
        ]);
        const list = Array.isArray(papersRes.data) ? papersRes.data : [];
        const evList = Array.isArray(evs) ? evs : [];
        setItems(list);
        setEvents(evList);
        if (papersRes.error) {
            setDlErr(papersRes.error.message || 'Failed to load paper submissions.');
        }
        const ev = evList.find((e) => e.id === eventId);
        const firstAbs =
            list.find((s) => s.abstract_deadline)?.abstract_deadline ||
            ev?.submission_deadline ||
            null;
        const firstPres = list.find((s) => s.presentation_deadline)?.presentation_deadline;
        if (firstAbs) setAbstractDl((prev) => prev || toDateTimeLocal(firstAbs));
        if (firstPres) setPresentationDl((prev) => prev || toDateTimeLocal(firstPres));
    }, [eventId]);

    useEffect(() => {
        setLoading(true);
        if (eventId) {
            loadPapers().finally(() => setLoading(false));
        } else {
            api.listEvents()
                .then((d) =>
                    setEvents((Array.isArray(d) ? d : []).filter((e) => e.requires_document_submission))
                )
                .finally(() => setLoading(false));
        }
    }, [eventId, loadPapers]);

    const setDeadline = async (type) => {
        const val = type === 'abstract' ? abstractDl : presentationDl;
        if (!val) return;
        const iso = new Date(val).toISOString();
        setDlMsg('');
        setDlErr('');
        try {
            const res =
                type === 'abstract'
                    ? await api.setAbstractDeadline(eventId, iso)
                    : await api.setPresentationDeadline(eventId, iso);
            setDlMsg(
                `${type === 'abstract' ? 'Abstract' : 'Presentation'} deadline updated (${res?.updated ?? 0} team(s)).`
            );
            await loadPapers();
        } catch (err) {
            setDlErr(err.message || 'Failed to update deadline.');
        }
    };

    const handlePublish = async () => {
        if (
            !window.confirm(
                'Send result emails to all SELECTED and REJECTED teams (with personalized presentation upload links for selected team leads)?'
            )
        ) {
            return;
        }
        setPublishing(true);
        setActionMsg('');
        setDlErr('');
        try {
            const res = await api.publishPaperResults(eventId);
            setActionMsg(
                `Results published: notified ${res?.teams_notified ?? 0} team(s) (${res?.emails_queued ?? 0} email(s)).`
            );
            await loadPapers();
        } catch (err) {
            setDlErr(err.message || 'Failed to publish results.');
        } finally {
            setPublishing(false);
        }
    };

    const downloadZip = async () => {
        try {
            const blob = await api.downloadAbstractsZip(eventId);
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `abstracts-${eventId}.zip`;
            a.click();
            URL.revokeObjectURL(url);
        } catch (err) {
            alert(err.message || 'No abstracts available to download.');
        }
    };

    if (!eventId) {
        const activeYear = import.meta.env.VITE_ACTIVE_YEAR || 2026;
        return (
            <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
                <div className="mx-auto max-w-6xl">
                    <div className="mb-8">
                        <h1 className="text-3xl font-bold text-gray-900">Paper Submissions</h1>
                        <p className="mt-2 text-gray-600">
                            Manage document submissions and candidate selection — SHACKLES {activeYear}
                        </p>
                    </div>
                    {loading ? (
                        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">
                            Loading events...
                        </div>
                    ) : events.length === 0 ? (
                        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center">
                            <p className="text-gray-500">No events with document submission enabled.</p>
                            <p className="mt-2 text-sm text-gray-400">
                                Enable the <span className="font-semibold text-gray-600">Document Submission</span> checkbox when creating or editing an event.
                            </p>
                        </div>
                    ) : (
                        <div className="grid gap-6">
                            {events.map((ev) => (
                                <Link
                                    key={ev.id}
                                    to={`/admin/paper-submissions/${ev.id}`}
                                    className="group block rounded-xl border border-gray-200 bg-white p-6 shadow-sm transition-all hover:border-blue-300 hover:shadow-md"
                                >
                                    <div className="flex items-start justify-between gap-4">
                                        <div>
                                            <h2 className="text-xl font-bold text-gray-900 group-hover:text-blue-700 transition-colors">
                                                {ev.name}
                                            </h2>
                                            <div className="mt-1 flex items-center gap-3 text-sm text-gray-500">
                                                {ev.type && (
                                                    <span className="rounded bg-gray-100 px-2 py-0.5 text-xs font-medium">
                                                        {ev.type}
                                                    </span>
                                                )}
                                                <span>{ev.participation_mode}</span>
                                                {ev.submission_deadline && (
                                                    <span>· Abstract due {formatDateTime(ev.submission_deadline)}</span>
                                                )}
                                            </div>
                                        </div>
                                        <span className="text-gray-400 group-hover:text-blue-500 text-lg">›</span>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        );
    }

    const currentEvent = events.find((e) => e.id === eventId);
    const abstractsSubmitted = items.filter((s) => s.abstract_url).length;
    const selected = items.filter((s) => s.selection_status === 'SELECTED').length;
    const rejected = items.filter((s) => s.selection_status === 'REJECTED').length;
    const presentations = items.filter((s) => s.presentation_url).length;

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="mx-auto max-w-7xl space-y-6">
                <div>
                    <div className="flex flex-wrap items-center gap-4 mb-3">
                        <Link
                            to="/admin/paper-submissions"
                            className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
                        >
                            ‹ Back to Paper Submissions
                        </Link>
                        <Link
                            to="/admin/events"
                            className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
                        >
                            · Event Management
                        </Link>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div>
                            <h1 className="text-3xl font-bold text-gray-900">
                                {currentEvent?.name || 'Submissions Review'}
                            </h1>
                            <span className="mt-1 inline-block rounded bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                                Document Submission (.doc/.docx/.pdf → .ppt/.pptx)
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {abstractsSubmitted > 0 && (
                                <button
                                    type="button"
                                    onClick={downloadZip}
                                    className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 cursor-pointer"
                                >
                                    Download All (.zip)
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={publishing}
                                onClick={handlePublish}
                                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                                <Mail size={15} />
                                {publishing ? 'Sending Emails...' : 'Email All Results'}
                            </button>
                        </div>
                    </div>
                </div>

                {actionMsg && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                        {actionMsg}
                    </div>
                )}
                {dlErr && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        {dlErr}
                    </div>
                )}

                {/* 5 Stat Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="rounded-xl border border-gray-200 bg-white p-4 text-center shadow-sm">
                        <p className="text-3xl font-bold text-gray-900">{items.length}</p>
                        <p className="mt-1 text-xs text-gray-500">Total Teams</p>
                    </div>
                    <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-center shadow-sm">
                        <p className="text-3xl font-bold text-blue-700">{abstractsSubmitted}</p>
                        <p className="mt-1 text-xs text-blue-600">Abstracts Submitted</p>
                    </div>
                    <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-center shadow-sm">
                        <p className="text-3xl font-bold text-green-700">{selected}</p>
                        <p className="mt-1 text-xs text-green-600">Selected</p>
                    </div>
                    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center shadow-sm">
                        <p className="text-3xl font-bold text-red-700">{rejected}</p>
                        <p className="mt-1 text-xs text-red-600">Rejected</p>
                    </div>
                    <div className="rounded-xl border border-purple-200 bg-purple-50 p-4 text-center shadow-sm">
                        <p className="text-3xl font-bold text-purple-700">{presentations}</p>
                        <p className="mt-1 text-xs text-purple-600">Presentations</p>
                    </div>
                </div>

                {/* Deadline Manager */}
                <div className="rounded-xl border border-gray-200 bg-white p-5">
                    <h3 className="text-lg font-semibold text-gray-900">Deadline Management</h3>
                    <p className="mt-1 text-sm text-gray-500">
                        Update deadlines in bulk (presentation deadline applies to selected teams).
                    </p>
                    {dlMsg && (
                        <div className="mt-3 rounded-md p-2 text-sm bg-green-50 text-green-700 border border-green-200">
                            {dlMsg}
                        </div>
                    )}
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <div className="rounded-lg border border-blue-100 bg-blue-50/30 p-4">
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                Abstract Deadline (.doc / .docx / .pdf)
                            </label>
                            <div className="flex gap-2">
                                <input
                                    type="datetime-local"
                                    value={abstractDl}
                                    onChange={(e) => setAbstractDl(e.target.value)}
                                    className="flex-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm bg-white"
                                />
                                <button
                                    type="button"
                                    onClick={() => setDeadline('abstract')}
                                    className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
                                >
                                    Set
                                </button>
                            </div>
                        </div>
                        <div className="rounded-lg border border-purple-100 bg-purple-50/30 p-4">
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                                Presentation Deadline (.ppt / .pptx)
                            </label>
                            <div className="flex gap-2">
                                <input
                                    type="datetime-local"
                                    value={presentationDl}
                                    onChange={(e) => setPresentationDl(e.target.value)}
                                    className="flex-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm bg-white"
                                />
                                <button
                                    type="button"
                                    onClick={() => setDeadline('presentation')}
                                    className="rounded-md bg-purple-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-purple-700 cursor-pointer"
                                >
                                    Set
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Table */}
                <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-xs">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                                <tr>
                                    <th className="px-4 py-3">Team &amp; Leader</th>
                                    <th className="px-4 py-3">Abstract</th>
                                    <th className="px-4 py-3">Presentation</th>
                                    <th className="px-4 py-3">Status &amp; Email</th>
                                    <th className="px-4 py-3">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {loading ? (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                                            Loading submissions...
                                        </td>
                                    </tr>
                                ) : items.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                                            No teams have locked yet for this event.
                                        </td>
                                    </tr>
                                ) : (
                                    items.map((p) => (
                                        <tr key={p.id} className="align-top hover:bg-gray-50/70">
                                            <td className="px-4 py-3">
                                                <div className="font-semibold text-gray-900">
                                                    {p.team_name || 'Team'}
                                                    {p.team_code && (
                                                        <span className="ml-2 font-mono text-xs font-normal text-gray-500">
                                                            {p.team_code}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="mt-0.5 text-xs text-gray-600">
                                                    Lead: {p.leader_name || '—'}
                                                </div>
                                                {p.leader_email && (
                                                    <div className="text-xs text-gray-500">
                                                        {p.leader_email}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs">
                                                {p.abstract_download_url || p.abstract_url ? (
                                                    <div className="space-y-1">
                                                        <a
                                                            href={safeHref(p.abstract_download_url || p.abstract_url) || '#'}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
                                                        >
                                                            {p.abstract_file_name || 'View Abstract'}
                                                            <ExternalLink size={12} />
                                                        </a>
                                                        {p.abstract_submitted_at && (
                                                            <div className="text-[11px] text-gray-400">
                                                                {formatDateTime(p.abstract_submitted_at)}
                                                            </div>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-gray-400">Not uploaded</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-xs">
                                                {p.presentation_download_url || p.presentation_url ? (
                                                    <div className="space-y-1">
                                                        <a
                                                            href={
                                                                safeHref(
                                                                    p.presentation_download_url ||
                                                                        p.presentation_url
                                                                ) || '#'
                                                            }
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="inline-flex items-center gap-1 font-medium text-purple-600 hover:underline"
                                                        >
                                                            {p.presentation_file_name ||
                                                                'View Presentation'}
                                                            <ExternalLink size={12} />
                                                        </a>
                                                        {p.presentation_submitted_at && (
                                                            <div className="text-[11px] text-gray-400">
                                                                {formatDateTime(p.presentation_submitted_at)}
                                                            </div>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <div className="text-gray-400">
                                                        {p.selection_status === 'SELECTED'
                                                            ? 'Awaiting upload'
                                                            : '--'}
                                                        {p.selection_status === 'SELECTED' &&
                                                            p.presentation_deadline && (
                                                                <div className="text-[11px] text-amber-700 mt-0.5">
                                                                    Due: {formatDateTime(p.presentation_deadline)}
                                                                </div>
                                                            )}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 space-y-1">
                                                <span
                                                    className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${
                                                        p.selection_status === 'SELECTED'
                                                            ? 'bg-green-100 text-green-700'
                                                            : p.selection_status === 'REJECTED'
                                                              ? 'bg-red-100 text-red-700'
                                                              : 'bg-amber-100 text-amber-700'
                                                    }`}
                                                >
                                                    {p.selection_status}
                                                </span>
                                                {p.result_notified_at ? (
                                                    <div className="text-[11px] text-emerald-700">
                                                        Emailed {formatDateTime(p.result_notified_at)}
                                                    </div>
                                                ) : p.selection_status !== 'PENDING' ? (
                                                    <div className="text-[11px] text-amber-600">
                                                        Email not sent yet
                                                    </div>
                                                ) : null}
                                                {p.selection_note && (
                                                    <div className="text-[11px] text-gray-500 max-w-48 truncate">
                                                        {p.selection_note}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex flex-wrap gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setModalState({
                                                                submission: p,
                                                                targetStatus: 'SELECTED',
                                                            })
                                                        }
                                                        className="px-3 py-1 rounded bg-green-600 text-white text-xs font-semibold hover:bg-green-700 cursor-pointer"
                                                    >
                                                        {p.selection_status === 'SELECTED'
                                                            ? 'Edit / Resend'
                                                            : 'Select'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setModalState({
                                                                submission: p,
                                                                targetStatus: 'REJECTED',
                                                            })
                                                        }
                                                        className="px-3 py-1 rounded bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                                                    >
                                                        Reject
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {modalState && (
                <SelectionModal
                    submission={modalState.submission}
                    targetStatus={modalState.targetStatus}
                    defaultDeadline={
                        presentationDl ? new Date(presentationDl).toISOString() : null
                    }
                    onClose={() => setModalState(null)}
                    onSaved={async (_updated, msg) => {
                        setModalState(null);
                        setActionMsg(msg);
                        await loadPapers();
                    }}
                />
            )}
        </div>
    );
}
