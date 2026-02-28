import { motion, useInView } from 'framer-motion';
import { useRef } from 'react';

const principles = [
    {
        title: 'Built for Institutions',
        description: 'Multi-department, multi-class, multi-semester. Scales without complexity.',
    },
    {
        title: 'Privacy by Design',
        description: 'No cameras. No biometric storage. No location tracking. Just time-bound sessions.',
    },
    {
        title: 'Transparency First',
        description: 'Students see exactly where they stand. No surprises at semester end.',
    },
    {
        title: 'Zero Teacher Overhead',
        description: 'One tap to start. System handles the rest. Teaching, not tracking.',
    },
];

export default function TrustSection() {
    const sectionRef = useRef(null);
    const isInView = useInView(sectionRef, { once: true, margin: '-100px' });

    return (
        <section className="trust-section" ref={sectionRef}>
            <motion.div
                className="trust-header"
                initial={{ opacity: 0, y: 30 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.6 }}
            >
                <h2 className="section-title">
                    Designed by people who <span className="gradient-text">understand systems</span>
                </h2>
            </motion.div>

            <div className="trust-grid">
                {principles.map((principle, index) => (
                    <motion.div
                        key={principle.title}
                        className="trust-card"
                        initial={{ opacity: 0, x: index % 2 === 0 ? -30 : 30 }}
                        animate={isInView ? { opacity: 1, x: 0 } : {}}
                        transition={{ duration: 0.5, delay: index * 0.1 }}
                    >
                        <h3 className="trust-title">{principle.title}</h3>
                        <p className="trust-description">{principle.description}</p>
                    </motion.div>
                ))}
            </div>

            {/* Technical credibility banner */}
            <motion.div
                className="tech-stack-banner"
                initial={{ opacity: 0 }}
                animate={isInView ? { opacity: 1 } : {}}
                transition={{ delay: 0.5, duration: 0.6 }}
            >
                <div className="tech-stack-item">React</div>
                <div className="tech-stack-divider">•</div>
                <div className="tech-stack-item">Node.js</div>
                <div className="tech-stack-divider">•</div>
                <div className="tech-stack-item">PostgreSQL</div>
                <div className="tech-stack-divider">•</div>
                <div className="tech-stack-item">JWT</div>
                <div className="tech-stack-divider">•</div>
                <div className="tech-stack-item">Confidence Scoring</div>
            </motion.div>
        </section>
    );
}
