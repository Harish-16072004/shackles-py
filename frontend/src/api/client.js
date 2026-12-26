export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

const NO_REFRESH_PATHS = new Set([
    '/auth/login',
    '/auth/register',
    '/auth/refresh',
    '/auth/logout',
    '/auth/forgot-password',
    '/auth/reset-password',
]);

let refreshPromise = null;

async function refreshSession() {
    if (!refreshPromise) {
        refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'X-Requested-With': 'fetch' },
        })
            .then((res) => res.ok)
            .catch(() => false)
            .finally(() => {
                refreshPromise = null;
            });
    }
    return refreshPromise;
}

export async function fetchAuthBlob(path, _retried = false) {
    const response = await fetch(`${API_BASE}${path}`, {
        credentials: 'include',
        headers: { 'X-Requested-With': 'fetch' },
    });
    if (response.status === 401 && !_retried && (await refreshSession())) {
        return fetchAuthBlob(path, true);
    }
    if (!response.ok) {
        throw new Error(`Failed to fetch file (${response.status})`);
    }
    return response.blob();
}

export async function apiRequest(
    path,
    { method = 'GET', body, isFormData = false, _retried = false } = {}
) {
    const headers = { 'X-Requested-With': 'fetch' };

    if (!isFormData && body !== undefined) {
        headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(`${API_BASE}${path}`, {
        method,
        credentials: 'include',
        headers,
        body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (response.status === 401 && !_retried && !NO_REFRESH_PATHS.has(path.split('?')[0])) {
        const refreshed = await refreshSession();
        if (refreshed) {
            return apiRequest(path, { method, body, isFormData, _retried: true });
        }
    }

    if (response.status === 204) return null;

    const contentType = response.headers.get('content-type') || '';
    if (
        contentType.includes('text/csv') ||
        contentType.includes('application/pdf') ||
        contentType.includes('application/zip')
    ) {
        if (!response.ok) throw new Error(`Export failed (${response.status})`);
        return response.blob();
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const err = new Error(data.error || data.detail || 'Request failed');
        err.code = data.code || `HTTP_${response.status}`;
        err.details = data.details || null;
        err.status = response.status;
        throw err;
    }
    return data;
}

export const api = {
    // Health
    health: () => apiRequest('/health'),

    // Auth (/api/auth)
    register: (payload) => apiRequest('/auth/register', { method: 'POST', body: payload }),
    login: (payload) => apiRequest('/auth/login', { method: 'POST', body: payload }),
    refresh: () => apiRequest('/auth/refresh', { method: 'POST' }),
    logout: (allDevices = false) =>
        apiRequest(`/auth/logout${allDevices ? '?all_devices=true' : ''}`, { method: 'POST' }),
    forgotPassword: (email) => apiRequest('/auth/forgot-password', { method: 'POST', body: email }),
    resetPassword: (payload) => apiRequest('/auth/reset-password', { method: 'POST', body: payload }),

    // User Profile (/api/users/me)
    getMe: () => apiRequest('/users/me'),
    getMyQrBlob: () => fetchAuthBlob('/users/me/qr.png'),
    updateMe: (payload) => apiRequest('/users/me', { method: 'PATCH', body: payload }),
    changePassword: (payload) =>
        apiRequest('/users/me/change-password', { method: 'POST', body: payload }),

    // Public Events (/api/events)
    listEvents: (params = {}) => {
        const qs = new URLSearchParams(
            Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
        ).toString();
        return apiRequest(`/events${qs ? `?${qs}` : ''}`);
    },
    getEvent: (eventId) => apiRequest(`/events/${eventId}`),

    // Individual Event Registrations (/api/events/{id}/register & /api/registrations/me)
    registerForEvent: (eventId) =>
        apiRequest(`/events/${eventId}/register`, { method: 'POST' }),
    listMyRegistrations: () => apiRequest('/registrations/me'),

    // Payments (/api/payments)
    uploadPaymentProof: (file, transactionId) => {
        const formData = new FormData();
        formData.append('file', file);
        if (transactionId) {
            formData.append('transaction_id', transactionId);
        }
        return apiRequest('/payments/upload-proof', {
            method: 'POST',
            body: formData,
            isFormData: true,
        });
    },
    submitPayment: (payload) => apiRequest('/payments', { method: 'POST', body: payload }),
    getMyPayment: () => apiRequest('/payments/me'),

    // Teams (/api/teams)
    listMyTeams: () => apiRequest('/teams/me'),
    getTeam: (teamId) => apiRequest(`/teams/${teamId}`),
    createTeam: (payload) => apiRequest('/teams', { method: 'POST', body: payload }),
    joinTeam: (payload) => apiRequest('/teams/join', { method: 'POST', body: payload }),
    joinTeamByInvite: (payload) =>
        apiRequest('/teams/join-by-invite', { method: 'POST', body: payload }),
    lockTeam: (teamId) => apiRequest(`/teams/${teamId}/lock`, { method: 'POST' }),
    sendTeamInvites: (teamId, emails) =>
        apiRequest(`/teams/${teamId}/invites`, { method: 'POST', body: { emails } }),
    listTeamInvites: (teamId) => apiRequest(`/teams/${teamId}/invites`),
    removeTeamMember: (teamId, memberUserId) =>
        apiRequest(`/teams/${teamId}/members/${memberUserId}`, { method: 'DELETE' }),

    // Paper Submissions (/api/teams/{id}/paper)
    getTeamPaper: (teamId) => apiRequest(`/teams/${teamId}/paper`),
    uploadAbstractFile: (teamId, file) => {
        const formData = new FormData();
        formData.append('file', file);
        return apiRequest(`/teams/${teamId}/paper/abstract/upload`, {
            method: 'POST',
            body: formData,
            isFormData: true,
        });
    },
    uploadPresentationFile: (teamId, file) => {
        const formData = new FormData();
        formData.append('file', file);
        return apiRequest(`/teams/${teamId}/paper/presentation/upload`, {
            method: 'POST',
            body: formData,
            isFormData: true,
        });
    },
    uploadAbstract: (teamId, abstract_url) =>
        apiRequest(`/teams/${teamId}/paper/abstract`, { method: 'POST', body: { abstract_url } }),
    uploadPresentation: (teamId, presentation_url) =>
        apiRequest(`/teams/${teamId}/paper/presentation`, {
            method: 'POST',
            body: { presentation_url },
        }),

    // Accommodation (/api/accommodation)
    getMyAccommodation: () => apiRequest('/accommodation/me'),
    requestAccommodation: (days) =>
        apiRequest('/accommodation', { method: 'POST', body: { days } }),
    cancelAccommodation: () => apiRequest('/accommodation/me', { method: 'DELETE' }),

    // Contact (/api/contact)
    submitContact: (payload) => apiRequest('/contact', { method: 'POST', body: payload }),

    // Staff Scanner (/api/scanner)
    decodeQr: (qr_data) => apiRequest('/scanner/decode', { method: 'POST', body: { qr_data } }),
    markAttendance: (payload) =>
        apiRequest('/scanner/attendance', { method: 'POST', body: payload }),
    issueKit: (payload) => apiRequest('/scanner/kit', { method: 'POST', body: payload }),
    getScanHistory: (station_id, limit = 20) =>
        apiRequest(`/scanner/history?station_id=${encodeURIComponent(station_id)}&limit=${limit}`),
    createOnSpotProfile: (userId, payload) =>
        apiRequest(`/scanner/on-spot/${userId}`, { method: 'POST', body: payload }),

    // Staff self-service (/api/staff)
    getMyStaffAssignments: () => apiRequest('/staff/assignments'),

    // Admin (/api/admin)
    getDashboardStats: () => apiRequest('/admin/dashboard/stats'),
    getLiveDashboard: () => apiRequest('/admin/dashboard/live'),
    listAdminUsers: (params = {}) => {
        const qs = new URLSearchParams(
            Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
        ).toString();
        return apiRequest(`/admin/users${qs ? `?${qs}` : ''}`);
    },
    updateUserRole: (userId, role) =>
        apiRequest(`/admin/users/${userId}/role`, { method: 'PATCH', body: { role } }),
    deleteUser: (userId) => apiRequest(`/admin/users/${userId}`, { method: 'DELETE' }),
    listAuditLogs: (params = {}) => {
        const qs = new URLSearchParams(
            Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
        ).toString();
        return apiRequest(`/admin/audit-logs${qs ? `?${qs}` : ''}`);
    },
    listAdminPayments: (status = '', captureSource = '') => {
        const qs = new URLSearchParams();
        if (status) qs.set('status', status);
        if (captureSource) qs.set('capture_source', captureSource);
        const s = qs.toString();
        return apiRequest(`/admin/payments${s ? `?${s}` : ''}`);
    },
    getPaymentsSummary: () => apiRequest('/admin/payments/summary'),
    getIdCardCounts: () => apiRequest('/admin/id-cards/counts'),
    verifyPayment: (userId, payload) =>
        apiRequest(`/admin/payments/${userId}/verify`, { method: 'POST', body: payload }),
    regenerateQr: (userId) =>
        apiRequest(`/admin/payments/${userId}/regenerate-qr`, { method: 'POST' }),
    createEvent: (payload) => apiRequest('/admin/events', { method: 'POST', body: payload }),
    updateEvent: (eventId, payload) =>
        apiRequest(`/admin/events/${eventId}`, { method: 'PATCH', body: payload }),
    archiveEvent: (eventId) =>
        apiRequest(`/admin/events/${eventId}/archive`, { method: 'POST' }),
    restoreEvent: (eventId) =>
        apiRequest(`/admin/events/${eventId}/restore`, { method: 'POST' }),
    listEventRegistrations: (eventId) =>
        apiRequest(`/admin/events/${eventId}/registrations`),
    listEventPapers: (eventId) => apiRequest(`/admin/events/${eventId}/papers`),
    setPaperSelection: (teamId, payload) =>
        apiRequest(`/admin/papers/${teamId}/selection`, { method: 'POST', body: payload }),
    publishPaperResults: (eventId) =>
        apiRequest(`/admin/events/${eventId}/papers/publish`, { method: 'POST' }),
    upsertRubric: (eventId, payload) =>
        apiRequest(`/admin/events/${eventId}/rubric`, { method: 'PUT', body: payload }),
    getRubric: (eventId) => apiRequest(`/admin/events/${eventId}/rubric`),
    upsertScore: (eventId, payload) =>
        apiRequest(`/admin/events/${eventId}/scores`, { method: 'PUT', body: payload }),
    createCriteria: (eventId, payload) =>
        apiRequest(`/admin/events/${eventId}/criteria`, { method: 'POST', body: payload }),
    getCriteria: (eventId) => apiRequest(`/admin/events/${eventId}/criteria`),
    submitJudgeMarks: (eventId, payload) =>
        apiRequest(`/admin/events/${eventId}/marks`, { method: 'POST', body: payload }),
    getLeaderboard: (eventId) => apiRequest(`/admin/events/${eventId}/leaderboard`),
    createStaff: (payload) => apiRequest('/admin/staff', { method: 'POST', body: payload }),
    listAdminTeams: (eventId, status) => {
        let qs = `event_id=${eventId}`;
        if (status) qs += `&status=${status}`;
        return apiRequest(`/admin/teams?${qs}`);
    },
    adminLockTeam: (teamId) => apiRequest(`/admin/teams/${teamId}/lock`, { method: 'POST' }),
    adminUnlockTeam: (teamId) => apiRequest(`/admin/teams/${teamId}/unlock`, { method: 'POST' }),
    deleteEventRegistration: (eventId, registrationId) =>
        apiRequest(`/admin/events/${eventId}/registrations/${registrationId}`, { method: 'DELETE' }),
    changeTeamLeader: (teamId, new_leader_user_id) =>
        apiRequest(`/admin/teams/${teamId}/change-leader`, { method: 'POST', body: { new_leader_user_id } }),
    adminRemoveTeamMember: (teamId, userId) =>
        apiRequest(`/admin/teams/${teamId}/members/${userId}`, { method: 'DELETE' }),
    deleteTeam: (teamId) => apiRequest(`/admin/teams/${teamId}`, { method: 'DELETE' }),
    setAbstractDeadline: (eventId, deadline_iso) =>
        apiRequest(`/admin/events/${eventId}/papers/abstract-deadline`, {
            method: 'PATCH',
            body: { deadline: deadline_iso },
        }),
    setPresentationDeadline: (eventId, deadline_iso) =>
        apiRequest(`/admin/events/${eventId}/papers/presentation-deadline`, {
            method: 'PATCH',
            body: { deadline: deadline_iso },
        }),
    listEventStaff: (eventId) => apiRequest(`/admin/events/${eventId}/staff`),
    assignEventStaff: (eventId, userId, staffRole = 'COORDINATOR') =>
        apiRequest(`/admin/events/${eventId}/staff`, {
            method: 'POST',
            body: { user_id: userId, staff_role: staffRole },
        }),
    removeEventStaff: (eventId, userId) =>
        apiRequest(`/admin/events/${eventId}/staff/${userId}`, { method: 'DELETE' }),
    bulkRegisterTeam: (payload) =>
        apiRequest('/admin/teams/bulk-register', { method: 'POST', body: payload }),
    exportPaymentsCsv: (status = '') => {
        const qs = status ? `?status=${encodeURIComponent(status)}` : '';
        return apiRequest(`/admin/exports/payments${qs}`);
    },
    exportRegistrationsCsv: (eventId) =>
        apiRequest(`/admin/exports/registrations${eventId ? `?event_id=${encodeURIComponent(eventId)}` : ''}`),
    exportAccommodationsCsv: (gender = 'MALE') =>
        apiRequest(`/admin/exports/accommodations?gender=${encodeURIComponent(gender)}`),
    exportAttendanceCsv: (eventId) =>
        apiRequest(`/admin/exports/attendance${eventId ? `?event_id=${encodeURIComponent(eventId)}` : ''}`),
    exportAuditCsv: () => apiRequest('/admin/exports/audit'),
    exportEventsCsv: () => apiRequest('/admin/exports/events'),
    exportEventsTemplate: () => apiRequest('/admin/exports/templates/events'),
    exportRegistrationsTemplate: () => apiRequest('/admin/exports/templates/registrations'),
    importEventsCsv: (file, dryRun = false) => {
        const formData = new FormData();
        formData.append('file', file);
        return apiRequest(`/admin/exports/events/import?dry_run=${dryRun ? 'true' : 'false'}`, {
            method: 'POST',
            body: formData,
            isFormData: true,
        });
    },
    importRegistrationsCsv: (file, dryRun = false) => {
        const formData = new FormData();
        formData.append('file', file);
        return apiRequest(`/admin/exports/registrations/import?dry_run=${dryRun ? 'true' : 'false'}`, {
            method: 'POST',
            body: formData,
            isFormData: true,
        });
    },
    downloadAbstractsZip: (eventId) => apiRequest(`/admin/exports/abstracts/${eventId}`),
    exportIdCardsPdf: (regType = 'ALL') => apiRequest(`/admin/id-cards/${regType}`),
    listAdminMessages: () => apiRequest('/admin/messages'),
    deleteAdminMessage: (id) => apiRequest(`/admin/messages/${id}`, { method: 'DELETE' }),
    listAdminAccommodations: () => apiRequest('/admin/accommodations'),
    listOnSpotProfiles: () => apiRequest('/admin/on-spot-profiles'),
};
