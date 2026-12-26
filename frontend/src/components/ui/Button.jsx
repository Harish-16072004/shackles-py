const VARIANTS = {
    default: 'bg-gray-900 text-white hover:bg-gray-800',
    outline: 'border border-gray-200 bg-white text-gray-900 hover:bg-gray-50',
    secondary: 'bg-gray-100 text-gray-900 hover:bg-gray-200',
    ghost: 'text-gray-700 hover:bg-gray-100',
    destructive: 'bg-red-600 text-white hover:bg-red-700',
};

const SIZES = {
    sm: 'h-8 px-3 text-xs',
    default: 'h-10 px-4 py-2 text-sm',
    lg: 'h-11 px-6 text-base',
};

export function Button({
    children,
    variant = 'default',
    size = 'default',
    className = '',
    type = 'button',
    ...props
}) {
    return (
        <button
            type={type}
            className={`inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 disabled:pointer-events-none disabled:opacity-50 cursor-pointer ${VARIANTS[variant] || VARIANTS.default} ${SIZES[size] || SIZES.default} ${className}`}
            {...props}
        >
            {children}
        </button>
    );
}
