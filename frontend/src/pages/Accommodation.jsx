import { useEffect, useState } from 'react';
import { api } from '../api/client';

export default function Accommodation() {
    const [days, setDays] = useState([]);
    const [existing, setExisting] = useState(null);
    const [accepted, setAccepted] = useState(false);
    const [loading, setLoading] = useState(false);
    const [canceling, setCanceling] = useState(false);
    const [success, setSuccess] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;
        api.getMyAccommodation()
            .then((acc) => {
                if (!active || !acc) return;
                setExisting(acc);
                setDays(Array.isArray(acc.days) ? acc.days : []);
                setAccepted(true);
            })
            .catch(() => {
                // no existing request
            });
        return () => {
            active = false;
        };
    }, []);

    const toggleDay = (day) => {
        setDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
    };

    const handleSubmit = async () => {
        if (!accepted) {
            setError('Please accept the rules.');
            return;
        }
        if (days.length === 0) {
            setError('Select at least one date.');
            return;
        }
        setError('');
        setLoading(true);
        try {
            const res = await api.requestAccommodation(days);
            setExisting(res);
            setSuccess(true);
        } catch (err) {
            setError(err.message || 'Failed to reserve accommodation.');
        } finally {
            setLoading(false);
        }
    };

    const handleCancel = async () => {
        if (!window.confirm('Cancel your accommodation request?')) return;
        setCanceling(true);
        setError('');
        try {
            await api.cancelAccommodation();
            setExisting(null);
            setDays([]);
            setAccepted(false);
            setSuccess(false);
        } catch (err) {
            setError(err.message || 'Failed to cancel accommodation.');
        } finally {
            setCanceling(false);
        }
    };

    return (
        <div className="py-6 md:py-10">
            <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-10">
                <div className="space-y-6">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Accommodation</h1>
                        <p className="text-gray-500 mt-2">Secure your stay at our college common halls.</p>
                    </div>
                    <div className="bg-white p-8 rounded-xl shadow-xs border border-gray-200 space-y-6">
                        <h2 className="font-semibold text-lg text-gray-900 border-b pb-2">Rules &amp; Regulations</h2>
                        <ul className="space-y-4 text-gray-600 list-disc pl-5 text-sm leading-relaxed">
                            <li>
                                Accommodation is provided on a <strong>First-Come-First-Serve</strong> basis.
                            </li>
                            <li>Separate common halls are allocated for Boys and Girls.</li>
                            <li>
                                Participants must carry their <strong>College ID Card</strong> and{' '}
                                <strong>Symposium ID Tag</strong> at all times.
                            </li>
                            <li>
                                Check-in starts at <strong>6:00 PM</strong> on the previous day.
                            </li>
                            <li>
                                Strictly <strong>No Alcohol, Smoking, or Misconduct</strong> allowed.
                            </li>
                            <li>
                                Lights out at <strong>10:30 PM</strong>. Maintain silence in the halls.
                            </li>
                        </ul>
                    </div>
                </div>

                <div className="flex flex-col justify-center">
                    {success ? (
                        <div className="bg-white border border-green-100 p-8 rounded-2xl text-center shadow-lg">
                            <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        strokeWidth="2"
                                        d="M5 13l4 4L19 7"
                                    />
                                </svg>
                            </div>
                            <h2 className="text-2xl font-bold text-gray-900">Request Confirmed</h2>
                            <p className="text-gray-500 mt-2">Your accommodation spot has been reserved.</p>
                        </div>
                    ) : (
                        <div className="bg-white p-8 rounded-2xl shadow-xl border border-gray-100">
                            <h3 className="text-xl font-bold mb-6 text-gray-900">Book Your Stay</h3>
                            <div className="mb-6">
                                <label className="block text-xs font-bold text-gray-400 mb-2 uppercase tracking-wider">
                                    Select Dates
                                </label>
                                <div className="grid grid-cols-2 gap-4">
                                    {['DAY1', 'DAY2'].map((d, i) => (
                                        <button
                                            type="button"
                                            key={d}
                                            onClick={() => toggleDay(d)}
                                            className={`p-4 rounded-xl border-2 font-bold transition-all text-left cursor-pointer ${
                                                days.includes(d)
                                                    ? 'border-black bg-black text-white'
                                                    : 'border-gray-200 text-gray-400 hover:border-gray-300'
                                            }`}
                                        >
                                            <span className="block text-lg">MAR {25 + i}</span>
                                            <span className="text-xs font-normal opacity-70">Day {i + 1}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="mb-6 flex items-start gap-3 bg-gray-50 p-4 rounded-lg border border-gray-100">
                                <input
                                    type="checkbox"
                                    id="rules"
                                    className="w-5 h-5 mt-0.5 accent-black rounded-sm border-gray-300"
                                    checked={accepted}
                                    onChange={(e) => setAccepted(e.target.checked)}
                                />
                                <label htmlFor="rules" className="text-sm text-gray-600 cursor-pointer select-none">
                                    I have read all the rules and conditions mentioned and I agree to abide by them.
                                </label>
                            </div>

                            {error && (
                                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                                    {error}
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={handleSubmit}
                                disabled={loading || !accepted || days.length === 0}
                                className="w-full bg-black text-white py-4 rounded-xl font-bold text-lg hover:bg-gray-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-xs cursor-pointer"
                            >
                                {loading
                                    ? 'Processing...'
                                    : existing
                                      ? 'Update Accommodation'
                                      : 'Confirm Accommodation'}
                            </button>
                            {existing && (
                                <button
                                    type="button"
                                    disabled={canceling}
                                    onClick={handleCancel}
                                    className="mt-3 w-full rounded-xl border border-red-200 bg-red-50 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                                >
                                    {canceling ? 'Cancelling...' : 'Cancel Existing Request'}
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
