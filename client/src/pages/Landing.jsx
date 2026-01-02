import VortexBackground from '../components/landing/VortexBackground';
import HeroSection from '../components/landing/HeroSection';
import FeatureSection from '../components/landing/FeatureSection';
import DemoSection from '../components/landing/DemoSection';
import TrustSection from '../components/landing/TrustSection';
import CTASection from '../components/landing/CTASection';
import './Landing.css';

/**
 * AttenDance Landing Page
 * 
 * A visually ambitious page with a WebGL vortex background,
 * smooth animations, and an interactive demo showing the attendance flow.
 */
export default function Landing() {
    return (
        <div className="landing-page">
            <VortexBackground />

            <div className="landing-content">
                <HeroSection />
                <FeatureSection />
                <DemoSection />
                <TrustSection />
                <CTASection />
            </div>
        </div>
    );
}
