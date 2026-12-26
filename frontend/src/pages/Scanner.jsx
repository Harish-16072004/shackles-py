import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
    QrCode,
    CheckCircle2,
    AlertCircle,
    PackageCheck,
    CalendarCheck,
    History,
    ChevronLeft,
    Info,
} from 'lucide-react';
import { api } from '../api/client';

export default function Scanner({ initialMode = 'general' }) {
    const [searchParams] = useSearchParams();
    const queryEventId = searchParams.get('eventId') || '';
    const isKitMode = initialMode === 'kit';
    const isEventMode = Boolean(queryEventId) && !isKitMode;

    const [stationId, setStationId] = useState(
        () => localStorage.getItem('shackles_station_id') || (isKitMode ? 'KIT_DESK_1' : 'STATION_DESK_1')
    );
    const [qrInput, setQrInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [decodedUser, setDecodedUser] = useState(null);
    const [eventsList, setEventsList] = useState([]);
    const [selectedEventId, setSelectedEventId] = useState(queryEventId);
    const [actionLoading, setActionLoading] = useState(false);

    const [history, setHistory] = useState([]);
    const [historyLoading, setHistoryLoading] = useState(false);

    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    useEffect(() => {
        let active = true;
        api.listEvents()
            .then((evs) => {
                if (!active) return;
                const list = Array.isArray(evs) ? evs : [];
                setEventsList(list);
                if (queryEventId) {
                    setSelectedEventId(queryEventId);
                } else if (list.length > 0) {
                    setSelectedEventId((prev) => prev || list[0].id);
                }
            })
            .catch((err) => {
                if (active) setError(err.message || 'Failed to load events.');
            });
        return () => {
            active = false;
        };
    }, [queryEventId]);

    const fetchHistory = useCallback(async () => {
        setHistoryLoading(true);
        try {
            const data = await api.getScanHistory(stationId, 15);
            setHistory(Array.isArray(data) ? data : []);
        } catch (err) {
            setError((prev) => prev || err.message || 'Failed to load scan history.');
        } finally {
            setHistoryLoading(false);
        }
    }, [stationId]);

    useEffect(() => {
        localStorage.setItem('shackles_station_id', stationId);
        fetchHistory();
    }, [stationId, fetchHistory]);

    const handleDecode = async (e) => {
        if (e) e.preventDefault();
        if (!qrInput.trim()) return;

        setLoading(true);
        setError('');
        setSuccessMsg('');
        setDecodedUser(null);

        try {
            const result = await api.decodeQr(qrInput.trim());
            setDecodedUser(result);
            setSuccessMsg(`Decoded payload for ${result.user?.first_name || 'Participant'}.`);
            fetchHistory();
        } catch (err) {
            setError(err.message || 'QR code could not be verified or is expired.');
        } finally {
            setLoading(false);
        }
    };

    const currentKitStatus = decodedUser?.kit_status || decodedUser?.user?.kit_status || 'PENDING';

    const handleIssueKit = async () => {
        if (!decodedUser?.user?.id) return;
        setActionLoading(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = await api.issueKit({
                user_id: decodedUser.user.id,
                station_id: stationId,
                operation_id: `kit-${decodedUser.user.id}-${Date.now()}`,
            });
            setSuccessMsg(res.message || 'Welcome kit successfully issued!');
            setDecodedUser((prev) =>
                prev
                    ? {
                          ...prev,
                          kit_status: 'ISSUED',
                          user: { ...prev.user, kit_status: 'ISSUED' },
                      }
                    : prev
            );
            fetchHistory();
        } catch (err) {
            setError(err.message || 'Failed to issue kit.');
        } finally {
            setActionLoading(false);
        }
    };

    const handleMarkAttendance = async () => {
        if (!decodedUser?.user?.id || !selectedEventId) {
            setError('Please select an event to mark attendance for.');
            return;
        }
        setActionLoading(true);
        setError('');
        setSuccessMsg('');
        try {
            const res = await api.markAttendance({
                user_id: decodedUser.user.id,
                event_id: selectedEventId,
                station_id: stationId,
                operation_id: `att-${decodedUser.user.id}-${selectedEventId}-${Date.now()}`,
            });
            setSuccessMsg(res.message || 'Attendance registered for event!');
            fetchHistory();
        } catch (err) {
            setError(err.message || 'Failed to mark attendance.');
        } finally {
            setActionLoading(false);
        }
    };

    const activeEvent = eventsList.find((ev) => ev.id === selectedEventId);

    return (
        <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
            {/* Operational Header */}
            {isKitMode && (
                <div className="mb-6">
                    <Link
                        to="/staff/volunteerDashboard"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-blue-600 mb-4"
                    >
                        <ChevronLeft size={16} />
                        Back to Volunteer Dashboard
                    </Link>
                    <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-start gap-3">
                        <Info size={18} className="text-indigo-600 shrink-0 mt-0.5" />
                        <p className="text-xs sm:text-sm text-indigo-800">
                            <strong>Operational Protocol:</strong> Verify the participant&apos;s Shackles ID
                            and pass type before clicking <strong>Issue Kit</strong>. Once issued, the status
                            is recorded permanently at this station.
                        </p>
                    </div>
                </div>
            )}

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
                <div>
                    <div className="inline-block text-xs font-mono px-2.5 py-1 rounded bg-zinc-900 text-white font-medium mb-2">
                        {isKitMode
                            ? 'Kit Distribution Terminal'
                            : isEventMode
                              ? 'Event Attendance Terminal'
                              : 'Staff Operation Station'}
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-zinc-900 tracking-tight">
                        {isKitMode
                            ? 'Kit Distribution Scanner'
                            : isEventMode
                              ? activeEvent?.name || 'Event Attendance Scanner'
                              : 'QR Attendance & Kit Scanner'}
                    </h1>
                    <p className="text-xs sm:text-sm text-zinc-500 mt-1">
                        {isKitMode
                            ? 'Scan participant QR codes to verify payment and issue symposium kits.'
                            : 'Fast check-in portal for symposium staff, coordinators, and volunteers.'}
                    </p>
                </div>

                <div className="flex items-center gap-2 bg-white border border-zinc-200 p-2 rounded-xl text-xs shadow-sm">
                    <span className="text-zinc-500 font-medium">Station ID:</span>
                    <input
                        type="text"
                        value={stationId}
                        onChange={(e) => setStationId(e.target.value.toUpperCase())}
                        className="px-2 py-1 font-mono font-bold text-zinc-900 border border-zinc-200 rounded focus:outline-none focus:ring-1 focus:ring-zinc-900 w-36 uppercase"
                    />
                </div>
            </div>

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

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-sm">
                        <form onSubmit={handleDecode} className="space-y-4">
                            <label className="block text-xs font-medium text-zinc-700">
                                Scan or Paste QR Token Payload
                            </label>
                            <div className="flex gap-2">
                                <div className="relative flex-1">
                                    <QrCode
                                        size={16}
                                        className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                                    />
                                    <input
                                        type="text"
                                        required
                                        placeholder="Scan barcode/QR token or paste token..."
                                        value={qrInput}
                                        onChange={(e) => setQrInput(e.target.value)}
                                        className="w-full pl-9 pr-3 py-2.5 text-xs font-mono border border-zinc-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-zinc-900"
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="px-5 py-2.5 bg-zinc-900 text-white text-xs font-medium rounded-xl hover:bg-zinc-800 transition disabled:opacity-50 cursor-pointer"
                                >
                                    {loading ? 'Decoding...' : 'Lookup'}
                                </button>
                            </div>
                            <p className="text-[11px] text-zinc-400">
                                Ready for USB hardware barcode scanners or manual entry.
                            </p>
                        </form>
                    </div>

                    {decodedUser && decodedUser.user && (
                        <div className="bg-white border border-zinc-200 rounded-2xl p-6 shadow-sm space-y-6">
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-zinc-100">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="font-mono text-xs font-bold text-white bg-zinc-900 px-2 py-0.5 rounded">
                                            {decodedUser.user.shackles_id || 'NO SHACKLES ID'}
                                        </span>
                                        {decodedUser.user.registration_type && (
                                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-zinc-100 text-zinc-700">
                                                {decodedUser.user.registration_type}
                                            </span>
                                        )}
                                    </div>
                                    <h2 className="text-xl font-bold text-zinc-900">
                                        {decodedUser.user.first_name} {decodedUser.user.last_name}
                                    </h2>
                                    <span className="text-xs text-zinc-500 font-mono">
                                        {decodedUser.user.email}
                                        {decodedUser.user.phone ? ` • ${decodedUser.user.phone}` : ''}
                                    </span>
                                </div>

                                <div className="text-right">
                                    <span className="text-[10px] uppercase font-bold text-zinc-400 block">
                                        Kit Status
                                    </span>
                                    <span
                                        className={`inline-block font-mono text-xs font-bold px-2.5 py-1 rounded mt-1 ${
                                            currentKitStatus === 'ISSUED'
                                                ? 'bg-emerald-100 text-emerald-800'
                                                : 'bg-amber-100 text-amber-800'
                                        }`}
                                    >
                                        {currentKitStatus}
                                    </span>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                                <div>
                                    <span className="text-zinc-400 block text-[10px] uppercase font-semibold">
                                        College
                                    </span>
                                    <span className="font-medium text-zinc-800">
                                        {decodedUser.user.college_name || '--'}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-zinc-400 block text-[10px] uppercase font-semibold">
                                        Department
                                    </span>
                                    <span className="font-medium text-zinc-800">
                                        {decodedUser.user.department || '--'}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-zinc-400 block text-[10px] uppercase font-semibold">
                                        Year
                                    </span>
                                    <span className="font-medium text-zinc-800">
                                        {decodedUser.user.year_of_study || '--'}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-zinc-400 block text-[10px] uppercase font-semibold">
                                        Payment
                                    </span>
                                    <span className="font-medium text-emerald-700">
                                        {decodedUser.payment_verified !== false
                                            ? 'Verified ✓'
                                            : 'Unverified'}
                                    </span>
                                </div>
                            </div>

                            <div className={`pt-6 border-t border-zinc-100 grid grid-cols-1 ${isKitMode || isEventMode ? '' : 'sm:grid-cols-2'} gap-4`}>
                                {!isEventMode && (
                                    <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-3">
                                        <div className="flex items-center gap-2">
                                            <PackageCheck size={18} className="text-zinc-900" />
                                            <span className="font-semibold text-xs text-zinc-900">
                                                Welcome Kit Dispensation
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={actionLoading || currentKitStatus === 'ISSUED'}
                                            onClick={handleIssueKit}
                                            className={`w-full py-2.5 px-3 rounded-lg text-xs font-semibold transition cursor-pointer ${
                                                currentKitStatus === 'ISSUED'
                                                    ? 'bg-zinc-200 text-zinc-500 cursor-not-allowed'
                                                    : 'bg-zinc-900 text-white hover:bg-zinc-800'
                                            }`}
                                        >
                                            {currentKitStatus === 'ISSUED'
                                                ? 'Kit Already Issued'
                                                : 'Issue Kit to Participant'}
                                        </button>
                                    </div>
                                )}

                                {!isKitMode && (
                                    <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-3">
                                        <div className="flex items-center gap-2">
                                            <CalendarCheck size={18} className="text-zinc-900" />
                                            <span className="font-semibold text-xs text-zinc-900">
                                                Event Attendance
                                            </span>
                                        </div>
                                        <div className="flex gap-2">
                                            <select
                                                value={selectedEventId}
                                                onChange={(e) => setSelectedEventId(e.target.value)}
                                                disabled={isEventMode}
                                                className="flex-1 px-2.5 py-1.5 text-xs border border-zinc-200 rounded-lg bg-white disabled:bg-zinc-100"
                                            >
                                                {eventsList.map((ev) => (
                                                    <option key={ev.id} value={ev.id}>
                                                        {ev.name}
                                                    </option>
                                                ))}
                                            </select>
                                            <button
                                                type="button"
                                                disabled={actionLoading || !selectedEventId}
                                                onClick={handleMarkAttendance}
                                                className="px-4 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-lg hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                                            >
                                                Mark
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <div className="space-y-4">
                    <div className="bg-white border border-zinc-200 rounded-2xl p-5 shadow-sm">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                                <History size={16} className="text-zinc-900" />
                                <h3 className="font-bold text-xs uppercase tracking-wider text-zinc-800">
                                    Station Log
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={fetchHistory}
                                className="text-[11px] text-zinc-500 hover:text-zinc-900 transition cursor-pointer"
                            >
                                Refresh
                            </button>
                        </div>

                        {historyLoading ? (
                            <div className="text-center py-8 text-xs text-zinc-400">Loading history...</div>
                        ) : history.length === 0 ? (
                            <div className="text-center py-8 text-xs text-zinc-400">
                                No scans recorded at {stationId} yet.
                            </div>
                        ) : (
                            <div className="space-y-2.5 max-h-[460px] overflow-y-auto">
                                {history.map((item, idx) => (
                                    <div
                                        key={item.operation_id || item.id || idx}
                                        className="p-3 bg-zinc-50 border border-zinc-100 rounded-xl text-xs space-y-1"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="font-semibold text-zinc-900">
                                                {item.operation_type || 'SCAN'}
                                            </span>
                                            <span className="text-[10px] text-zinc-400 font-mono">
                                                {item.processed_at || item.created_at
                                                    ? new Date(
                                                          item.processed_at || item.created_at
                                                      ).toLocaleTimeString([], {
                                                          hour: '2-digit',
                                                          minute: '2-digit',
                                                      })
                                                    : 'Just now'}
                                            </span>
                                        </div>
                                        {item.event_name && (
                                            <p className="text-[11px] text-zinc-700 font-medium">
                                                {item.event_name}
                                            </p>
                                        )}
                                        <p className="text-[11px] text-zinc-500 font-mono truncate">
                                            Participant: {(item.participant_id || item.user_id || '').slice(0, 8)}...
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
