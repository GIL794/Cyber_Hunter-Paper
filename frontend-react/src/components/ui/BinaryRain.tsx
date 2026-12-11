import React, { useEffect, useRef } from 'react';
import styles from './BinaryRain.module.css';

interface BinaryRainProps {
    density?: number;
    speed?: number;
    opacity?: number;
    color?: 'cyan' | 'magenta' | 'green';
    className?: string;
    style?: React.CSSProperties;
}

const BinaryRain: React.FC<BinaryRainProps> = ({
    density = 0.8,
    speed = 1.2,
    opacity = 0.85,
    color = 'cyan',
    className = '',
    style = {},
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const resize = () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
        };
        resize();
        window.addEventListener('resize', resize);

        const chars = '01'.split('');
        const fontSize = 11;
        // Calculate number of columns based on screen width and density parameter
        const columns = Math.floor((canvas.width / fontSize) * density *1.5);
        const drops: number[] = [];

        // Initialize drop positions (random starting heights)
        for (let x = 0; x < columns; x++) {
            drops[x] = (Math.random() * canvas.height) / fontSize;
        }

        const draw = () => {
            // Use destination-out to fade out previous frames without creating a black overlay
            ctx.globalCompositeOperation = 'destination-out';
            ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.globalCompositeOperation = 'source-over';

            // Determine colors based on prop
            let baseColor = 'rgba(0, 229, 255, 0.5)';
            let glowColor = 'rgba(0, 229, 255, 0.45)';
            if (color === 'magenta') {
                baseColor = 'rgba(255, 0, 229, 0.5)';
                glowColor = 'rgba(255, 0, 229, 0.45)';
            } else if (color === 'green') {
                baseColor = 'rgba(0, 255, 102, 0.5)';
                glowColor = 'rgba(0, 255, 102, 0.45)';
            }

            ctx.fillStyle = baseColor;
            ctx.font = `${fontSize}px "Courier New", monospace`;
            ctx.textAlign = 'center';

            // Set glow for active drops
            ctx.shadowBlur = 8;
            ctx.shadowColor = glowColor;

            for (let i = 0; i < drops.length; i++) {
                // Only draw some columns per frame for varied visual rhythm
                if (Math.random() > 0.05) {
                    const text = chars[Math.floor(Math.random() * chars.length)];
                    // Calculate valid X position taking density spacing into account
                    const x = i * (canvas.width / columns) + fontSize / 2;
                    const y = drops[i] * fontSize;

                    // Occasionally highlight a character (white flash)
                    if (Math.random() > 0.98) {
                        ctx.fillStyle = '#fff';
                        ctx.shadowColor = '#fff';
                        ctx.shadowBlur = 12;
                    } else {
                        ctx.fillStyle = baseColor;
                        ctx.shadowColor = glowColor;
                        ctx.shadowBlur = 8;
                    }

                    ctx.fillText(text, x, y);

                    // Reset drop to top randomly
                    if (y > canvas.height && Math.random() > 0.975) {
                        drops[i] = 0;
                    }
                    // Move drop down
                    drops[i] += speed * (0.5 + Math.random() * 0.5); // Vary speed slightly
                }
            }
        };

        // Run at ~30 FPS for aesthetic feel
        const interval = setInterval(draw, 33);

        return () => {
            window.removeEventListener('resize', resize);
            clearInterval(interval);
        };
    }, [density, speed, color]);

    return (
        <canvas
            ref={canvasRef}
            className={`${styles.canvas} ${className}`}
            style={{
                ...style,
                '--binary-rain-opacity': opacity,
            } as React.CSSProperties}
            aria-hidden="true"
        />
    );
};

export default BinaryRain;
