import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useInView } from 'framer-motion';

/**
 * Interactive demo showing the attendance flow
 */
export default function DemoSection() {
    const [step, setStep] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [countdown, setCountdown] = useState(90);
    const sectionRef = useRef(null);
    const isInView = useInView(sectionRef, { once: true, margin: '-100px' });

    const steps = [
        {
            role: 'teacher',
            action: 'Starts attendance session',
            detail: 'One tap. 90 seconds begin.',
            visual: 'session_start',
        },
        {
            role: 'system',
            action: 'Session broadcast',
            detail: 'Students in CSE-A see the notification.',
            visual: 'broadcast',
        },
        {
            role: 'student',
            action: 'Requests attendance token',
            detail: 'Identity verified, token issued ✓',
            visual: 'token_request',
        },
        {
            role: 'system',
            action: 'Token generated',
            detail: 'One-time UUID, expires in 10 seconds.',
            visual: 'token_generated',
        },
        {
            role: 'student',
            action: 'Marks attendance',
            detail: 'Token consumed & invalidated.',
            visual: 'attendance_marked',
        },
        {
            role: 'system',
            action: 'Record created',
            detail: 'Immutable. Auditable. Done.',
            visual: 'complete',
        },
    ];

    useEffect(() => {
        if (isPlaying && step < steps.length) {
            const timer = setTimeout(() => {
                if (step < steps.length - 1) {
                    setStep(step + 1);
                } else {
                    setIsPlaying(false);
                }
            }, 2000);
            return () => clearTimeout(timer);
        }
    }, [isPlaying, step, steps.length]);

    useEffect(() => {
        if (isPlaying && countdown > 0) {
            const timer = setInterval(() => {
                setCountdown((c) => Math.max(0, c - 1));
            }, 1000);
            return () => clearInterval(timer);
        }
    }, [isPlaying, countdown]);

    const startDemo = () => {
        setStep(0);
        setCountdown(90);
        setIsPlaying(true);
    };

    const getRoleColor = (role) => {
        switch (role) {
            case 'teacher': return '#10b981';
            case 'student': return '#3b82f6';
            case 'system': return '#a78bfa';
            default: return '#6b7280';
        }
    };

    return (
        <section className="demo-section" id="demo" ref={sectionRef}>
            <motion.div
                className="demo-header"
                initial={{ opacity: 0, y: 30 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.6 }}
            >
                <h2 className="section-title">
                    Watch the <span className="gradient-text">flow</span>
                </h2>
                <p className="section-subtitle">
                    From session start to attendance record, in real time.
                </p>
            </motion.div>

            <div className="demo-container">
                {/* Timer display */}
                <div className="demo-timer">
                    <div className="demo-timer-label">Session Timer</div>
                    <div className={`demo-timer-value ${countdown < 30 ? 'warning' : ''}`}>
                        {countdown}s
                    </div>
                    <div
                        className="demo-timer-bar"
                        style={{ width: `${(countdown / 90) * 100}%` }}
                    />
                </div>

                {/* Step visualization */}
                <div className="demo-steps">
                    {steps.map((s, index) => (
                        <motion.div
                            key={index}
                            className={`demo-step ${index === step ? 'active' : ''} ${index < step ? 'complete' : ''}`}
                            initial={{ opacity: 0.3 }}
                            animate={{
                                opacity: index <= step ? 1 : 0.3,
                                scale: index === step ? 1.05 : 1,
                            }}
                            transition={{ duration: 0.3 }}
                        >
                            <div
                                className="demo-step-indicator"
                                style={{ backgroundColor: index <= step ? getRoleColor(s.role) : '#374151' }}
                            >
                                {index < step ? '✓' : index + 1}
                            </div>
                            <div className="demo-step-content">
                                <div className="demo-step-role" style={{ color: getRoleColor(s.role) }}>
                                    {s.role.toUpperCase()}
                                </div>
                                <div className="demo-step-action">{s.action}</div>
                                <AnimatePresence>
                                    {index === step && (
                                        <motion.div
                                            className="demo-step-detail"
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: 'auto' }}
                                            exit={{ opacity: 0, height: 0 }}
                                        >
                                            {s.detail}
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        </motion.div>
                    ))}
                </div>

                {/* Control buttons */}
                <div className="demo-controls">
                    {!isPlaying ? (
                        <motion.button
                            className="demo-play-button"
                            onClick={startDemo}
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                        >
                            {step === steps.length - 1 ? 'Replay Demo' : 'Start Demo'}
                        </motion.button>
                    ) : (
                        <div className="demo-playing-indicator">
                            <span className="demo-pulse" />
                            Demo in progress...
                        </div>
                    )}
                </div>

                {/* Security badge */}
                <motion.div
                    className="demo-security-badge"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: step >= 5 ? 1 : 0 }}
                    transition={{ duration: 0.5 }}
                >
                    <span className="demo-badge-icon">🔒</span>
                    <span>Proxy attendance: Impossible</span>
                </motion.div>
            </div>
        </section>
    );
}
