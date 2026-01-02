import { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Particle system that creates a vortex effect
 * Particles flow inward and upward in a spiral pattern
 */
function VortexParticles({ count = 2000, color = '#3b82f6' }) {
    const meshRef = useRef();
    const particlesRef = useRef();

    // Generate initial particle positions
    const particles = useMemo(() => {
        const positions = new Float32Array(count * 3);
        const velocities = new Float32Array(count * 3);
        const sizes = new Float32Array(count);
        const angles = new Float32Array(count);

        for (let i = 0; i < count; i++) {
            // Start particles in a cylinder around the vortex
            const radius = 3 + Math.random() * 5;
            const angle = Math.random() * Math.PI * 2;
            const y = (Math.random() - 0.5) * 10;

            positions[i * 3] = Math.cos(angle) * radius;
            positions[i * 3 + 1] = y;
            positions[i * 3 + 2] = Math.sin(angle) * radius;

            // Velocities for spiral motion
            velocities[i * 3] = (Math.random() - 0.5) * 0.02;
            velocities[i * 3 + 1] = 0.01 + Math.random() * 0.02;
            velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.02;

            sizes[i] = 0.02 + Math.random() * 0.04;
            angles[i] = angle;
        }

        return { positions, velocities, sizes, angles };
    }, [count]);

    // Animation loop
    useFrame((state, delta) => {
        if (!particlesRef.current) return;

        const positions = particlesRef.current.attributes.position.array;
        const time = state.clock.elapsedTime;

        for (let i = 0; i < count; i++) {
            const i3 = i * 3;

            // Get current position
            let x = positions[i3];
            let y = positions[i3 + 1];
            let z = positions[i3 + 2];

            // Calculate distance from center
            const radius = Math.sqrt(x * x + z * z);
            const angle = Math.atan2(z, x);

            // Spiral inward
            const newRadius = Math.max(0.1, radius - delta * 0.3);
            const newAngle = angle + delta * (2 / (radius + 0.5)); // Faster rotation near center

            // Update position
            positions[i3] = Math.cos(newAngle) * newRadius;
            positions[i3 + 1] = y + delta * 0.5; // Move upward
            positions[i3 + 2] = Math.sin(newAngle) * newRadius;

            // Reset particle when it reaches center or top
            if (newRadius < 0.2 || y > 5) {
                const resetRadius = 3 + Math.random() * 5;
                const resetAngle = Math.random() * Math.PI * 2;
                positions[i3] = Math.cos(resetAngle) * resetRadius;
                positions[i3 + 1] = -5 - Math.random() * 3;
                positions[i3 + 2] = Math.sin(resetAngle) * resetRadius;
            }
        }

        particlesRef.current.attributes.position.needsUpdate = true;
    });

    return (
        <points ref={meshRef}>
            <bufferGeometry ref={particlesRef}>
                <bufferAttribute
                    attach="attributes-position"
                    count={count}
                    array={particles.positions}
                    itemSize={3}
                />
                <bufferAttribute
                    attach="attributes-size"
                    count={count}
                    array={particles.sizes}
                    itemSize={1}
                />
            </bufferGeometry>
            <pointsMaterial
                size={0.05}
                color={color}
                transparent
                opacity={0.6}
                sizeAttenuation
                depthWrite={false}
                blending={THREE.AdditiveBlending}
            />
        </points>
    );
}

/**
 * Glowing center core of the vortex
 */
function VortexCore() {
    const meshRef = useRef();

    useFrame((state) => {
        const t = state.clock.elapsedTime;
        meshRef.current.scale.setScalar(1 + Math.sin(t * 2) * 0.1);
        meshRef.current.rotation.y = t * 0.5;
    });

    return (
        <mesh ref={meshRef}>
            <icosahedronGeometry args={[0.3, 2]} />
            <meshBasicMaterial color="#60a5fa" transparent opacity={0.8} />
        </mesh>
    );
}

/**
 * Orbital rings around the vortex
 */
function OrbitalRings() {
    const ring1Ref = useRef();
    const ring2Ref = useRef();
    const ring3Ref = useRef();

    useFrame((state) => {
        const t = state.clock.elapsedTime;
        ring1Ref.current.rotation.x = Math.PI / 2 + Math.sin(t * 0.5) * 0.1;
        ring1Ref.current.rotation.z = t * 0.3;

        ring2Ref.current.rotation.x = Math.PI / 2 + Math.cos(t * 0.3) * 0.2;
        ring2Ref.current.rotation.z = -t * 0.4;

        ring3Ref.current.rotation.x = Math.PI / 2 + Math.sin(t * 0.7) * 0.15;
        ring3Ref.current.rotation.z = t * 0.2;
    });

    const ringMaterial = (
        <meshBasicMaterial color="#3b82f6" transparent opacity={0.3} side={THREE.DoubleSide} />
    );

    return (
        <group>
            <mesh ref={ring1Ref}>
                <torusGeometry args={[1.5, 0.02, 16, 100]} />
                {ringMaterial}
            </mesh>
            <mesh ref={ring2Ref}>
                <torusGeometry args={[2, 0.015, 16, 100]} />
                {ringMaterial}
            </mesh>
            <mesh ref={ring3Ref}>
                <torusGeometry args={[2.5, 0.01, 16, 100]} />
                {ringMaterial}
            </mesh>
        </group>
    );
}

/**
 * Main Vortex Background Component
 * Renders a WebGL canvas with the vortex particle effect
 */
export default function VortexBackground({ className = '', style = {} }) {
    return (
        <div
            className={`vortex-background ${className}`}
            style={{
                position: 'fixed',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                zIndex: -1,
                background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)',
                ...style,
            }}
        >
            <Canvas
                camera={{ position: [0, 0, 8], fov: 60 }}
                gl={{ antialias: true, alpha: true }}
                style={{ width: '100%', height: '100%' }}
            >
                <ambientLight intensity={0.5} />
                <pointLight position={[0, 0, 0]} intensity={2} color="#60a5fa" />

                <VortexParticles count={1500} color="#60a5fa" />
                <VortexParticles count={500} color="#a78bfa" />
                <VortexCore />
                <OrbitalRings />
            </Canvas>
        </div>
    );
}
