import { useEffect, useState } from 'react';

const DEFAULT_TARGET = import.meta.env.VITE_EVENT_DATE_ISO || '';

function calcRemaining(targetMs) {
    const diff = Math.max(0, targetMs - Date.now());
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const minutes = Math.floor((diff / (1000 * 60)) % 60);
    const seconds = Math.floor((diff / 1000) % 60);
    return { days, hours, minutes, seconds, done: diff === 0 };
}

export function CountdownOptimized({ targetIso = DEFAULT_TARGET }) {
    const targetMs = targetIso ? new Date(targetIso).getTime() : NaN;
    const [remaining, setRemaining] = useState(() =>
        Number.isFinite(targetMs) ? calcRemaining(targetMs) : null
    );

    useEffect(() => {
        if (!Number.isFinite(targetMs)) return;
        const id = setInterval(() => setRemaining(calcRemaining(targetMs)), 1000);
        return () => clearInterval(id);
    }, [targetMs]);

    if (!remaining) {
        return (
            <div className="rounded-xl border border-gray-200 bg-gray-50 px-5 py-4 text-sm text-gray-600">
                Event countdown will appear once dates are announced.
            </div>
        );
    }

    const units = [
        { label: 'Days', value: remaining.days },
        { label: 'Hours', value: remaining.hours },
        { label: 'Minutes', value: remaining.minutes },
        { label: 'Seconds', value: remaining.seconds },
    ];

    return (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {units.map((u) => (
                <div
                    key={u.label}
                    className="flex flex-col items-center justify-center rounded-xl border border-gray-200 bg-gray-50/70 px-4 py-4"
                >
                    <span className="text-3xl font-bold tracking-tight text-gray-900 tabular-nums">
                        {String(u.value).padStart(2, '0')}
                    </span>
                    <span className="mt-1 text-xs uppercase tracking-widest text-gray-500">
                        {u.label}
                    </span>
                </div>
            ))}
        </div>
    );
}
