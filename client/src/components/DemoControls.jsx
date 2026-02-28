import { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import './DemoControls.css';

/**
 * Demo Controls Panel
 * 
 * Shows demo mode indicator and workflow guide for demonstrations.
 * Visible to all logged-in users when demo mode is enabled.
 */
export default function DemoControls() {
    const [demoStatus, setDemoStatus] = useState(null);
    const [loading, setLoading] = useState(true);
    const [showWorkflow, setShowWorkflow] = useState(false);
    const [workflow, setWorkflow] = useState(null);

    const fetchDemoStatus = useCallback(async () => {
        try {
            const response = await api.get('/demo/status');
            setDemoStatus(response.data);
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

    if (loading) {
        return null;
    }

    if (!demoStatus?.enabled) {
        return null;
    }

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

            <div className="demo-context">
                <div className="demo-context-label">Environment:</div>
                <div className="demo-context-value">
                    <span>Demo / Evaluation Mode — All actions are logged</span>
                </div>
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
