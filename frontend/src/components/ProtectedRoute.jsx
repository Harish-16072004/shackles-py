import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({
    children,
    requireStaff = false,
    requireAdmin = false,
    allowedRoles = null,
}) {
    const { user, loading, isStaff, isAdmin } = useAuth();
    const location = useLocation();

    if (loading) {
        return (
            <div className="flex-1 flex items-center justify-center min-h-[50vh]">
                <div className="flex flex-col items-center gap-3">
                    <div className="w-8 h-8 border-2 border-zinc-900 border-t-transparent rounded-full animate-spin" />
                    <p className="text-xs text-zinc-500 font-medium">Checking authorization...</p>
                </div>
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    if (Array.isArray(allowedRoles) && !allowedRoles.includes(user.role)) {
        return (
            <div className="flex-1 max-w-lg mx-auto my-12 p-6 bg-white border border-red-200 rounded-xl text-center shadow-sm">
                <div className="w-12 h-12 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-3 font-bold text-lg">
                    !
                </div>
                <h2 className="text-lg font-semibold text-zinc-900 mb-1">Access Restricted</h2>
                <p className="text-sm text-zinc-600 mb-4">
                    Your account role does not have permission to view this page.
                </p>
                <Link
                    to="/userDashboard"
                    className="inline-block px-4 py-2 bg-zinc-900 text-white rounded-lg text-xs font-medium hover:bg-zinc-800 transition"
                >
                    Return to Dashboard
                </Link>
            </div>
        );
    }

    if (requireAdmin && !isAdmin) {
        return (
            <div className="flex-1 max-w-lg mx-auto my-12 p-6 bg-white border border-red-200 rounded-xl text-center shadow-sm">
                <div className="w-12 h-12 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-3 font-bold text-lg">
                    !
                </div>
                <h2 className="text-lg font-semibold text-zinc-900 mb-1">Access Restricted</h2>
                <p className="text-sm text-zinc-600 mb-4">
                    This area is reserved for Administrator accounts only.
                </p>
                <Link
                    to="/userDashboard"
                    className="inline-block px-4 py-2 bg-zinc-900 text-white rounded-lg text-xs font-medium hover:bg-zinc-800 transition"
                >
                    Return to Dashboard
                </Link>
            </div>
        );
    }

    if (requireStaff && !isStaff) {
        return (
            <div className="flex-1 max-w-lg mx-auto my-12 p-6 bg-white border border-red-200 rounded-xl text-center shadow-sm">
                <div className="w-12 h-12 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-3 font-bold text-lg">
                    !
                </div>
                <h2 className="text-lg font-semibold text-zinc-900 mb-1">Staff Access Required</h2>
                <p className="text-sm text-zinc-600 mb-4">
                    You need Coordinator or Volunteer credentials to access the scanner portal.
                </p>
                <Link
                    to="/userDashboard"
                    className="inline-block px-4 py-2 bg-zinc-900 text-white rounded-lg text-xs font-medium hover:bg-zinc-800 transition"
                >
                    Return to Dashboard
                </Link>
            </div>
        );
    }

    return children;
}
