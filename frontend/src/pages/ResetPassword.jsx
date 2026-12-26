import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';

export default function ResetPassword() {
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token') || '';
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState('');
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        if (newPassword !== confirmPassword) {
            setError('Passwords do not match.');
            return;
        }
        setLoading(true);
        try {
            const res = await api.resetPassword({ token, new_password: newPassword });
            setSuccess(res.message || 'Password reset successfully.');
        } catch (err) {
            setError(err.message || 'Failed to reset password.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-[75vh] flex items-center justify-center p-4">
            <div className="card w-full max-w-md p-8 bg-white rounded-xl shadow-lg border border-gray-100">
                {success ? (
                    <div className="text-center p-6 bg-green-50 rounded-xl border border-green-200">
                        <h2 className="text-2xl font-bold text-green-800 mb-3">Success!</h2>
                        <p className="text-green-700 mb-6 text-sm">{success}</p>
                        <Link
                            to="/login"
                            className="inline-block px-6 py-2 bg-green-600 text-white rounded-md font-medium hover:bg-green-700 transition"
                        >
                            Go to Login
                        </Link>
                    </div>
                ) : (
                    <>
                        <div className="text-center mb-6">
                            <h1 className="text-2xl font-bold text-gray-900">Reset Password</h1>
                            <p className="text-gray-500 text-sm mt-1">Choose a new password for your account.</p>
                        </div>
                        <form onSubmit={handleSubmit} className="space-y-4">
                            {error && (
                                <div className="p-4 bg-red-50 text-red-700 text-sm rounded-lg border border-red-200">
                                    {error}
                                </div>
                            )}
                            <div>
                                <label className="block text-sm font-medium mb-1 text-gray-700">New Password</label>
                                <input
                                    type="password"
                                    required
                                    minLength={8}
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    className="input-field"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1 text-gray-700">
                                    Confirm Password
                                </label>
                                <input
                                    type="password"
                                    required
                                    minLength={8}
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    className="input-field"
                                />
                            </div>
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full px-4 py-2 bg-black text-white rounded-md font-medium hover:bg-gray-800 transition-colors cursor-pointer"
                            >
                                {loading ? 'Resetting...' : 'Reset Password'}
                            </button>
                        </form>
                    </>
                )}
            </div>
        </div>
    );
}
