import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';

export default function StaffDashboard({ mode = 'coordinator' }) {
    const { user } = useAuth();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        api.getMyStaffAssignments()
            .then(setData)
            .catch((err) => setError(err.message || 'Failed to load assignments'))
            .finally(() => setLoading(false));
    }, []);

    if (loading) return <p className="text-sm text-gray-500">Loading staff dashboard...</p>;
    if (error) return <p className="text-sm text-red-600">{error}</p>;

    const assignments = data?.assignments || [];

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">
                        {mode === 'volunteer' ? 'Volunteer Dashboard' : 'Coordinator Dashboard'}
                    </h1>
                    <p className="text-sm text-gray-500">
                        Signed in as {user?.email} ({user?.role})
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Link to="/admin/scanner" className="btn-primary text-sm">
                        Attendance Scanner
                    </Link>
                    <Link
                        to="/admin/scanner/kit"
                        className="rounded-md border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
                    >
                        Kit Scanner
                    </Link>
                </div>
            </div>

            {assignments.length === 0 ? (
                <Card>
                    <CardContent className="py-12 text-center space-y-2">
                        <p className="font-semibold text-gray-900">No events assigned yet</p>
                        <p className="text-sm text-gray-500">
                            Contact an administrator to get assigned to an event.
                        </p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {assignments.map((a) => (
                        <Card key={a.id}>
                            <CardHeader>
                                <div className="flex items-center justify-between">
                                    <CardTitle className="text-base">{a.event?.name || a.event_id}</CardTitle>
                                    <Badge variant="success">{a.staff_role}</Badge>
                                </div>
                                <p className="text-xs text-gray-500">
                                    {[a.event?.day_label, a.event?.venue].filter(Boolean).join(' · ') || 'TBA'}
                                </p>
                            </CardHeader>
                            <CardContent className="flex flex-wrap gap-2">
                                <Link
                                    to="/admin/scanner"
                                    className="rounded-md border border-gray-200 px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
                                >
                                    Scan Attendance
                                </Link>
                                {mode !== 'volunteer' && (
                                    <Link
                                        to="/admin/marking"
                                        className="rounded-md border border-gray-200 px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
                                    >
                                        Manage Marks
                                    </Link>
                                )}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    );
}
