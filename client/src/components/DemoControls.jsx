import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import './DemoControls.css';

/**
 * Demo Controls Panel
 * 
 * Allows users to switch between simulated subnet contexts for demonstration.
 * This is visible to all logged-in users when demo mode is enabled.
 */
export default function DemoControls({ onProfileChange }) {
    const [demoStatus, setDemoStatus] = useState(null);
    const [loading, setLoading] = useState(true);
    const [switching, setSwitching] = useState(false);
    const [error, setError] = useState('');
    const [showWorkflow, setShowWorkflow] = useState(false);
    const [workflow, setWorkflow] = useState(null);

    const fetchDemoStatus = useCallback(async () => {
        try {
            const response = await api.get('/demo/status');
            setDemoStatus(response.data);
            setError('');
        } catch (err) {
            console.error('Failed to fetch demo status:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    const fetchWorkflow = useCallback(async () => {
        try {
            const response = await api.get('/demo/workflow');
            setWorkflow(response.data);
        } catch (err) {
            console.error('Failed to fetch workflow:', err);
        }
    }, []);

    useEffect(() => {
        fetchDemoStatus();
        fetchWorkflow();
    }, [fetchDemoStatus, fetchWorkflow]);

    async function handleProfileSwitch(profileName) {
        setSwitching(true);
        setError('');

        try {
            const response = await api.post('/demo/set-profile', { profileName });
            setDemoStatus(prev => ({
                ...prev,
                activeProfile: response.data.profile,
            }));
            if (onProfileChange) {
                onProfileChange(response.data.profile);
            }
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to switch profile');
        } finally {
            setSwitching(false);
        }
    }

    async function handleClearProfile() {
        setSwitching(true);
        try {
            await api.post('/demo/clear-profile');
            setDemoStatus(prev => ({
                ...prev,
                activeProfile: null,
            }));
            if (onProfileChange) {
                onProfileChange(null);
            }
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to clear profile');
        } finally {
            setSwitching(false);
        }
    }

    if (loading) {
        return null;
    }

    if (!demoStatus?.enabled) {
        return null;
    }

    const validProfiles = demoStatus.profiles?.filter(p => p.is_valid_classroom) || [];
    const invalidProfiles = demoStatus.profiles?.filter(p => !p.is_valid_classroom) || [];

    return (
        <div className="demo-controls">
            <div className="demo-header">
                <span className="demo-badge">🎭 DEMO MODE</span>
                <button
                    className="demo-help-btn"
                    onClick={() => setShowWorkflow(!showWorkflow)}
                >
                    {showWorkflow ? 'Hide Guide' : 'Show Guide'}
                </button>
            </div>

            {error && <div className="demo-error">{error}</div>}

            <div className="demo-context">
                <div className="demo-context-label">Current Location:</div>
                <div className="demo-context-value">
                    {demoStatus.activeProfile ? (
                        <>
                            <span className="demo-icon">{demoStatus.activeProfile.icon}</span>
                            <span>{demoStatus.activeProfile.displayName}</span>
                            <span className={`demo-validity ${demoStatus.activeProfile.isValidClassroom ? 'valid' : 'invalid'}`}>
                                {demoStatus.activeProfile.isValidClassroom ? '✓ Valid for attendance' : '✗ Invalid'}
                            </span>
                        </>
                    ) : (
                        <span className="demo-no-context">No context selected (using real IP)</span>
                    )}
                </div>
            </div>

            <div className="demo-profiles">
                <div className="demo-profile-group">
                    <div className="demo-group-label">Valid Classrooms</div>
                    <div className="demo-profile-buttons">
                        {validProfiles.map(profile => (
                            <button
                                key={profile.name}
                                className={`demo-profile-btn valid ${demoStatus.activeProfile?.name === profile.name ? 'active' : ''}`}
                                onClick={() => handleProfileSwitch(profile.name)}
                                disabled={switching}
                            >
                                <span className="demo-icon">{profile.icon}</span>
                                <span className="demo-profile-name">{profile.display_name}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <div className="demo-profile-group">
                    <div className="demo-group-label">Invalid Locations (will be denied)</div>
                    <div className="demo-profile-buttons">
                        {invalidProfiles.map(profile => (
                            <button
                                key={profile.name}
                                className={`demo-profile-btn invalid ${demoStatus.activeProfile?.name === profile.name ? 'active' : ''}`}
                                onClick={() => handleProfileSwitch(profile.name)}
                                disabled={switching}
                            >
                                <span className="demo-icon">{profile.icon}</span>
                                <span className="demo-profile-name">{profile.display_name}</span>
                            </button>
                        ))}
                    </div>
                </div>

                {demoStatus.activeProfile && (
                    <button
                        className="demo-clear-btn"
                        onClick={handleClearProfile}
                        disabled={switching}
                    >
                        Clear Context (Use Real IP)
                    </button>
                )}
            </div>

            {showWorkflow && workflow && (
                <div className="demo-workflow">
                    <h4>{workflow.title}</h4>
                    <p className="demo-workflow-desc">{workflow.description}</p>
                    <ol className="demo-workflow-steps">
                        {workflow.steps.map((step, i) => (
                            <li key={i}>
                                <span className="demo-step-role">{step.role}</span>
                                <strong>{step.action}</strong>
                                <span className="demo-step-details">{step.details}</span>
                                <span className="demo-step-outcome">→ {step.outcome}</span>
                            </li>
                        ))}
                    </ol>
                    <div className="demo-test-accounts">
                        <strong>Test Accounts:</strong>
                        <ul>
                            <li>Admin: admin@college.edu / password123</li>
                            <li>Teacher: prof.sharma@college.edu / password123</li>
                            <li>Student: student1@college.edu / password123</li>
                        </ul>
                    </div>
                </div>
            )}
        </div>
    );
}
