const VARIANTS = {
    default: 'bg-gray-900 text-white border-transparent',
    secondary: 'bg-gray-100 text-gray-800 border-transparent',
    success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    warning: 'bg-amber-50 text-amber-700 border-amber-200',
    destructive: 'bg-red-50 text-red-700 border-red-200',
    outline: 'bg-white text-gray-700 border-gray-200',
};

export function Badge({ children, variant = 'default', className = '' }) {
    return (
        <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors ${VARIANTS[variant] || VARIANTS.default} ${className}`}
        >
            {children}
        </span>
    );
}
