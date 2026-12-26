import { useState, useRef, useEffect } from 'react';
import { Send, X } from 'lucide-react';
import { API_BASE } from '../../../api/client';

export default function ChatWidget() {
    const [open, setOpen] = useState(false);
    const [input, setInput] = useState('');
    const [busy, setBusy] = useState(false);
    const [historyToken, setHistoryToken] = useState(null);
    const [messages, setMessages] = useState([
        {
            role: 'assistant',
            content: "Hi! I'm Mickey, the Shackles Symposium assistant. Ask me about events, workshops, or rules!",
        },
    ]);
    const endRef = useRef(null);
    const abortRef = useRef(null);

    useEffect(() => {
        endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, open]);

    useEffect(() => {
        return () => {
            abortRef.current?.abort();
        };
    }, []);

    const send = async (e) => {
        e.preventDefault();
        const question = input.trim();
        if (!question || busy) return;

        setInput('');
        setBusy(true);
        setMessages((prev) => [...prev, { role: 'user', content: question }, { role: 'assistant', content: '' }]);

        try {
            abortRef.current?.abort();
            const controller = new AbortController();
            abortRef.current = controller;
            const resp = await fetch(`${API_BASE}/chat`, {
                method: 'POST',
                credentials: 'include',
                signal: controller.signal,
                headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'fetch',
                },
                body: JSON.stringify({ question, historyToken: historyToken || undefined }),
            });

            if (!resp.ok || !resp.body) {
                throw new Error(`Chat unavailable (${resp.status})`);
            }

            const reader = resp.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n\n');
                buffer = lines.pop() || '';
                for (const chunk of lines) {
                    if (!chunk.startsWith('data: ')) continue;
                    let evt;
                    try {
                        evt = JSON.parse(chunk.slice(6));
                    } catch {
                        continue;
                    }
                    if (evt.type === 'delta') {
                        setMessages((prev) => {
                            const next = [...prev];
                            const current = next[next.length - 1] || { role: 'assistant', content: '' };
                            next[next.length - 1] = {
                                ...current,
                                role: 'assistant',
                                content: (current.content || '') + evt.text,
                            };
                            return next;
                        });
                    } else if (evt.type === 'sources' && Array.isArray(evt.sources)) {
                        setMessages((prev) => {
                            const next = [...prev];
                            const current = next[next.length - 1] || { role: 'assistant', content: '' };
                            next[next.length - 1] = {
                                ...current,
                                sources: evt.sources,
                            };
                            return next;
                        });
                    } else if (evt.type === 'done' && evt.historyToken) {
                        setHistoryToken(evt.historyToken);
                    }
                }
            }
        } catch (err) {
            setMessages((prev) => {
                const next = [...prev];
                next[next.length - 1] = {
                    role: 'assistant',
                    content: err.message || 'Sorry, something went wrong.',
                };
                return next;
            });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="fixed bottom-5 right-5 z-50">
            {open ? (
                <div className="flex h-[28rem] w-80 sm:w-96 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl">
                    <div className="flex items-center justify-between border-b border-gray-200 bg-gray-900 px-4 py-3 text-white">
                        <div className="flex items-center gap-2.5">
                            <img
                                src="/mickey-face.webp"
                                alt="Mickey"
                                className="h-7 w-7 rounded-full bg-white object-cover"
                            />
                            <div>
                                <div className="text-sm font-semibold leading-tight">Mickey</div>
                                <div className="text-[11px] text-gray-300">Shackles Assistant</div>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="rounded p-1 text-gray-300 hover:bg-white/10 hover:text-white cursor-pointer"
                            aria-label="Close chat"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="flex-1 space-y-3 overflow-y-auto p-3 text-sm">
                        {messages.map((m, i) => (
                            <div
                                key={i}
                                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                            >
                                <div
                                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 whitespace-pre-wrap ${
                                        m.role === 'user'
                                            ? 'bg-gray-900 text-white'
                                            : 'bg-gray-100 text-gray-900'
                                    }`}
                                >
                                    {m.content || (busy && i === messages.length - 1 ? '...' : '')}
                                </div>
                            </div>
                        ))}
                        <div ref={endRef} />
                    </div>

                    <form onSubmit={send} className="flex items-center gap-2 border-t border-gray-200 p-2.5">
                        <input
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder="Ask Mickey anything..."
                            disabled={busy}
                            className="flex-1 rounded-full border border-gray-200 px-3.5 py-2 text-sm focus:border-gray-900 focus:outline-none"
                        />
                        <button
                            type="submit"
                            disabled={busy || !input.trim()}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-900 text-white hover:bg-gray-800 disabled:opacity-40 cursor-pointer"
                            aria-label="Send message"
                        >
                            <Send className="h-4 w-4" />
                        </button>
                    </form>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={() => setOpen(true)}
                    className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-2 border-gray-900 bg-white shadow-lg transition-transform hover:scale-105 cursor-pointer"
                    aria-label="Open Mickey chat"
                >
                    <img
                        src="/Mickey_Chat_Icon.webp"
                        alt="Chat with Mickey"
                        className="h-full w-full object-cover"
                    />
                </button>
            )}
        </div>
    );
}
