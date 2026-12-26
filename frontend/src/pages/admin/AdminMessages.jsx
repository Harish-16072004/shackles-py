import { useEffect, useState } from 'react';
import { api } from '../../api/client';

function formatDate(dateStr) {
    if (!dateStr) return '--';
    return new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(new Date(dateStr));
}

export default function AdminMessages() {
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.listAdminMessages()
            .then((d) => setMessages(Array.isArray(d) ? d : []))
            .finally(() => setLoading(false));
    }, []);

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="max-w-7xl mx-auto space-y-8">
                <div className="flex flex-col gap-2">
                    <h1 className="text-3xl font-bold text-gray-900">Contact Messages</h1>
                    <p className="text-gray-600">
                        View and respond to inquiries submitted via the contact form.
                    </p>
                </div>

                <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs flex items-center justify-between">
                    <span className="text-sm font-semibold text-gray-500 uppercase tracking-wide">
                        Total Messages: {messages.length}
                    </span>
                </div>

                <div className="bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-100 text-gray-600 uppercase text-xs">
                                <tr>
                                    <th className="px-4 py-3 min-w-[150px]">Date sent</th>
                                    <th className="px-4 py-3 min-w-[200px]">Sender Details</th>
                                    <th className="px-4 py-3">Message</th>
                                    <th className="px-4 py-3 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {loading ? (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-10 text-center text-gray-500 text-sm">
                                            Loading messages...
                                        </td>
                                    </tr>
                                ) : messages.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="px-6 py-10 text-center text-gray-500 text-sm">
                                            No messages received yet.
                                        </td>
                                    </tr>
                                ) : (
                                    messages.map((msg) => (
                                        <tr key={msg.id} className="hover:bg-gray-50 group">
                                            <td className="px-4 py-3 align-top text-xs text-gray-600">
                                                {formatDate(msg.created_at)}
                                            </td>
                                            <td className="px-4 py-3 align-top">
                                                <div className="font-semibold text-gray-900">{msg.name}</div>
                                                <div className="text-xs text-blue-600 hover:underline">
                                                    <a href={`mailto:${msg.email}`}>{msg.email}</a>
                                                </div>
                                                <div className="text-xs text-gray-500 mt-1">
                                                    <a href={`tel:${msg.mobile}`} className="hover:underline">
                                                        {msg.mobile}
                                                    </a>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 align-top text-gray-700 max-w-2xl">
                                                <p className="border-l-2 border-gray-200 pl-3 italic text-gray-800">
                                                    &ldquo;{msg.message}&rdquo;
                                                </p>
                                            </td>
                                            <td className="px-4 py-3 align-top text-right">
                                                <a
                                                    href={`mailto:${msg.email}?subject=Re: Inquiry to Shackles Symposium`}
                                                    className="inline-flex items-center text-xs px-3 py-1.5 bg-black text-white rounded-sm font-medium hover:bg-gray-800 transition-colors"
                                                >
                                                    Reply Via Email
                                                </a>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}
