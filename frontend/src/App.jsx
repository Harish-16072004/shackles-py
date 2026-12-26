import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';
import ChatWidget from './components/features/ai-chat/ChatWidget';

// Public Pages
import Home from './pages/Home';
import Events from './pages/Events';
import EventsCategory from './pages/EventsCategory';
import EventDetail from './pages/EventDetail';
import Team from './pages/Team';
import Accommodation from './pages/Accommodation';
import Contact from './pages/Contact';
import Login from './pages/Login';
import Register from './pages/Register';
import OnSpotRegistration from './pages/OnSpotRegistration';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Terms from './pages/Terms';
import NotFound from './pages/NotFound';

// Participant Pages
import Dashboard from './pages/Dashboard';
import TeamDetail from './pages/TeamDetail';
import SubmitAbstract from './pages/SubmitAbstract';

// Staff Pages
import Scanner from './pages/Scanner';
import StaffDashboard from './pages/StaffDashboard';
import NoAssignment from './pages/staff/NoAssignment';
import NoPermission from './pages/staff/NoPermission';

// Admin Pages
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminAccommodations from './pages/admin/AdminAccommodations';
import AdminAuditLogs from './pages/admin/AdminAuditLogs';
import AdminEventRegistrations from './pages/admin/AdminEventRegistrations';
import AdminEvents from './pages/admin/AdminEvents';
import AdminIdCards from './pages/admin/AdminIdCards';
import LiveDashboard from './pages/admin/LiveDashboard';
import AdminMarking from './pages/admin/AdminMarking';
import AdminMessages from './pages/admin/AdminMessages';
import AdminOnSpot from './pages/admin/AdminOnSpot';
import AdminPaperSubmissions from './pages/admin/AdminPaperSubmissions';
import AdminPayments from './pages/admin/AdminPayments';
import AdminStaffManagement from './pages/admin/AdminStaffManagement';
import AdminUsers from './pages/admin/AdminUsers';

export default function App() {
    return (
        <BrowserRouter>
            <AuthProvider>
                <div className="min-h-screen flex flex-col bg-gray-50 text-gray-900 antialiased">
                    <Navbar />
                    <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-8">
                        <Routes>
                            {/* Public Routes */}
                            <Route path="/" element={<Home />} />
                            <Route path="/events" element={<Events />} />
                            <Route
                                path="/events/technical"
                                element={
                                    <EventsCategory
                                        title="TECHNICAL"
                                        category="EVENT"
                                        typeFilter="TECHNICAL"
                                    />
                                }
                            />
                            <Route
                                path="/events/non-technical"
                                element={
                                    <EventsCategory
                                        title="NON-TECHNICAL"
                                        category="EVENT"
                                        typeFilter="NON-TECHNICAL"
                                    />
                                }
                            />
                            <Route
                                path="/events/special"
                                element={
                                    <EventsCategory
                                        title="SPECIAL"
                                        category="EVENT"
                                        typeFilter="SPECIAL"
                                    />
                                }
                            />
                            <Route
                                path="/workshops"
                                element={<EventsCategory title="WORKSHOP" category="WORKSHOP" />}
                            />
                            <Route path="/events/:id" element={<EventDetail />} />
                            <Route path="/team" element={<Team />} />
                            <Route path="/contact" element={<Contact />} />
                            <Route path="/login" element={<Login />} />
                            <Route path="/register" element={<Register />} />
                            <Route path="/onspot-registration" element={<OnSpotRegistration />} />
                            <Route path="/forgot-password" element={<ForgotPassword />} />
                            <Route path="/reset-password" element={<ResetPassword />} />
                            <Route path="/terms" element={<Terms />} />
                            <Route path="/terms-and-conditions" element={<Terms />} />

                            {/* Participant Routes */}
                            <Route
                                path="/accommodation"
                                element={
                                    <ProtectedRoute>
                                        <Accommodation />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/userDashboard"
                                element={
                                    <ProtectedRoute>
                                        <Dashboard />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/dashboard"
                                element={
                                    <ProtectedRoute>
                                        <Dashboard />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/teams/:id"
                                element={
                                    <ProtectedRoute>
                                        <TeamDetail />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/submit-abstract/:teamId"
                                element={
                                    <ProtectedRoute>
                                        <SubmitAbstract />
                                    </ProtectedRoute>
                                }
                            />

                            {/* Staff Routes */}
                            <Route
                                path="/staff/coordinatorDashboard"
                                element={
                                    <ProtectedRoute requireStaff={true}>
                                        <StaffDashboard mode="coordinator" />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/staff/volunteerDashboard"
                                element={
                                    <ProtectedRoute requireStaff={true}>
                                        <StaffDashboard mode="volunteer" />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/staff/no-assignment"
                                element={
                                    <ProtectedRoute>
                                        <NoAssignment />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/staff/no-permission"
                                element={
                                    <ProtectedRoute>
                                        <NoPermission />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/scanner"
                                element={
                                    <ProtectedRoute requireStaff={true}>
                                        <Scanner />
                                    </ProtectedRoute>
                                }
                            />

                            {/* Admin Routes */}
                            <Route
                                path="/admin"
                                element={<Navigate to="/admin/adminDashboard" replace />}
                            />
                            <Route
                                path="/admin/adminDashboard"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminDashboard />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/liveDashboard"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <LiveDashboard />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/accommodations"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminAccommodations />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/audit-logs"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminAuditLogs />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/events"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminEvents />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/event-registrations"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminEventRegistrations />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/event-registrations/:eventId"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminEventRegistrations />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/id-cards"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminIdCards />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/marking"
                                element={
                                    <ProtectedRoute allowedRoles={['ADMIN', 'COORDINATOR']}>
                                        <AdminMarking mode="setup" />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/marking/allocate"
                                element={
                                    <ProtectedRoute allowedRoles={['ADMIN', 'COORDINATOR']}>
                                        <AdminMarking mode="allocate" />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/messages"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminMessages />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/onspot-registration"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminOnSpot />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/paper-submissions"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminPaperSubmissions />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/paper-submissions/:eventId"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminPaperSubmissions />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/payments"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminPayments />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/scanner"
                                element={
                                    <ProtectedRoute requireStaff={true}>
                                        <Scanner />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/scanner/kit"
                                element={
                                    <ProtectedRoute requireStaff={true}>
                                        <Scanner initialMode="kit" />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/staff-management"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminStaffManagement />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/admin/users"
                                element={
                                    <ProtectedRoute requireAdmin={true}>
                                        <AdminUsers />
                                    </ProtectedRoute>
                                }
                            />

                            {/* Fallback */}
                            <Route path="*" element={<NotFound />} />
                        </Routes>
                    </main>
                    <Footer />
                    <ChatWidget />
                </div>
            </AuthProvider>
        </BrowserRouter>
    );
}
