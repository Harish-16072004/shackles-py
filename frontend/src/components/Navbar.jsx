import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const PUBLIC_NAV = [
    { label: 'Home', href: '/' },
    { label: 'Events', href: '/events' },
    { label: 'Workshops', href: '/workshops' },
    { label: 'Team', href: '/team' },
    { label: 'Contact', href: '/contact' },
];

export default function Navbar() {
    const { user, logout } = useAuth();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const [mobileOpen, setMobileOpen] = useState(false);

    const activeYear = Number(import.meta.env.VITE_ACTIVE_YEAR || 2026);
    const activeShort = String(activeYear % 100).padStart(2, '0');
    const prevShort = String((activeYear - 1) % 100).padStart(2, '0');

    const navItems = user
        ? [
              ...PUBLIC_NAV.slice(0, 3),
              { label: 'Accommodation', href: '/accommodation' },
              ...PUBLIC_NAV.slice(3),
          ]
        : PUBLIC_NAV;

    let profileHref = '/userDashboard';
    if (user?.role === 'ADMIN') profileHref = '/admin/adminDashboard';
    else if (user?.role === 'COORDINATOR') profileHref = '/staff/coordinatorDashboard';
    else if (user?.role === 'VOLUNTEER') profileHref = '/staff/volunteerDashboard';

    const profileName = user ? `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email : null;

    const handleLogout = () => {
        logout();
        setMobileOpen(false);
        navigate('/');
    };

    const isActive = (href) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

    return (
        <header className="sticky top-0 z-40 border-b border-gray-200 bg-white shadow-xs">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="flex h-16 items-center justify-between">
                    <Link to="/" className="flex items-center gap-2">
                        <span className="text-2xl font-black tracking-tight text-pink-600">
                            SHACKLES {prevShort}-{activeShort}
                        </span>
                    </Link>

                    <nav className="hidden items-center gap-8 lg:flex">
                        {navItems.map((item) => (
                            <Link
                                key={item.href}
                                to={item.href}
                                className={`text-sm font-medium transition-colors ${
                                    isActive(item.href)
                                        ? 'text-gray-900 font-semibold'
                                        : 'text-gray-600 hover:text-gray-900'
                                }`}
                            >
                                {item.label}
                            </Link>
                        ))}
                    </nav>

                    {profileName ? (
                        <div className="hidden lg:flex items-center gap-3">
                            <Link
                                to={profileHref}
                                className="rounded-full border-2 border-gray-300 px-4 py-1.5 text-sm font-semibold text-gray-700 transition-colors hover:border-gray-400 hover:bg-gray-50"
                            >
                                {profileName}
                            </Link>
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="rounded-full border-2 border-yellow-500 px-4 py-1.5 text-sm font-semibold text-yellow-600 transition-colors hover:bg-yellow-500 hover:text-white cursor-pointer"
                            >
                                Logout
                            </button>
                        </div>
                    ) : (
                        <Link
                            to="/login"
                            className="hidden lg:inline-block rounded-full border-2 border-pink-600 px-4 py-1.5 text-sm font-semibold text-pink-600 transition-colors hover:bg-pink-600 hover:text-white"
                        >
                            Login
                        </Link>
                    )}

                    <button
                        type="button"
                        onClick={() => setMobileOpen((v) => !v)}
                        className="lg:hidden rounded-md p-2 text-gray-700 hover:bg-gray-100 cursor-pointer"
                        aria-label="Toggle navigation menu"
                    >
                        {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
                    </button>
                </div>

                {mobileOpen && (
                    <div className="border-t border-gray-200 pb-4 lg:hidden">
                        <nav className="flex flex-col gap-1 pt-3">
                            {navItems.map((item) => (
                                <Link
                                    key={item.href}
                                    to={item.href}
                                    onClick={() => setMobileOpen(false)}
                                    className={`rounded-md px-3 py-2 text-sm font-medium ${
                                        isActive(item.href)
                                            ? 'bg-gray-100 text-gray-900'
                                            : 'text-gray-600 hover:bg-gray-50'
                                    }`}
                                >
                                    {item.label}
                                </Link>
                            ))}
                            <div className="mt-2 border-t border-gray-200 pt-3 flex flex-col gap-2">
                                {profileName ? (
                                    <>
                                        <Link
                                            to={profileHref}
                                            onClick={() => setMobileOpen(false)}
                                            className="rounded-full border-2 border-gray-300 px-4 py-2 text-center text-sm font-semibold text-gray-700"
                                        >
                                            {profileName}
                                        </Link>
                                        <button
                                            type="button"
                                            onClick={handleLogout}
                                            className="rounded-full border-2 border-yellow-500 px-4 py-2 text-sm font-semibold text-yellow-600 cursor-pointer"
                                        >
                                            Logout
                                        </button>
                                    </>
                                ) : (
                                    <Link
                                        to="/login"
                                        onClick={() => setMobileOpen(false)}
                                        className="rounded-full border-2 border-pink-600 px-4 py-2 text-center text-sm font-semibold text-pink-600"
                                    >
                                        Login
                                    </Link>
                                )}
                            </div>
                        </nav>
                    </div>
                )}
            </div>
        </header>
    );
}
