import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../services/api';
import DemoControls from '../../components/DemoControls';

export default function StudentDashboard() {
    const { user, logout } = useAuth();
    const [dashboard, setDashboard] = useState(null);
    const [analytics, setAnalytics] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [marking, setMarking] = useState(false);
    const [message, setMessage] = useState('');
    const [showAnalytics, setShowAnalytics] = useState(false);
    const [lastConfidence, setLastConfidence] = useState(null);

    const fetchDashboard = useCallback(async () => {
        try {
            const response = await api.get('/student/dashboard');
            setDashboard(response.data);
            setError('');
        } catch (err) {
            setError('Failed to load dashboard');
        } finally {
            setLoading(false);
        }
    }, []);

    const fetchAnalytics = useCallback(async () => {
        try {
            const response = await api.get('/student/analytics');
            setAnalytics(response.data);
        } catch (err) {
            console.error('Failed to load analytics');
        }
    }, []);

    useEffect(() => {
        fetchDashboard();
        fetchAnalytics();

        // Poll for active sessions every 5 seconds
        const interval = setInterval(fetchDashboard, 5000);
        return () => clearInterval(interval);
    }, [fetchDashboard, fetchAnalytics]);

    async function handleMarkAttendance() {
        if (!dashboard?.activeSession) return;

        setMarking(true);
        setMessage('');
        setError('');

        try {
            // Step 1: Request one-time token
            const tokenResponse = await api.post('/student/request-token', {
                sessionId: dashboard.activeSession.id
            });

            // Step 2: Mark attendance with the token
            const attendanceResponse = await api.post('/student/mark-attendance', {
                token: tokenResponse.data.token,
                biometricConfirmed: true
            });

            setMessage(attendanceResponse.data.message);

            // Capture confidence data if returned
            if (attendanceResponse.data.confidence) {
                setLastConfidence(attendanceResponse.data.confidence);
                // Auto-clear confidence display after 15 seconds
                setTimeout(() => setLastConfidence(null), 15000);
            }

            fetchDashboard();
            fetchAnalytics();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to mark attendance');
        } finally {
            setMarking(false);
        }
    }

    function getRiskColor(riskLevel) {
        switch (riskLevel) {
            case 'critical': return '#ef4444';
            case 'high': return '#f59e0b';
            case 'medium': return '#eab308';
            default: return '#22c55e';
        }
    }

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
                            <div className="header-user-role">{user?.class_name || 'Student'}</div>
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

                    {/* Confidence Score Display */}
                    {lastConfidence && (
                        <div className="card mb-lg" style={{
                            border: '1px solid var(--border-color)',
                            background: 'linear-gradient(135deg, rgba(34,197,94,0.05) 0%, rgba(59,130,246,0.05) 100%)',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <div>
                                    <h4 style={{ fontWeight: '600', marginBottom: '0.25rem' }}>Attendance Recorded</h4>
                                    <p className="text-muted" style={{ fontSize: '0.875rem' }}>Confidence assessment</p>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    <div style={{
                                        fontSize: '1.75rem',
                                        fontWeight: '700',
                                        color: lastConfidence.tier === 'high' ? '#22c55e' :
                                               lastConfidence.tier === 'medium' ? '#f59e0b' : '#ef4444'
                                    }}>
                                        {(lastConfidence.score * 100).toFixed(0)}%
                                    </div>
                                    <span className={`badge badge-${
                                        lastConfidence.tier === 'high' ? 'success' :
                                        lastConfidence.tier === 'medium' ? 'warning' : 'error'
                                    }`} style={{ textTransform: 'capitalize' }}>
                                        {lastConfidence.tier} confidence
                                    </span>
                                </div>
                            </div>
                            {lastConfidence.breakdown && (
                                <div style={{
                                    display: 'grid',
                                    gridTemplateColumns: '1fr 1fr',
                                    gap: '1rem',
                                    marginTop: '1rem',
                                    paddingTop: '1rem',
                                    borderTop: '1px solid var(--border-color)',
                                }}>
                                    <div style={{ textAlign: 'center' }}>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Timing</div>
                                        <div style={{ fontWeight: '600' }}>{((lastConfidence.breakdown.timing?.score ?? lastConfidence.breakdown.timing) * 100).toFixed(0)}%</div>
                                    </div>
                                    <div style={{ textAlign: 'center' }}>
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Session</div>
                                        <div style={{ fontWeight: '600' }}>{((lastConfidence.breakdown.session?.score ?? lastConfidence.breakdown.session) * 100).toFixed(0)}%</div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Alerts from analytics */}
                    {analytics?.alerts?.length > 0 && (
                        <div style={{ marginBottom: '1.5rem' }}>
                            {analytics.alerts.slice(0, 2).map((alert, idx) => (
                                <div
                                    key={idx}
                                    className={`alert alert-${alert.type === 'critical' ? 'error' : 'warning'}`}
                                    style={{ marginBottom: '0.5rem' }}
                                >
                                    {alert.message}
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Active Session Alert */}
                    {dashboard?.activeSession && (
                        <div className="session-active">
                            <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
                                <span className="badge badge-success">LIVE SESSION</span>
                            </div>
                            <h2 style={{ textAlign: 'center', marginBottom: '0.5rem' }}>
                                {dashboard.activeSession.subjectName}
                            </h2>
                            <p style={{ textAlign: 'center', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                                Attendance session is active. Mark your attendance now!
                            </p>
                            <div style={{ display: 'flex', justifyContent: 'center' }}>
                                <button
                                    className="btn btn-success btn-lg"
                                    onClick={handleMarkAttendance}
                                    disabled={marking}
                                >
                                    {marking ? 'Marking...' : 'Mark Attendance'}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Student Info with Overall Stats */}
                    <div className="card mb-lg">
                        <div className="flex flex-between" style={{ alignItems: 'flex-start' }}>
                            <div>
                                <h2 style={{ fontSize: '1.25rem', fontWeight: '600' }}>
                                    {dashboard?.student?.name}
                                </h2>
                                <p className="text-muted">
                                    {dashboard?.student?.rollNumber} • {dashboard?.student?.className}
                                </p>
                            </div>
                            {analytics?.overall && (
                                <div style={{ textAlign: 'right' }}>
                                    <div style={{
                                        fontSize: '2rem',
                                        fontWeight: '700',
                                        color: analytics.overall.percentage >= 75 ? 'var(--success)' : 'var(--danger)'
                                    }}>
                                        {analytics.overall.percentage}%
                                    </div>
                                    <div className="text-muted" style={{ fontSize: '0.875rem' }}>
                                        Overall Attendance
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Toggle Analytics View */}
                    <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '1rem'
                    }}>
                        <h3 style={{ fontWeight: '600' }}>Your Subjects</h3>
                        <button
                            className="btn btn-secondary"
                            onClick={() => setShowAnalytics(!showAnalytics)}
                            style={{ fontSize: '0.875rem' }}
                        >
                            {showAnalytics ? 'Simple View' : 'Show Predictions'}
                        </button>
                    </div>

                    {/* Subjects Grid with Analytics */}
                    <div className="grid grid-3">
                        {(analytics?.subjects || dashboard?.subjects)?.map((subject) => (
                            <div
                                key={subject.id}
                                className={`card subject-card ${subject.status === 'safe' ? 'safe' : 'danger'}`}
                                style={{
                                    borderLeft: showAnalytics ? `4px solid ${getRiskColor(subject.riskLevel)}` : undefined
                                }}
                            >
                                <div className="subject-name">{subject.name}</div>
                                <div className="subject-code">{subject.code}</div>

                                <div className="attendance-stats">
                                    <div className={`attendance-percentage ${subject.status === 'safe' ? 'safe' : 'danger'}`}>
                                        {subject.current?.percentage ?? subject.percentage}%
                                    </div>
                                    <div className="attendance-details">
                                        <div>{subject.current?.attended ?? subject.attended} / {subject.current?.total ?? subject.total} classes</div>
                                        <div className={`badge badge-${subject.status === 'safe' ? 'success' : 'error'}`}>
                                            {subject.status === 'safe' ? 'Safe' : 'At Risk'}
                                        </div>
                                    </div>
                                </div>

                                {/* Predictive Analytics */}
                                {showAnalytics && subject.remaining !== undefined && (
                                    <div style={{
                                        marginTop: '1rem',
                                        paddingTop: '1rem',
                                        borderTop: '1px solid var(--border-color)'
                                    }}>
                                        <div style={{
                                            display: 'grid',
                                            gridTemplateColumns: '1fr 1fr',
                                            gap: '0.5rem',
                                            fontSize: '0.875rem'
                                        }}>
                                            <div>
                                                <div className="text-muted">Remaining</div>
                                                <div style={{ fontWeight: '600' }}>{subject.remaining} classes</div>
                                            </div>
                                            <div>
                                                <div className="text-muted">Can Miss</div>
                                                <div style={{
                                                    fontWeight: '600',
                                                    color: subject.canMiss === 0 ? 'var(--danger)' : 'inherit'
                                                }}>
                                                    {subject.canMiss} classes
                                                </div>
                                            </div>
                                            <div>
                                                <div className="text-muted">Projected (Best)</div>
                                                <div style={{ fontWeight: '600', color: 'var(--success)' }}>
                                                    {subject.projectedBest}%
                                                </div>
                                            </div>
                                            <div>
                                                <div className="text-muted">Projected (Worst)</div>
                                                <div style={{
                                                    fontWeight: '600',
                                                    color: subject.projectedWorst < 75 ? 'var(--danger)' : 'var(--warning)'
                                                }}>
                                                    {subject.projectedWorst}%
                                                </div>
                                            </div>
                                        </div>
                                        {subject.mustAttendNext && (
                                            <div style={{
                                                marginTop: '0.75rem',
                                                padding: '0.5rem',
                                                background: 'rgba(239, 68, 68, 0.1)',
                                                borderRadius: '4px',
                                                color: 'var(--danger)',
                                                fontSize: '0.75rem',
                                                fontWeight: '500',
                                                textAlign: 'center'
                                            }}>
                                                ⚠️ Must attend next class
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>

                    {(analytics?.subjects || dashboard?.subjects)?.length === 0 && (
                        <div className="card text-center text-muted">
                            No subjects found. Contact your administrator.
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
