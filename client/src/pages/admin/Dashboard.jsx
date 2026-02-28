import { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../services/api';

export default function AdminDashboard() {
    const { user, logout } = useAuth();
    const [activeTab, setActiveTab] = useState('dashboard');
    const [stats, setStats] = useState(null);
    const [logs, setLogs] = useState([]);
    const [corrections, setCorrections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [processingCorrection, setProcessingCorrection] = useState(null);
    const [adminNotes, setAdminNotes] = useState('');

    useEffect(() => {
        fetchData();
    }, [activeTab]);

    async function fetchData() {
        setLoading(true);
        setError('');

        try {
            if (activeTab === 'dashboard') {
                const response = await api.get('/admin/dashboard');
                setStats(response.data);
            } else if (activeTab === 'logs') {
                const response = await api.get('/admin/attendance-logs');
                setLogs(response.data.logs);
            } else if (activeTab === 'governance') {
                const response = await api.get('/admin/corrections/pending');
                setCorrections(response.data.corrections || []);
            }
        } catch (err) {
            setError('Failed to load data');
        } finally {
            setLoading(false);
        }
    }

    async function handleSync() {
        setError('');
        setMessage('');

        try {
            const response = await api.post('/admin/sync');
            setMessage(response.data.message);
        } catch (err) {
            setError(err.response?.data?.error || 'Sync failed');
        }
    }

    async function handleProcessCorrection(correctionId, decision) {
        setError('');
        setMessage('');

        try {
            await api.put(`/admin/corrections/${correctionId}/process`, {
                decision,
                adminNotes: adminNotes || undefined,
            });
            setMessage(`Correction ${decision} successfully`);
            setProcessingCorrection(null);
            setAdminNotes('');
            fetchData();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to process correction');
        }
    }

    function getConfidenceTierColor(tier) {
        switch (tier) {
            case 'high': return '#22c55e';
            case 'medium': return '#f59e0b';
            case 'low': return '#ef4444';
            case 'minimal': return '#94a3b8';
            default: return '#94a3b8';
        }
    }

    if (loading && activeTab === 'dashboard') {
        return <div className="loading-screen">Loading...</div>;
    }

    return (
        <div className="page-layout">
            <header className="header">
                <div className="header-content">
                    <h1 className="header-title">AttenDance Admin</h1>
                    <div className="header-user">
                        <div className="header-user-info">
                            <div className="header-user-name">{user?.email}</div>
                            <div className="header-user-role">Administrator</div>
                        </div>
                        <button className="btn btn-secondary" onClick={logout}>
                            Logout
                        </button>
                    </div>
                </div>
            </header>

            <main className="main-content">
                <div className="container">
                    {/* Tabs */}
                    <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
                        {['dashboard', 'governance', 'logs'].map((tab) => (
                            <button
                                key={tab}
                                className={`btn ${activeTab === tab ? 'btn-primary' : 'btn-secondary'}`}
                                onClick={() => setActiveTab(tab)}
                            >
                                {tab === 'dashboard' ? 'Dashboard' :
                                 tab === 'governance' ? 'Governance' :
                                 'Attendance Logs'}
                            </button>
                        ))}
                    </div>

                    {error && <div className="alert alert-error">{error}</div>}
                    {message && <div className="alert alert-success">{message}</div>}

                    {/* Dashboard Tab */}
                    {activeTab === 'dashboard' && stats && (
                        <>
                            <div className="stats-grid">
                                <div className="stat-card">
                                    <div className="stat-value">{stats.counts.students}</div>
                                    <div className="stat-label">Total Students</div>
                                </div>
                                <div className="stat-card">
                                    <div className="stat-value">{stats.counts.teachers}</div>
                                    <div className="stat-label">Total Teachers</div>
                                </div>
                                <div className="stat-card">
                                    <div className="stat-value">{stats.counts.classes}</div>
                                    <div className="stat-label">Classes</div>
                                </div>
                                <div className="stat-card">
                                    <div className="stat-value">{stats.counts.subjects}</div>
                                    <div className="stat-label">Subjects</div>
                                </div>
                            </div>

                            <div className="card mb-lg">
                                <h3 style={{ marginBottom: '1rem', fontWeight: '600' }}>Today's Activity</h3>
                                <div className="grid grid-3">
                                    <div>
                                        <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--primary)' }}>
                                            {stats.today.sessions.total || 0}
                                        </div>
                                        <div className="text-muted">Sessions Created</div>
                                    </div>
                                    <div>
                                        <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--success)' }}>
                                            {stats.today.attendanceRecords}
                                        </div>
                                        <div className="text-muted">Attendance Marks</div>
                                    </div>
                                </div>
                            </div>

                            {/* Governance Summary */}
                            {stats.governance && (
                                <div className="card mb-lg">
                                    <h3 style={{ marginBottom: '1rem', fontWeight: '600' }}>Governance Overview</h3>
                                    <div className="grid grid-3">
                                        <div>
                                            <div style={{ fontSize: '1.5rem', fontWeight: '700', color: '#f59e0b' }}>
                                                {stats.governance.pendingCorrections || 0}
                                            </div>
                                            <div className="text-muted">Pending Corrections</div>
                                        </div>
                                        <div>
                                            <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--primary)' }}>
                                                {stats.governance.recentAuditEvents || 0}
                                            </div>
                                            <div className="text-muted">Audit Events (24h)</div>
                                        </div>
                                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                            {stats.governance.confidenceDistribution?.map((d) => (
                                                <div key={d.confidence_tier} style={{ textAlign: 'center' }}>
                                                    <div style={{
                                                        fontSize: '1rem',
                                                        fontWeight: '700',
                                                        color: getConfidenceTierColor(d.confidence_tier)
                                                    }}>
                                                        {d.count}
                                                    </div>
                                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                                                        {d.confidence_tier}
                                                    </div>
                                                </div>
                                            ))}
                                            {!stats.governance.confidenceDistribution?.length && (
                                                <div className="text-muted" style={{ fontSize: '0.875rem' }}>No confidence data yet</div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div className="card">
                                <h3 style={{ marginBottom: '1rem', fontWeight: '600' }}>Data Sync</h3>
                                <p className="text-muted mb-md">
                                    Sync student, class, and timetable data from the MIS.
                                </p>
                                <button className="btn btn-primary" onClick={handleSync}>
                                    Sync Now
                                </button>
                            </div>
                        </>
                    )}

                    {/* Governance Tab */}
                    {activeTab === 'governance' && (
                        <div className="card">
                            <h3 style={{ marginBottom: '1rem', fontWeight: '600' }}>Pending Corrections</h3>
                            <p className="text-muted mb-lg">
                                Review and approve or reject attendance correction requests.
                            </p>

                            {loading ? (
                                <div className="text-center text-muted">Loading corrections...</div>
                            ) : corrections.length === 0 ? (
                                <div className="text-center text-muted" style={{ padding: '2rem' }}>
                                    No pending corrections
                                </div>
                            ) : (
                                <div className="table-container">
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>Date</th>
                                                <th>Student</th>
                                                <th>Change</th>
                                                <th>Reason</th>
                                                <th>Requested By</th>
                                                <th>Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {corrections.map((c) => (
                                                <tr key={c.id}>
                                                    <td>{new Date(c.created_at).toLocaleDateString()}</td>
                                                    <td>{c.student_name || `Student #${c.student_id}`}</td>
                                                    <td>
                                                        <span className="badge badge-warning">{c.old_status}</span>
                                                        {' → '}
                                                        <span className="badge badge-info">{c.new_status}</span>
                                                    </td>
                                                    <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                        {c.reason}
                                                    </td>
                                                    <td>{c.requested_by_email || `User #${c.requested_by}`}</td>
                                                    <td>
                                                        {processingCorrection === c.id ? (
                                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                                                <input
                                                                    type="text"
                                                                    className="form-input"
                                                                    placeholder="Admin notes (optional)"
                                                                    value={adminNotes}
                                                                    onChange={(e) => setAdminNotes(e.target.value)}
                                                                    style={{ fontSize: '0.75rem' }}
                                                                />
                                                                <div style={{ display: 'flex', gap: '0.25rem' }}>
                                                                    <button
                                                                        className="btn btn-success"
                                                                        style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
                                                                        onClick={() => handleProcessCorrection(c.id, 'approved')}
                                                                    >
                                                                        Approve
                                                                    </button>
                                                                    <button
                                                                        className="btn btn-danger"
                                                                        style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
                                                                        onClick={() => handleProcessCorrection(c.id, 'rejected')}
                                                                    >
                                                                        Reject
                                                                    </button>
                                                                    <button
                                                                        className="btn btn-secondary"
                                                                        style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
                                                                        onClick={() => { setProcessingCorrection(null); setAdminNotes(''); }}
                                                                    >
                                                                        Cancel
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <button
                                                                className="btn btn-secondary"
                                                                style={{ fontSize: '0.75rem' }}
                                                                onClick={() => setProcessingCorrection(c.id)}
                                                            >
                                                                Review
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Logs Tab */}
                    {activeTab === 'logs' && (
                        <div className="card">
                            <h3 style={{ marginBottom: '1rem', fontWeight: '600' }}>Attendance Logs</h3>

                            <div className="table-container">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Date/Time</th>
                                            <th>Student</th>
                                            <th>Roll No</th>
                                            <th>Subject</th>
                                            <th>Class</th>
                                            <th>IP Address</th>
                                            <th>Confidence</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {logs.map((log) => (
                                            <tr key={log.id}>
                                                <td>{new Date(log.marked_at).toLocaleString()}</td>
                                                <td>{log.student_name}</td>
                                                <td>{log.roll_number}</td>
                                                <td>{log.subject_name}</td>
                                                <td>{log.class_name}</td>
                                                <td><code>{log.ip_address}</code></td>
                                                <td>
                                                    {log.confidence_tier ? (
                                                        <span
                                                            className={`badge badge-${
                                                                log.confidence_tier === 'high' ? 'success' :
                                                                log.confidence_tier === 'medium' ? 'warning' :
                                                                'error'
                                                            }`}
                                                            title={log.confidence_score ? `Score: ${(log.confidence_score * 100).toFixed(1)}%` : ''}
                                                        >
                                                            {log.confidence_tier}
                                                        </span>
                                                    ) : (
                                                        <span className="badge badge-info">legacy</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                        {logs.length === 0 && (
                                            <tr>
                                                <td colSpan="7" className="text-center text-muted">
                                                    No attendance records found
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}
