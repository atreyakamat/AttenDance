import { motion, useInView } from 'framer-motion';
import { useRef } from 'react';

export default function CTASection() {
    const sectionRef = useRef(null);
    const isInView = useInView(sectionRef, { once: true, margin: '-100px' });

    return (
        <section className="cta-section" ref={sectionRef}>
            <motion.div
                className="cta-content"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={isInView ? { opacity: 1, scale: 1 } : {}}
                transition={{ duration: 0.6 }}
            >
                <h2 className="cta-title">
                    Ready to eliminate proxy attendance?
                </h2>
                <p className="cta-subtitle">
                    Deploy AttenDance in your institution. See the difference in one semester.
                </p>

                <div className="cta-buttons">
                    <motion.a
                        href="/login"
                        className="cta-primary"
                        whileHover={{
                            scale: 1.05,
                            boxShadow: '0 20px 50px rgba(59, 130, 246, 0.4)'
                        }}
                        whileTap={{ scale: 0.98 }}
                    >
                        Get Started
                    </motion.a>
                    <motion.a
                        href="mailto:contact@attendance.edu"
                        className="cta-secondary"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                    >
                        Contact Us
                    </motion.a>
                </div>

                <div className="cta-footer-note">
                    Currently in pilot at partner institutions.
                </div>
            </motion.div>

            {/* Footer */}
            <footer className="landing-footer">
                <div className="footer-content">
                    <div className="footer-brand">
                        <span className="footer-logo">AttenDance</span>
                        <span className="footer-tagline">Presence, verified.</span>
                    </div>
                    <div className="footer-links">
                        <a href="/login">Login</a>
                        <a href="#demo">Demo</a>
                        <a href="#features">Features</a>
                    </div>
                    <div className="footer-copyright">
                        © {new Date().getFullYear()} AttenDance. Built with intent.
                    </div>
                </div>
            </footer>
        </section>
    );
}
