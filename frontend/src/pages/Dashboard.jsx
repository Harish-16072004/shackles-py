import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
    const { user } = useAuth();
    const [registrations, setRegistrations] = useState([]);
    const [payment, setPayment] = useState(null);
    const [loading, setLoading] = useState(true);
    const [dataError, setDataError] = useState('');
    const [qrSrc, setQrSrc] = useState(null);
    const [qrObjectUrl, setQrObjectUrl] = useState(null);

    const isPaymentVerified = payment?.status === 'VERIFIED';

    useEffect(() => {
        let active = true;
        if (!isPaymentVerified) {
            setQrSrc(null);
            return () => {
                active = false;
            };
        }

        if (user?.qr_image_url && !user.qr_image_url.includes('.r2.cloudflarestorage.com')) {
            setQrSrc(user.qr_image_url);
            return () => {
                active = false;
            };
        }

        // Load QR securely via authenticated backend endpoint (never send qr_token to third parties)
        api.getMyQrBlob()
            .then((blob) => {
                if (!active) return;
                const url = URL.createObjectURL(blob);
                setQrObjectUrl((prev) => {
                    if (prev) URL.revokeObjectURL(prev);
                    return url;
                });
                setQrSrc(url);
            })
            .catch(() => {
                if (active) setQrSrc(null);
            });

        return () => {
            active = false;
        };
    }, [isPaymentVerified, user?.qr_image_url]);

    useEffect(() => {
        return () => {
            if (qrObjectUrl) URL.revokeObjectURL(qrObjectUrl);
        };
    }, [qrObjectUrl]);

    useEffect(() => {
        let active = true;
        setDataError('');
        Promise.all([
            api.listMyRegistrations().catch((err) => {
                if (active) setDataError(err.message || 'Failed to load registrations.');
                return [];
            }),
            api.getMyPayment().catch((err) => {
                if (active && err.status && err.status !== 404) {
                    setDataError((prev) => prev || err.message || 'Failed to load payment status.');
                }
                return null;
            }),
        ])
            .then(([regs, pay]) => {
                if (!active) return;
                setRegistrations(Array.isArray(regs) ? regs : []);
                setPayment(pay);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const userName = user ? `${user.first_name || ''} ${user.last_name || ''}`.trim() : 'Participant';

    const workshops = registrations.filter((r) => {
        const name = (r.event?.name || '').toLowerCase();
        const type = (r.event?.type || '').toUpperCase();
        return name.includes('workshop') || type === 'WORKSHOP';
    });
    const events = registrations.filter((r) => !workshops.includes(r));

    return (
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 md:gap-8">
            <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 md:p-8 shadow-xs">
                <p className="text-xs uppercase tracking-[0.2em] text-gray-500">User Dashboard</p>
                <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-gray-900 md:text-4xl">
                    Welcome {userName},
                </h1>
                <p className="mt-2 text-gray-600">
                    Your registration details, QR pass, and enrolled activities.
                </p>
            </section>

            {dataError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {dataError}
                </div>
            )}

            <div className="grid gap-4 sm:gap-6 grid-cols-1 md:grid-cols-2">
                <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 shadow-xs">
                    <h2 className="text-lg font-semibold text-gray-900">Your Shackles ID</h2>
                    <p className="mt-3 inline-block rounded-md bg-gray-900 px-3 py-2 font-mono text-sm tracking-wider text-white">
                        {user?.shackles_id || 'Pending verification'}
                    </p>
                    {!user?.shackles_id && (
                        <p className="mt-2 text-sm text-amber-700">
                            Your Shackles ID will appear once payment verification is completed.
                        </p>
                    )}
                </section>

                <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 shadow-xs">
                    <h2 className="text-lg font-semibold text-gray-900">Your QR</h2>
                    {isPaymentVerified && qrSrc ? (
                        <div className="mt-4">
                            <img
                                src={qrSrc}
                                alt="User QR Code"
                                width={220}
                                height={220}
                                onError={() => setQrSrc(null)}
                                className="rounded-lg border border-gray-200"
                            />
                        </div>
                    ) : (
                        <p className="mt-3 text-sm text-amber-700">
                            QR will be generated only after payment verification.
                        </p>
                    )}
                </section>
            </div>

            {loading ? (
                <p className="text-sm text-gray-500">Loading your registrations...</p>
            ) : (
                <div className="grid gap-4 sm:gap-6 grid-cols-1 md:grid-cols-2">
                    <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 shadow-xs">
                        <h2 className="text-lg font-semibold text-gray-900">Registered Events</h2>
                        {events.length === 0 ? (
                            <p className="mt-3 text-sm text-gray-500">No event registrations yet.</p>
                        ) : (
                            <ul className="mt-4 space-y-3">
                                {events.map((reg) => {
                                    const canSubmitDocument =
                                        Boolean(reg.event?.requires_document_submission) &&
                                        reg.team?.status === 'LOCKED' &&
                                        reg.team?.leader_user_id === user?.id;

                                    return (
                                        <li
                                            key={reg.id}
                                            className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-800"
                                        >
                                            <div className="font-medium text-gray-900">
                                                {reg.event?.name || 'Event'}
                                            </div>
                                            {(reg.team?.name || reg.team_name) && (
                                                <div className="mt-1 flex items-center justify-between gap-2 text-xs text-gray-600">
                                                    <span>Team: {reg.team?.name || reg.team_name}</span>
                                                    {canSubmitDocument && (
                                                        <Link
                                                            to={`/submit-abstract/${reg.team_id}`}
                                                            className="font-semibold text-gray-900 underline"
                                                        >
                                                            Submit Document
                                                        </Link>
                                                    )}
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>

                    <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6 shadow-xs">
                        <h2 className="text-lg font-semibold text-gray-900">Registered Workshops</h2>
                        {workshops.length === 0 ? (
                            <p className="mt-3 text-sm text-gray-500">No workshop registrations yet.</p>
                        ) : (
                            <ul className="mt-4 space-y-3">
                                {workshops.map((reg) => (
                                    <li
                                        key={reg.id}
                                        className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-800"
                                    >
                                        <div className="font-medium text-gray-900">
                                            {reg.event?.name || 'Workshop'}
                                        </div>
                                        {(reg.team?.name || reg.team_name) && (
                                            <div className="mt-1 text-xs text-gray-600">
                                                Team: {reg.team?.name || reg.team_name}
                                            </div>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            )}
        </div>
    );
}
