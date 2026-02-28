import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../services/api';
import DemoControls from '../../components/DemoControls';

export default function TeacherDashboard() {
    const { user, logout } = useAuth();
    const [classes, setClasses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [activeSession, setActiveSession] = useState(null);
    const [sessionCountdown, setSessionCountdown] = useState(0);
    const [integrityResult, setIntegrityResult] = useState(null);
    const [checkingIntegrity, setCheckingIntegrity] = useState(false);

    const fetchClasses = useCallback(async () => {
        try {
            const response = await api.get('/teacher/today-classes');
            setClasses(response.data.todayClasses);

            // Check for active sessions
            const active = response.data.todayClasses.find(c => c.sessionStatus === 'active');
            if (active?.session) {
                setActiveSession(active);
                const expiresAt = new Date(active.session.expires_at);
                const remaining = Math.max(0, Math.floor((expiresAt - new Date()) / 1000));
                setSessionCountdown(remaining);
            } else {
                setActiveSession(null);
                setSessionCountdown(0);
            }

            setError('');
        } catch (err) {
            setError('Failed to load classes');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchClasses();
        const interval = setInterval(fetchClasses, 5000);
        return () => clearInterval(interval);
    }, [fetchClasses]);

    // Countdown timer
    useEffect(() => {
        if (sessionCountdown <= 0) return;

        const timer = setInterval(() => {
            setSessionCountdown(prev => {
                if (prev <= 1) {
                    fetchClasses();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(timer);
    }, [sessionCountdown, fetchClasses]);

    async function handleStartSession(timetableEntryId) {
        setError('');

        try {
            const response = await api.post('/teacher/start-session', {
                timetableEntryId
            });

            fetchClasses();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to start session');
        }
    }

    async function handleCheckIntegrity(sessionId) {
        setCheckingIntegrity(true);
        setIntegrityResult(null);
        setError('');

        try {
            const response = await api.get(`/admin/corrections/session/${sessionId}/integrity`);
            setIntegrityResult(response.data);
        } catch (err) {
            // Try correction route as teacher
            try {
                const response = await api.get(`/corrections/session/${sessionId}/integrity`);
                setIntegrityResult(response.data);
            } catch (err2) {
                setError('Unable to verify session integrity');
            }
        } finally {
            setCheckingIntegrity(false);
        }
    }

    function formatTime(timeStr) {
        const [hours, minutes] = timeStr.split(':');
        const hour = parseInt(hours);
        const ampm = hour >= 12 ? 'PM' : 'AM';
        const hour12 = hour % 12 || 12;
        return `${hour12}:${minutes} ${ampm}`;
    }

    const getDayName = () => {
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        return days[new Date().getDay()];
    };

    if (loading) {
        return <div className="loading-screen">Loading...</div>;
    }

    return (
        <div className="page-layout">
            <header className="header">
                <div className="header-content">
                    <h1 className="header-title">AttenDance</h1>
                    <div className="header-user">
                        <div className="header-user-info">
                            <div className="header-user-name">{user?.name || user?.email}</div>
                            <div className="header-user-role">Teacher</div>
                        </div>
                        <button className="btn btn-secondary" onClick={logout}>
                            Logout
                        </button>
                    </div>
                </div>
            </header>

            <main className="main-content">
                <div className="container">
                    {/* Demo Controls - visible when demo mode is enabled */}
                    <DemoControls />

                    {error && <div className="alert alert-error">{error}</div>}
                    {message && <div className="alert alert-success">{message}</div>}

                    {/* Integrity Result */}
                    {integrityResult && (
                        <div className={`alert alert-${integrityResult.valid ? 'success' : 'error'}`}
                             style={{ marginBottom: '1rem', cursor: 'pointer' }}
                             onClick={() => setIntegrityResult(null)}
                        >
                            {integrityResult.valid
                                ? `✓ Session integrity verified — ${integrityResult.recordCount} records, hash chain intact`
                                : `✗ Integrity check failed — ${integrityResult.errors?.length || 0} issue(s) detected`
                            }
                            <span className="text-muted" style={{ fontSize: '0.75rem', display: 'block' }}>
                                Click to dismiss
                            </span>
                        </div>
                    )}

                    {/* Active Session Display */}
                    {activeSession && sessionCountdown > 0 && (
                        <div className="session-active">
                            <div style={{ textAlign: 'center', marginBottom: '0.5rem' }}>
                                <span className="badge badge-success">SESSION ACTIVE</span>
                            </div>
                            <div className="session-timer">{sessionCountdown}s</div>
                            <div className="session-label">
                                {activeSession.subject_name} • {activeSession.class_name}
                            </div>
                            <p style={{ textAlign: 'center', marginTop: '1rem', color: 'var(--text-secondary)' }}>
                                Students can now mark their attendance
                            </p>
                            {activeSession.session?.attendanceCount > 0 && (
                                <p style={{ textAlign: 'center', marginTop: '0.5rem', fontWeight: '500' }}>
                                    {activeSession.session.attendanceCount} student(s) marked
                                </p>
                            )}
                        </div>
                    )}

                    <h2 style={{ marginBottom: '1rem', fontWeight: '600' }}>
                        Today's Classes ({getDayName()})
                    </h2>

                    {classes.length === 0 ? (
                        <div className="card text-center text-muted">
                            No classes scheduled for today.
                        </div>
                    ) : (
                        <div className="grid grid-2">
                            {classes.map((classItem) => (
                                <div key={classItem.id} className="card class-card">
                                    <div className="class-info">
                                        <div className="class-subject">{classItem.subject_name}</div>
                                        <div className="class-details">
                                            {classItem.class_name} • {classItem.classroom_name}
                                        </div>
                                        <div className="class-time">
                                            🕐 {formatTime(classItem.start_time)} - {formatTime(classItem.end_time)}
                                        </div>
                                    </div>

                                    <div style={{ marginTop: '1rem' }}>
                                        {classItem.sessionStatus === 'not_started' && (
                                            <button
                                                className="btn btn-primary btn-full"
                                                onClick={() => handleStartSession(classItem.id)}
                                            >
                                                Start Attendance Session
                                            </button>
                                        )}

                                        {classItem.sessionStatus === 'active' && (
                                            <div className="flex flex-between" style={{ alignItems: 'center' }}>
                                                <span className="badge badge-success">Session Active</span>
                                                <span>{classItem.session?.attendanceCount || 0} marked</span>
                                            </div>
                                        )}

                                        {classItem.sessionStatus === 'closed' && (
                                            <div>
                                                <div className="flex flex-between" style={{ alignItems: 'center', marginBottom: '0.5rem' }}>
                                                    <span className="badge badge-info">Completed</span>
                                                    <span>{classItem.session?.attendanceCount || 0} marked</span>
                                                </div>
                                                {classItem.session?.id && (
                                                    <button
                                                        className="btn btn-secondary btn-full"
                                                        style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}
                                                        onClick={() => handleCheckIntegrity(classItem.session.id)}
                                                        disabled={checkingIntegrity}
                                                    >
                                                        {checkingIntegrity ? 'Checking...' : 'Verify Integrity'}
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
