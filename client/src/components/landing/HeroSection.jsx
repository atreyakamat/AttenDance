import { motion } from 'framer-motion';

/**
 * Hero Section with animated title and tagline
 */
export default function HeroSection() {
    const titleVariants = {
        hidden: { opacity: 0, y: 50 },
        visible: {
            opacity: 1,
            y: 0,
            transition: {
                duration: 0.8,
                ease: [0.25, 0.46, 0.45, 0.94],
            },
        },
    };

    const subtitleVariants = {
        hidden: { opacity: 0, y: 30 },
        visible: {
            opacity: 1,
            y: 0,
            transition: {
                duration: 0.8,
                delay: 0.3,
                ease: 'easeOut',
            },
        },
    };

    const buttonVariants = {
        hidden: { opacity: 0, scale: 0.8 },
        visible: {
            opacity: 1,
            scale: 1,
            transition: {
                duration: 0.5,
                delay: 0.6,
                ease: 'easeOut',
            },
        },
        hover: {
            scale: 1.05,
            boxShadow: '0 10px 40px rgba(59, 130, 246, 0.4)',
        },
        tap: { scale: 0.98 },
    };

    return (
        <section className="hero-section">
            <div className="hero-content">
                <motion.h1
                    className="hero-title"
                    initial="hidden"
                    animate="visible"
                    variants={titleVariants}
                >
                    Atten<span className="hero-title-accent">Dance</span>
                </motion.h1>

                <motion.p
                    className="hero-tagline"
                    initial="hidden"
                    animate="visible"
                    variants={subtitleVariants}
                >
                    Attendance that flows with the infrastructure.
                    <br />
                    <span className="hero-tagline-secondary">
                        No codes. No QRs. No proxies.
                    </span>
                </motion.p>

                <motion.div
                    className="hero-cta-group"
                    initial="hidden"
                    animate="visible"
                    variants={buttonVariants}
                >
                    <motion.a
                        href="/login"
                        className="hero-cta-primary"
                        variants={buttonVariants}
                        whileHover="hover"
                        whileTap="tap"
                    >
                        Enter System
                    </motion.a>
                    <motion.a
                        href="#demo"
                        className="hero-cta-secondary"
                        whileHover={{ opacity: 1 }}
                        whileTap={{ scale: 0.98 }}
                    >
                        See It Work →
                    </motion.a>
                </motion.div>

                <motion.div
                    className="hero-stats"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 1, duration: 0.8 }}
                >
                    <div className="hero-stat">
                        <span className="hero-stat-value">90s</span>
                        <span className="hero-stat-label">Session Window</span>
                    </div>
                    <div className="hero-stat-divider" />
                    <div className="hero-stat">
                        <span className="hero-stat-value">0</span>
                        <span className="hero-stat-label">Proxies Possible</span>
                    </div>
                    <div className="hero-stat-divider" />
                    <div className="hero-stat">
                        <span className="hero-stat-value">∞</span>
                        <span className="hero-stat-label">Privacy Preserved</span>
                    </div>
                </motion.div>
            </div>

            <motion.div
                className="hero-scroll-indicator"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1.5 }}
            >
                <motion.div
                    animate={{ y: [0, 10, 0] }}
                    transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
                >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 5v14M5 12l7 7 7-7" />
                    </svg>
                </motion.div>
            </motion.div>
        </section>
    );
}
