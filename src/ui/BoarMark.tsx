// Pixel-exact copy of the reference logo's head, in the reference's 367×323 coordinate space.
const H = 'var(--logo-head)';
const E = 'var(--logo-ear)';
const D = 'var(--logo-dark)';
const S = 'var(--logo-snout)';
const T = 'var(--logo-tusk)';

const RECTS: ReadonlyArray<readonly [number, number, number, number, string]> = [
    [112, 58, 28, 14, H],
    [182, 58, 14, 14, H],
    [234, 58, 28, 14, H],
    [112, 72, 14, 29, H],
    [126, 72, 14, 15, E],
    [140, 72, 14, 15, H],
    [168, 72, 42, 15, H],
    [220, 72, 14, 15, H],
    [234, 72, 14, 15, E],
    [248, 72, 14, 29, H],
    [126, 87, 28, 14, E],
    [154, 87, 66, 14, H],
    [220, 87, 28, 14, E],
    [112, 101, 150, 14, H],
    [126, 115, 14, 14, H],
    [140, 115, 28, 14, D],
    [168, 115, 37, 14, H],
    [205, 115, 29, 14, D],
    [234, 115, 14, 14, H],
    [112, 129, 28, 14, H],
    [140, 129, 14, 14, D],
    [154, 129, 66, 14, H],
    [220, 129, 14, 14, D],
    [234, 129, 28, 14, H],
    [112, 143, 14, 28, H],
    [126, 143, 14, 28, T],
    [140, 143, 14, 14, H],
    [154, 143, 66, 14, S],
    [220, 143, 14, 14, H],
    [234, 143, 14, 28, T],
    [248, 143, 14, 28, H],
    [140, 157, 21, 14, S],
    [161, 157, 14, 14, D],
    [175, 157, 23, 14, S],
    [198, 157, 15, 14, D],
    [213, 157, 21, 14, S],
    [126, 171, 28, 14, H],
    [154, 171, 66, 14, S],
    [220, 171, 28, 14, H],
    [154, 185, 66, 14, H],
];

export function BoarMark({ className }: { className?: string }) {
    return (
        <svg className={className} viewBox="112 58 150 141" shapeRendering="crispEdges" aria-hidden="true">
            {RECTS.map(([x, y, w, h, fill]) => (
                <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} fill={fill} />
            ))}
        </svg>
    );
}

export function Wordmark() {
    return (
        <span className="wordmark">
            <span className="wordmark-super">SUPER</span>
            <span className="wordmark-boar">BOAR</span>
        </span>
    );
}
