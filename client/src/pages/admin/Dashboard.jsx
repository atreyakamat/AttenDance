import { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import api from '../../services/api';

export default function AdminDashboard() {
    const { user, logout } = useAuth();
    const [activeTab, setActiveTab] = useState('dashboard');
    const [stats, setStats] = useState(null);
    const [classrooms, setClassrooms] = useState([]);
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [editingSubnet, setEditingSubnet] = useState(null);
    const [subnetValue, setSubnetValue] = useState('');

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
            } else if (activeTab === 'subnets') {
                const response = await api.get('/admin/classrooms');
                setClassrooms(response.data.classrooms);
            } else if (activeTab === 'logs') {
                const response = await api.get('/admin/attendance-logs');
                setLogs(response.data.logs);
            }
        } catch (err) {
            setError('Failed to load data');
        } finally {
            setLoading(false);
        }
    }

    async function handleUpdateSubnet(classroomId) {
        setError('');
        setMessage('');

        try {
            await api.put(`/admin/classrooms/${classroomId}/subnet`, {
                subnetCidr: subnetValue || null
            });
            setMessage('Subnet updated successfully');
            setEditingSubnet(null);
            fetchData();
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to update subnet');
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
                    <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
                        <button
                            className={`btn ${activeTab === 'dashboard' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setActiveTab('dashboard')}
                        >
                            Dashboard
                        </button>
                        <button
                            className={`btn ${activeTab === 'subnets' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setActiveTab('subnets')}
                        >
                            Subnet Mapping
                        </button>
                        <button
                            className={`btn ${activeTab === 'logs' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setActiveTab('logs')}
                        >
                            Attendance Logs
                        </button>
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
                                    <div>
                                        <div style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--danger)' }}>
                                            {stats.today.failedValidations}
                                        </div>
                                        <div className="text-muted">Failed Validations (24h)</div>
                                    </div>
                                </div>
                            </div>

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

                    {/* Subnet Mapping Tab */}
                    {activeTab === 'subnets' && (
                        <div className="card">
                            <h3 style={{ marginBottom: '1rem', fontWeight: '600' }}>Classroom Subnet Mapping</h3>
                            <p className="text-muted mb-lg">
                                Map each classroom to its Wi-Fi subnet for location verification.
                            </p>

                            <div className="table-container">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Classroom</th>
                                            <th>Building</th>
                                            <th>Floor</th>
                                            <th>Subnet (CIDR)</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {classrooms.map((room) => (
                                            <tr key={room.id}>
                                                <td>{room.name}</td>
                                                <td>{room.building || '-'}</td>
                                                <td>{room.floor ?? '-'}</td>
                                                <td>
                                                    {editingSubnet === room.id ? (
                                                        <input
                                                            type="text"
                                                            className="form-input"
                                                            value={subnetValue}
                                                            onChange={(e) => setSubnetValue(e.target.value)}
                                                            placeholder="e.g., 192.168.1.0/24"
                                                            style={{ width: '180px' }}
                                                        />
                                                    ) : (
                                                        <code>{room.subnet_cidr || 'Not configured'}</code>
                                                    )}
                                                </td>
                                                <td>
                                                    {editingSubnet === room.id ? (
                                                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                            <button
                                                                className="btn btn-success"
                                                                onClick={() => handleUpdateSubnet(room.id)}
                                                            >
                                                                Save
                                                            </button>
                                                            <button
                                                                className="btn btn-secondary"
                                                                onClick={() => setEditingSubnet(null)}
                                                            >
                                                                Cancel
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <button
                                                            className="btn btn-secondary"
                                                            onClick={() => {
                                                                setEditingSubnet(room.id);
                                                                setSubnetValue(room.subnet_cidr || '');
                                                            }}
                                                        >
                                                            Edit
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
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
                                            <th>Biometric</th>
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
                                                    <span className={`badge badge-${log.biometric_confirmed ? 'success' : 'warning'}`}>
                                                        {log.biometric_confirmed ? 'Yes' : 'No'}
                                                    </span>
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
