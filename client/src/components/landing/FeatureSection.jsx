import { motion, useInView } from 'framer-motion';
import { useRef } from 'react';

const features = [
    {
        icon: '🛡️',
        title: 'Confidence Scoring',
        description: 'Multi-factor trust analysis on every attendance mark. Timing, session integrity — each factor scored and auditable.',
        detail: 'Weighted multi-factor verification',
    },
    {
        icon: '⏱️',
        title: 'Time-Bound Sessions',
        description: '90-second windows. No lingering codes. No sharing screenshots. The moment passes, the opportunity closes.',
        detail: 'Server-enforced expiry',
    },
    {
        icon: '🔐',
        title: 'One-Time Tokens',
        description: 'Cryptographically unique, immediately invalidated. Used once, then gone forever.',
        detail: 'UUID-bound, IP-verified',
    },
    {
        icon: '🧠',
        title: 'Predictive Analytics',
        description: 'Know your risk before it becomes a problem. See how many classes you can miss, not just how many you\'ve attended.',
        detail: 'Real-time threshold calculation',
    },
];

function FeatureCard({ feature, index }) {
    const ref = useRef(null);
    const isInView = useInView(ref, { once: true, margin: '-100px' });

    return (
        <motion.div
            ref={ref}
            className="feature-card"
            initial={{ opacity: 0, y: 50 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{
                duration: 0.6,
                delay: index * 0.15,
                ease: [0.25, 0.46, 0.45, 0.94],
            }}
            whileHover={{
                y: -5,
                transition: { duration: 0.2 },
            }}
        >
            <div className="feature-icon">{feature.icon}</div>
            <h3 className="feature-title">{feature.title}</h3>
            <p className="feature-description">{feature.description}</p>
            <span className="feature-detail">{feature.detail}</span>
        </motion.div>
    );
}

export default function FeatureSection() {
    const sectionRef = useRef(null);
    const isInView = useInView(sectionRef, { once: true, margin: '-50px' });

    return (
        <section className="feature-section" ref={sectionRef}>
            <motion.div
                className="feature-header"
                initial={{ opacity: 0, y: 30 }}
                animate={isInView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.6 }}
            >
                <h2 className="section-title">
                    Why proxy attendance <span className="gradient-text">can't exist</span> here
                </h2>
                <p className="section-subtitle">
                    Four layers of protection, zero surveillance.
                </p>
            </motion.div>

            <div className="feature-grid">
                {features.map((feature, index) => (
                    <FeatureCard key={feature.title} feature={feature} index={index} />
                ))}
            </div>
        </section>
    );
}
