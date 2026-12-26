export function Table({ children, className = '' }) {
    return (
        <div className="w-full overflow-x-auto rounded-lg border border-gray-200 bg-white">
            <table className={`w-full caption-bottom text-sm ${className}`}>{children}</table>
        </div>
    );
}

export function TableHeader({ children }) {
    return <thead className="border-b border-gray-200 bg-gray-50/80">{children}</thead>;
}

export function TableBody({ children }) {
    return <tbody className="divide-y divide-gray-100">{children}</tbody>;
}

export function TableRow({ children, className = '' }) {
    return <tr className={`transition-colors hover:bg-gray-50/70 ${className}`}>{children}</tr>;
}

export function TableHead({ children, className = '' }) {
    return (
        <th
            className={`h-10 px-4 text-left align-middle text-xs font-semibold uppercase tracking-wide text-gray-500 ${className}`}
        >
            {children}
        </th>
    );
}

export function TableCell({ children, className = '' }) {
    return <td className={`px-4 py-3 align-middle text-gray-800 ${className}`}>{children}</td>;
}
