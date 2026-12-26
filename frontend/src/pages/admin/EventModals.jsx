import { useState } from 'react';
import { api } from '../../api/client';

const EVENT_TYPE_OPTIONS = [
    { value: 'TECHNICAL', label: 'Technical' },
    { value: 'NON-TECHNICAL', label: 'Non Technical' },
    { value: 'SPECIAL', label: 'Special' },
];

const DAY_LABEL_OPTIONS = [
    { value: 'DAY1', label: 'Day 1' },
    { value: 'DAY2', label: 'Day 2' },
];

const CATEGORY_OPTIONS = [
    { value: 'EVENT', label: 'Event' },
    { value: 'WORKSHOP', label: 'Workshop' },
];

function toDateTimeLocalValue(dateStr) {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return '';
    const timezoneOffsetMs = date.getTimezoneOffset() * 60 * 1000;
    return new Date(date.getTime() - timezoneOffsetMs).toISOString().slice(0, 16);
}

function splitCoordinatorField(value) {
    const parts = (value || '')
        .split(' | ')
        .map((part) => part.trim())
        .filter(Boolean)
        .slice(0, 3);
    return [parts[0] || '', parts[1] || '', parts[2] || ''];
}

function joinCoordinatorFields(a, b, c) {
    return [a, b, c]
        .map((v) => (v || '').trim())
        .filter(Boolean)
        .join(' | ');
}

