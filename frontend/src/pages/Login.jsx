import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Login() {
    const { login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const registered = searchParams.get('registered') === '1';
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const user = await login(email.trim(), password);
            const fromPath = location.state?.from?.pathname;
            if (fromPath && fromPath.startsWith('/') && !fromPath.startsWith('//') && fromPath !== '/login') {
                navigate(fromPath, { replace: true });
            } else if (user?.role === 'ADMIN') navigate('/admin/adminDashboard');
            else if (user?.role === 'COORDINATOR') navigate('/staff/coordinatorDashboard');
            else if (user?.role === 'VOLUNTEER') navigate('/staff/volunteerDashboard');
            else navigate('/userDashboard');
        } catch (err) {
            setError(err.message || 'Invalid email or password.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-[75vh] flex items-center justify-center">
            <div className="card w-full max-w-md p-8">
                <div className="text-center mb-6">
                    <h1 className="text-2xl font-bold">Welcome Back</h1>
                    <p className="text-gray-500 text-sm">Login to your dashboard</p>
                </div>

                {registered && (
                    <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                        Registration submitted! Sign in to track your payment verification status.
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium mb-1">Email</label>
                        <input
                            name="email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="input-field"
                            placeholder="you@college.edu"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">Password</label>
                        <div className="relative">
                            <input
                                name="password"
                                type={showPassword ? 'text' : 'password'}
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="input-field pr-10"
                                placeholder="••••••••"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer"
                                tabIndex={-1}
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    {error && (
                        <div className="text-red-500 text-sm bg-red-50 p-2 rounded-sm text-center">
                            {error}
                        </div>
                    )}

                    <button type="submit" disabled={loading} className="btn-primary w-full cursor-pointer">
                        {loading ? 'Logging in...' : 'Login'}
                    </button>
                </form>

                <div className="mt-4 text-center text-sm flex gap-2 justify-center items-center">
                    <Link to="/register" className="text-gray-500 hover:text-black">
                        Need an account? Register
                    </Link>
                    <span className="mx-2">|</span>
                    <Link to="/forgot-password" className="text-gray-500 hover:text-black">
                        Forgot Password?
                    </Link>
                </div>
            </div>
        </div>
    );
}
