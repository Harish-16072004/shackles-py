import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function NotFound() {
    return (
        <div className="flex-1 flex flex-col items-center justify-center py-20 px-4 text-center">
            <span className="font-mono text-4xl font-extrabold text-zinc-900 mb-2">404</span>
            <h1 className="text-xl font-bold text-zinc-900 mb-2">Page Not Found</h1>
            <p className="text-xs text-zinc-500 max-w-sm mb-6">
                The requested URL does not match any registered route in the symposium platform.
            </p>
            <Link
                to="/"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-zinc-900 text-white rounded-lg text-xs font-medium hover:bg-zinc-800 transition cursor-pointer"
            >
                <ArrowLeft size={14} /> Return to Home
            </Link>
        </div>
    );
}
