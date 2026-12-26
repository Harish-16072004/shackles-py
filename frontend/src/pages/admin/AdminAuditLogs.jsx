import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { Pagination } from '../../components/ui/Pagination';
import { downloadBlob } from '../../lib/downloadBlob';

export default function AdminAuditLogs() {
    const [data, setData] = useState({ items: [], total: 0, page: 1, pages: 1 });
    const [action, setAction] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [actorQuery, setActorQuery] = useState('');
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const res = await api.listAuditLogs({
                action: action.trim() || undefined,
                actor_email: actorQuery.trim() || undefined,
                page,
                limit: 50,
            });
            setData(res);
        } catch (err) {
            setError(err.message || 'Failed to load audit logs.');
        } finally {
            setLoading(false);
        }
    }, [action, actorQuery, page]);

    useEffect(() => {
        load();
        const interval = setInterval(load, 60000);
        return () => clearInterval(interval);
    }, [load]);

    const handleExport = async () => {
        setError('');
        try {
            const blob = await api.exportAuditCsv();
            downloadBlob(blob, 'audit-logs.csv');
        } catch (err) {
            setError(err.message || 'Failed to export audit logs.');
        }
    };

    const records = (data.items || []).filter(
        (r) => !statusFilter || r.status === statusFilter
    );
    const scannerAction = 'SCANNER_TEAM_BULK_REGISTER';
    const scannerRecords = records.filter((r) => r.action === scannerAction);
    const scannerSuccess = scannerRecords.filter((r) => r.status === 'SUCCESS').length;
    const scannerFailed = scannerRecords.length - scannerSuccess;

    return (
        <div className="min-h-screen bg-gray-50 p-2 sm:p-4 md:p-6">
            <div className="max-w-7xl mx-auto space-y-6">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                        <h1 className="text-3xl font-bold text-gray-900">Audit Logs</h1>
                        <p className="text-sm text-gray-600">
                            Track admin event and CSV operations with timestamps and actor context.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleExport}
                        className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 cursor-pointer"
                    >
                        Export Audit CSV
                    </button>
                </div>

                {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        {error}
                    </div>
                )}

                {/* Filter Bar */}
                <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                        <input
                            type="text"
                            value={action}
                            onChange={(e) => {
                                setAction(e.target.value);
                                setPage(1);
                            }}
                            placeholder="Filter by action"
                            className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                        />
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                        >
                            <option value="">All Statuses</option>
                            <option value="SUCCESS">SUCCESS</option>
                            <option value="FAILED">FAILED</option>
                        </select>
                        <input
                            type="text"
                            value={actorQuery}
                            onChange={(e) => {
                                setActorQuery(e.target.value);
                                setPage(1);
                            }}
                            placeholder="Search actor email"
                            className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                        />
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={load}
                                className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 cursor-pointer"
                            >
                                Apply
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setAction('');
                                    setStatusFilter('');
                                    setActorQuery('');
                                    setPage(1);
                                }}
                                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 cursor-pointer"
                            >
                                Reset
                            </button>
                        </div>
                    </div>
                </div>

                {/* Scanner Bulk Rollout Panel */}
                <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-semibold text-gray-900">Scanner Bulk Rollout</h2>
                            <p className="text-xs text-gray-500">
                                Preset views and failure reason counts for scanner team bulk registration.
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => setAction(scannerAction)}
                                className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 cursor-pointer"
                            >
                                Scanner Bulk Only
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setAction(scannerAction);
                                    setStatusFilter('FAILED');
                                }}
                                className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                            >
                                Scanner Bulk Failures
                            </button>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                            <div className="text-xs uppercase tracking-wide text-gray-500">Total</div>
                            <div className="text-2xl font-bold text-gray-900">{scannerRecords.length}</div>
                        </div>
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                            <div className="text-xs uppercase tracking-wide text-emerald-700">Success</div>
                            <div className="text-2xl font-bold text-emerald-700">{scannerSuccess}</div>
                        </div>
                        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                            <div className="text-xs uppercase tracking-wide text-red-700">Failed</div>
                            <div className="text-2xl font-bold text-red-700">{scannerFailed}</div>
                        </div>
                    </div>
                </div>

                {/* Audit Log Table */}
                <div className="bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-100 text-gray-600 uppercase text-xs">
                                <tr>
                                    <th className="px-4 py-3">Timestamp</th>
                                    <th className="px-4 py-3">Action</th>
                                    <th className="px-4 py-3">Actor</th>
                                    <th className="px-4 py-3">Target</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3">Details</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {loading ? (
                                    <tr>
                                        <td colSpan={6} className="px-6 py-12 text-center text-sm text-gray-500">
                                            Loading audit entries...
                                        </td>
                                    </tr>
                                ) : records.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-6 py-12 text-center text-sm text-gray-500">
                                            No audit entries found for current filters.
                                        </td>
                                    </tr>
                                ) : (
                                    records.map((record) => (
                                        <tr key={record.id} className="align-top hover:bg-gray-50">
                                            <td className="px-4 py-3 text-gray-700 whitespace-nowrap">
                                                {new Date(record.created_at).toLocaleString('en-IN')}
                                            </td>
                                            <td className="px-4 py-3 font-semibold text-gray-900 whitespace-nowrap">
                                                {record.action}
                                            </td>
                                            <td className="px-4 py-3 text-gray-700">
                                                <div className="font-medium text-gray-900">
                                                    {record.actor_email || '--'}
                                                </div>
                                                <div className="text-xs text-gray-500">{record.actor_id}</div>
                                            </td>
                                            <td className="px-4 py-3 text-gray-700 whitespace-nowrap">
                                                {record.target || '--'}
                                            </td>
                                            <td className="px-4 py-3 text-gray-700 whitespace-nowrap">
                                                {record.status || '--'}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-gray-600 max-w-[380px] break-words">
                                                {record.details ? JSON.stringify(record.details) : '--'}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    <div className="px-4 pb-4">
                        <Pagination page={data.page} pages={data.pages} onPageChange={setPage} />
                    </div>
                </div>
            </div>
        </div>
    );
}
