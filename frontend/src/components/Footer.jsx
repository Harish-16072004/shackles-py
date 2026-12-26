import { Link } from 'react-router-dom';
import { API_BASE } from '../api/client';

export default function Footer() {
    const docsUrl = import.meta.env.DEV
        ? `${API_BASE.replace(/\/api\/?$/, '')}/docs`
        : null;

    return (
        <footer className="border-t border-zinc-200 bg-white/50 mt-auto py-8 text-xs text-zinc-500">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                    <span className="font-semibold text-zinc-800">SHACKLES 2026</span>
                    <span>•</span>
                    <span>National Level Technical Symposium</span>
                </div>
                <div className="flex items-center gap-4">
                    <Link to="/events" className="hover:text-zinc-900 transition">Events</Link>
                    <Link to="/accommodation" className="hover:text-zinc-900 transition">Accommodation</Link>
                    <Link to="/contact" className="hover:text-zinc-900 transition">Support & Contact</Link>
                    {docsUrl && (
                        <a href={docsUrl} target="_blank" rel="noreferrer" className="hover:text-zinc-900 transition">
                            API Docs
                        </a>
                    )}
                </div>
                <div>
                    <span>&copy; {new Date().getFullYear()} SHACKLES. All rights reserved.</span>
                </div>
            </div>
        </footer>
    );
}