function toIsoOrNull(localVal) {
    if (!localVal) return null;
    const d = new Date(localVal);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function EditEventModal({ event, onClose, onSaved }) {
    const [n1, n2, n3] = splitCoordinatorField(event?.coordinator_name);
    const [p1, p2, p3] = splitCoordinatorField(event?.coordinator_phone);

    const [form, setForm] = useState({
        name: event?.name || '',
        type: event?.type || '',
        participation_mode: event?.participation_mode || 'INDIVIDUAL',
        category: event?.category || (event?.type === 'WORKSHOP' ? 'WORKSHOP' : 'EVENT'),
        is_all_day: Boolean(event?.is_all_day),
        day_label: event?.day_label || '',
        venue: event?.venue || '',
        date: toDateTimeLocalValue(event?.date),
        end_date: toDateTimeLocalValue(event?.end_date),
        max_participants: event?.max_participants ?? '',
        max_teams: event?.max_teams ?? '',
        team_min_size: event?.team_min_size ?? '',
        team_max_size: event?.team_max_size ?? '',
        is_active: event?.is_active ?? true,
        requires_document_submission: Boolean(event?.requires_document_submission),
        description: event?.description || '',
        rules_url: event?.rules_url || '',
        submission_url: event?.submission_url || '',
        submission_deadline: toDateTimeLocalValue(event?.submission_deadline),
        trainer_name: event?.trainer_name || '',
        coordinatorName1: n1,
        coordinatorName2: n2,
        coordinatorName3: n3,
        coordinatorPhone1: p1,
        coordinatorPhone2: p2,
        coordinatorPhone3: p3,
    });
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');

    const set = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setPending(true);
        try {
            const payload = {
                name: form.name.trim(),
                type: form.type || null,
                participation_mode: form.participation_mode,
                category: form.category,
                is_all_day: form.is_all_day,
                day_label: form.day_label || null,
                venue: form.venue.trim() || null,
                date: toIsoOrNull(form.date),
                end_date: toIsoOrNull(form.end_date),
                max_participants: form.max_participants ? Number(form.max_participants) : null,
                max_teams: form.max_teams ? Number(form.max_teams) : null,
                team_min_size: form.team_min_size ? Number(form.team_min_size) : null,
                team_max_size: form.team_max_size ? Number(form.team_max_size) : null,
                is_active: form.is_active,
                requires_document_submission: form.requires_document_submission,
                description: form.description.trim() || null,
                rules_url: form.rules_url.trim() || null,
                submission_url: form.submission_url.trim() || null,
                submission_deadline: toIsoOrNull(form.submission_deadline),
                trainer_name: form.trainer_name.trim() || null,
                coordinator_name: joinCoordinatorFields(
                    form.coordinatorName1,
                    form.coordinatorName2,
                    form.coordinatorName3
                ) || null,
                coordinator_phone: joinCoordinatorFields(
                    form.coordinatorPhone1,
                    form.coordinatorPhone2,
                    form.coordinatorPhone3
                ) || null,
            };
            await api.updateEvent(event.id, payload);
            await onSaved();
            onClose();
        } catch (err) {
            setError(err.message || 'Failed to update event.');
        } finally {
            setPending(false);
        }
    };

    const inputCls =
        'border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-gray-900 bg-white';

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-gray-900/60 backdrop-blur-sm overflow-y-auto"
            onClick={onClose}
        >
            <div
                className="relative w-full max-w-5xl my-auto bg-white border-2 border-gray-900 rounded-2xl p-6 shadow-2xl max-h-[92vh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="mb-6 flex items-center justify-between">
                    <div>
                        <h2 className="text-xl font-bold text-gray-900">
                            Edit {event.category === 'WORKSHOP' ? 'Workshop' : 'Event'}
                        </h2>
                        <p className="text-sm text-gray-500">
                            Update the details for &ldquo;{event.name}&rdquo;
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                    >
                        Close Form
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    {error && (
                        <div className="p-3 bg-red-100 border border-red-200 text-red-700 text-sm rounded-lg font-medium">
                            {error}
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                        <label className="flex flex-col gap-1 text-sm text-gray-700">
                            Event Name*
                            <input
                                required
                                value={form.name}
                                onChange={(e) => set('name', e.target.value)}
                                className={inputCls}
                            />
                        </label>
                        <label className="flex flex-col gap-1 text-sm text-gray-700">
                            Type
                            <select
                                value={form.type}
                                onChange={(e) => set('type', e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Select type</option>
                                {EVENT_TYPE_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="flex flex-col gap-1 text-sm text-gray-700">
                            Participation Mode
                            <select
                                value={form.participation_mode}
                                onChange={(e) => set('participation_mode', e.target.value)}
                                className={inputCls}
                            >
                                <option value="INDIVIDUAL">INDIVIDUAL</option>
                                <option value="TEAM">TEAM</option>
                            </select>
                        </label>
                        <label className="flex flex-col gap-1 text-sm text-gray-700">
                            Category
                            <select
                                value={form.category}
                                onChange={(e) => set('category', e.target.value)}
                                className={inputCls}
                            >
                                {CATEGORY_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="flex items-center gap-2 text-sm text-gray-700 mt-6">
                            <input
                                type="checkbox"
                                checked={form.is_all_day}
                                onChange={(e) => set('is_all_day', e.target.checked)}
                            />
                            All Day Event
                        </label>
                        <label className="flex flex-col gap-1 text-sm text-gray-700">
                            Day Label
                            <select
                                value={form.day_label}
                                onChange={(e) => set('day_label', e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Select day</option>
                                {DAY_LABEL_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="flex flex-col gap-1 text-sm text-gray-700">
                            Venue
                            <input
                                placeholder="e.g. Main Auditorium"
                                value={form.venue}
                                onChange={(e) => set('venue', e.target.value)}
                                className={inputCls}
                            />
                        </label>
                        <label className="flex flex-col gap-1 text-sm text-gray-700">
                            Date &amp; Time
                            <input
                                type="datetime-local"
                                value={form.date}
                                onChange={(e) => set('date', e.target.value)}
                                className={inputCls}
                            />
                        </label>
                        <label className="flex flex-col gap-1 text-sm text-gray-700">
                            End Date &amp; Time
                            <input
                                type="datetime-local"
                                value={form.end_date}
                                onChange={(e) => set('end_date', e.target.value)}
                                className={inputCls}
                            />
                        </label>
                        <label className="flex flex-col gap-1 text-sm text-gray-700">
                            Max Participants
                            <input
                                type="number"
                                min={1}
                                value={form.max_participants}
                                onChange={(e) => set('max_participants', e.target.value)}
                                className={inputCls}
                            />
                        </label>
                        <label className="flex flex-col gap-1 text-sm text-gray-700">
                            Max Teams
                            <input
                                type="number"
                                min={1}
                                value={form.max_teams}
                                onChange={(e) => set('max_teams', e.target.value)}
                                className={inputCls}
                            />
                        </label>
                        <label className="flex flex-col gap-1 text-sm text-gray-700">
                            Team Min Size
                            <input
                                type="number"
                                min={1}
                                value={form.team_min_size}
                                onChange={(e) => set('team_min_size', e.target.value)}
                                className={inputCls}
                            />
                        </label>
                        <label className="flex flex-col gap-1 text-sm text-gray-700">
                            Team Max Size
                            <input
                                type="number"
                                min={1}
                                value={form.team_max_size}
                                onChange={(e) => set('team_max_size', e.target.value)}
                                className={inputCls}
                            />
                        </label>
                        <label className="flex items-center gap-2 text-sm text-gray-700 mt-6">
                            <input
                                type="checkbox"
                                checked={form.is_active}
                                onChange={(e) => set('is_active', e.target.checked)}
                            />
                            Active
                        </label>
                        <label className="flex items-center gap-2 text-sm text-gray-700 mt-6">
                            <input
                                type="checkbox"
                                checked={form.requires_document_submission}
                                onChange={(e) => set('requires_document_submission', e.target.checked)}
                            />
                            Requires Document Submission
                        </label>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label className="flex flex-col gap-1 text-sm text-gray-700">
                            Description
                            <textarea
                                rows={3}
                                value={form.description}
                                onChange={(e) => set('description', e.target.value)}
                                className={inputCls}
                            />
                        </label>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <label className="flex flex-col gap-1 text-sm text-gray-700">
                                Rules URL
                                <input
                                    value={form.rules_url}
                                    onChange={(e) => set('rules_url', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                            <label className="flex flex-col gap-1 text-sm text-gray-700">
                                Submission Form URL
                                <input
                                    placeholder="e.g. Google Forms link"
                                    value={form.submission_url}
                                    onChange={(e) => set('submission_url', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                            <label className="flex flex-col gap-1 text-sm text-gray-700">
                                Submission Deadline
                                <input
                                    type="datetime-local"
                                    value={form.submission_deadline}
                                    onChange={(e) => set('submission_deadline', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                            <label className="flex flex-col gap-1 text-sm text-gray-700">
                                Trainer Name (Workshops)
                                <input
                                    value={form.trainer_name}
                                    onChange={(e) => set('trainer_name', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                            <label className="flex flex-col gap-1 text-sm text-gray-700">
                                Coordinator 1 Name*
                                <input
                                    required
                                    value={form.coordinatorName1}
                                    onChange={(e) => set('coordinatorName1', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                            <label className="flex flex-col gap-1 text-sm text-gray-700">
                                Coordinator 1 Phone*
                                <input
                                    required
                                    value={form.coordinatorPhone1}
                                    onChange={(e) => set('coordinatorPhone1', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                            <label className="flex flex-col gap-1 text-sm text-gray-700">
                                Coordinator 2 Name
                                <input
                                    value={form.coordinatorName2}
                                    onChange={(e) => set('coordinatorName2', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                            <label className="flex flex-col gap-1 text-sm text-gray-700">
                                Coordinator 2 Phone
                                <input
                                    value={form.coordinatorPhone2}
                                    onChange={(e) => set('coordinatorPhone2', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                            <label className="flex flex-col gap-1 text-sm text-gray-700">
                                Coordinator 3 Name
                                <input
                                    value={form.coordinatorName3}
                                    onChange={(e) => set('coordinatorName3', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                            <label className="flex flex-col gap-1 text-sm text-gray-700">
                                Coordinator 3 Phone
                                <input
                                    value={form.coordinatorPhone3}
                                    onChange={(e) => set('coordinatorPhone3', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                        </div>
                    </div>

                    <div className="flex justify-end pt-2">
                        <button
                            type="submit"
                            disabled={pending}
                            className="px-4 py-2 rounded-lg text-sm font-semibold bg-gray-900 text-white hover:bg-gray-800 disabled:opacity-50 transition-all cursor-pointer"
                        >
                            {pending ? 'Updating...' : 'Update Event'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export function CreateEventModal({ createType, selectedYear, onClose, onSaved }) {
    const isWorkshop = createType === 'WORKSHOP';
    const [form, setForm] = useState({
        name: '',
        type: isWorkshop ? 'WORKSHOP' : '',
        trainer_name: '',
        participation_mode: 'INDIVIDUAL',
        day_label: '',
        venue: '',
        date: '',
        end_date: '',
        is_all_day: false,
        is_active: true,
        requires_document_submission: false,
        max_participants: '',
        max_teams: '',
        team_min_size: '',
        team_max_size: '',
        description: '',
        rules_url: '',
        submission_url: '',
        submission_deadline: '',
        coordinatorName1: '',
        coordinatorName2: '',
        coordinatorName3: '',
        coordinatorPhone1: '',
        coordinatorPhone2: '',
        coordinatorPhone3: '',
    });
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');

    const set = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setPending(true);
        try {
            const payload = {
                name: form.name.trim(),
                year: selectedYear,
                category: createType,
                type: isWorkshop ? 'WORKSHOP' : form.type || null,
                trainer_name: form.trainer_name.trim() || null,
                participation_mode: isWorkshop ? 'INDIVIDUAL' : form.participation_mode,
                day_label: form.day_label || null,
                venue: form.venue.trim() || null,
                date: toIsoOrNull(form.date),
                end_date: toIsoOrNull(form.end_date),
                is_all_day: form.is_all_day,
                is_active: form.is_active,
                requires_document_submission: form.requires_document_submission,
                max_participants: form.max_participants ? Number(form.max_participants) : null,
                max_teams: form.max_teams ? Number(form.max_teams) : null,
                team_min_size: form.team_min_size ? Number(form.team_min_size) : null,
                team_max_size: form.team_max_size ? Number(form.team_max_size) : null,
                description: form.description.trim() || null,
                rules_url: form.rules_url.trim() || null,
                submission_url: form.submission_url.trim() || null,
                submission_deadline: toIsoOrNull(form.submission_deadline),
                coordinator_name: joinCoordinatorFields(
                    form.coordinatorName1,
                    form.coordinatorName2,
                    form.coordinatorName3
                ) || null,
                coordinator_phone: joinCoordinatorFields(
                    form.coordinatorPhone1,
                    form.coordinatorPhone2,
                    form.coordinatorPhone3
                ) || null,
            };
            await api.createEvent(payload);
            await onSaved();
            onClose();
        } catch (err) {
            setError(err.message || `Failed to create ${isWorkshop ? 'workshop' : 'event'}.`);
        } finally {
            setPending(false);
        }
    };

    const inputCls =
        'border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-gray-900 outline-hidden transition-all bg-white';

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-gray-900/60 backdrop-blur-sm overflow-y-auto"
            onClick={onClose}
        >
            <div
                className="relative w-full max-w-5xl my-auto bg-white border-2 border-gray-900 rounded-2xl p-6 shadow-2xl max-h-[92vh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="mb-6 flex items-center justify-between border-b pb-4">
                    <div>
                        <h2 className="text-xl font-bold text-gray-900">
                            Create New {isWorkshop ? 'Workshop' : 'Event'}
                        </h2>
                        <p className="text-sm text-gray-500">
                            Fill in the details below for the {selectedYear} edition.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 text-gray-400 hover:bg-gray-50 hover:text-gray-900 transition-colors cursor-pointer"
                    >
                        ✕
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6" autoComplete="off">
                    {error && (
                        <div className="p-3 bg-red-100 border border-red-200 text-red-700 text-sm rounded-lg font-medium">
                            {error}
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                            {isWorkshop ? 'Workshop Name*' : 'Event Name*'}
                            <input
                                required
                                placeholder={
                                    isWorkshop
                                        ? 'e.g. AI & Robotics Workshop'
                                        : 'e.g. Paper Presentation'
                                }
                                value={form.name}
                                onChange={(e) => set('name', e.target.value)}
                                className={inputCls}
                            />
                        </label>

                        {!isWorkshop && (
                            <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                Event Type
                                <select
                                    value={form.type}
                                    onChange={(e) => set('type', e.target.value)}
                                    className={inputCls}
                                >
                                    <option value="">Select type</option>
                                    {EVENT_TYPE_OPTIONS.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )}

                        {isWorkshop && (
                            <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                Trainer Name*
                                <input
                                    required
                                    placeholder="Full Name of the Trainer"
                                    value={form.trainer_name}
                                    onChange={(e) => set('trainer_name', e.target.value)}
                                    className="border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-gray-900 outline-hidden transition-all bg-amber-50/20"
                                />
                            </label>
                        )}

                        {!isWorkshop && (
                            <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                Participation Mode
                                <select
                                    value={form.participation_mode}
                                    onChange={(e) => set('participation_mode', e.target.value)}
                                    className={inputCls}
                                >
                                    <option value="INDIVIDUAL">Individual</option>
                                    <option value="TEAM">Team</option>
                                </select>
                            </label>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                            Day
                            <select
                                value={form.day_label}
                                onChange={(e) => set('day_label', e.target.value)}
                                className={inputCls}
                            >
                                <option value="">Select day</option>
                                {DAY_LABEL_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                            Venue
                            <input
                                placeholder="e.g. Main Auditorium"
                                value={form.venue}
                                onChange={(e) => set('venue', e.target.value)}
                                className={inputCls}
                            />
                        </label>
                        <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                            Start Date &amp; Time
                            <input
                                type="datetime-local"
                                value={form.date}
                                onChange={(e) => set('date', e.target.value)}
                                className={inputCls}
                            />
                        </label>
                        <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                            End Date &amp; Time
                            <input
                                type="datetime-local"
                                value={form.end_date}
                                onChange={(e) => set('end_date', e.target.value)}
                                className={inputCls}
                            />
                        </label>
                        <div className="flex items-center gap-4 pt-1">
                            <label className="inline-flex items-center gap-2 cursor-pointer group">
                                <input
                                    type="checkbox"
                                    checked={form.is_all_day}
                                    onChange={(e) => set('is_all_day', e.target.checked)}
                                    className="w-4 h-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900"
                                />
                                <span className="text-sm font-medium text-gray-700 group-hover:text-gray-900">
                                    All Day
                                </span>
                            </label>
                            <label className="inline-flex items-center gap-2 cursor-pointer group">
                                <input
                                    type="checkbox"
                                    checked={form.is_active}
                                    onChange={(e) => set('is_active', e.target.checked)}
                                    className="w-4 h-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900"
                                />
                                <span className="text-sm font-medium text-gray-700 group-hover:text-gray-900">
                                    Active
                                </span>
                            </label>
                            {!isWorkshop && (
                                <label className="inline-flex items-center gap-2 cursor-pointer group">
                                    <input
                                        type="checkbox"
                                        checked={form.requires_document_submission}
                                        onChange={(e) => set('requires_document_submission', e.target.checked)}
                                        className="w-4 h-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900"
                                    />
                                    <span className="text-sm font-medium text-gray-700 group-hover:text-gray-900">
                                        Document Submission
                                    </span>
                                </label>
                            )}
                        </div>
                    </div>

                    {!isWorkshop && (
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                            <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                Max Participants
                                <input
                                    type="number"
                                    min={1}
                                    placeholder="Unlimited"
                                    value={form.max_participants}
                                    onChange={(e) => set('max_participants', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                            <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                Max Teams
                                <input
                                    type="number"
                                    min={1}
                                    placeholder="Unlimited"
                                    value={form.max_teams}
                                    onChange={(e) => set('max_teams', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                            <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                Team Min Size
                                <input
                                    type="number"
                                    min={1}
                                    placeholder="Default 1"
                                    value={form.team_min_size}
                                    onChange={(e) => set('team_min_size', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                            <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                Team Max Size
                                <input
                                    type="number"
                                    min={1}
                                    placeholder="Default 1"
                                    value={form.team_max_size}
                                    onChange={(e) => set('team_max_size', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t pt-6">
                        <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                            Description
                            <textarea
                                rows={4}
                                placeholder="Briefly describe the rules and highlights..."
                                value={form.description}
                                onChange={(e) => set('description', e.target.value)}
                                className="border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-gray-900 outline-hidden resize-none"
                            />
                        </label>
                        <div className="space-y-4">
                            <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                Rules URL
                                <input
                                    placeholder="Link to document (optional)"
                                    value={form.rules_url}
                                    onChange={(e) => set('rules_url', e.target.value)}
                                    className={inputCls}
                                />
                            </label>
                            <div className="grid grid-cols-2 gap-4">
                                <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                    Submission URL
                                    <input
                                        placeholder="Google Forms Link"
                                        value={form.submission_url}
                                        onChange={(e) => set('submission_url', e.target.value)}
                                        className={inputCls}
                                    />
                                </label>
                                <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                    Submission Deadline
                                    <input
                                        type="datetime-local"
                                        value={form.submission_deadline}
                                        onChange={(e) => set('submission_deadline', e.target.value)}
                                        className={inputCls}
                                    />
                                </label>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                    Coordinator 1 Name*
                                    <input
                                        required
                                        value={form.coordinatorName1}
                                        onChange={(e) => set('coordinatorName1', e.target.value)}
                                        className={inputCls}
                                    />
                                </label>
                                <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                    Coordinator 1 Phone*
                                    <input
                                        required
                                        value={form.coordinatorPhone1}
                                        onChange={(e) => set('coordinatorPhone1', e.target.value)}
                                        className={inputCls}
                                    />
                                </label>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                    Coordinator 2 Name
                                    <input
                                        value={form.coordinatorName2}
                                        onChange={(e) => set('coordinatorName2', e.target.value)}
                                        className={inputCls}
                                    />
                                </label>
                                <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                    Coordinator 2 Phone
                                    <input
                                        value={form.coordinatorPhone2}
                                        onChange={(e) => set('coordinatorPhone2', e.target.value)}
                                        className={inputCls}
                                    />
                                </label>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                    Coordinator 3 Name
                                    <input
                                        value={form.coordinatorName3}
                                        onChange={(e) => set('coordinatorName3', e.target.value)}
                                        className={inputCls}
                                    />
                                </label>
                                <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-700">
                                    Coordinator 3 Phone
                                    <input
                                        value={form.coordinatorPhone3}
                                        onChange={(e) => set('coordinatorPhone3', e.target.value)}
                                        className={inputCls}
                                    />
                                </label>
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 border-t pt-6">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-6 py-2.5 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-100 transition-all cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={pending}
                            className="px-8 py-2.5 rounded-xl text-sm font-semibold bg-gray-900 text-white shadow-lg hover:bg-gray-800 transition-all hover:shadow-xl disabled:opacity-50 cursor-pointer"
                        >
                            {pending ? 'Creating...' : `Create ${isWorkshop ? 'Workshop' : 'Event'}`}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
