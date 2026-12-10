type Px = readonly [number, number, number, number, string];

const A = 'var(--accent)';
const M = 'var(--fg-subtle)';
const HL = 'var(--highlight)';
const I = 'var(--info)';

// 12×12 pixel icons, same pixel language as the logo
const ART: Record<'mic' | 'globe' | 'bulb', readonly Px[]> = {
    mic: [
        [5, 1, 2, 6, A],
        [4, 2, 4, 4, A],
        [5, 7, 2, 2, M],
        [3, 9, 6, 1, M],
        [9, 2, 1, 1, HL],
        [10, 1, 1, 1, HL],
        [1, 3, 1, 1, HL],
    ],
    globe: [
        [3, 1, 6, 1, A],
        [2, 2, 8, 1, A],
        [1, 3, 10, 6, A],
        [2, 9, 8, 1, A],
        [3, 10, 6, 1, A],
        [3, 4, 3, 2, I],
        [7, 6, 2, 2, I],
        [5, 8, 2, 1, I],
    ],
    bulb: [
        [4, 1, 4, 1, HL],
        [3, 2, 6, 4, HL],
        [4, 6, 4, 2, HL],
        [4, 8, 4, 1, M],
        [5, 9, 2, 1, M],
        [1, 3, 1, 1, A],
        [10, 3, 1, 1, A],
        [5, 0, 2, 1, A],
    ],
};

export function ProjectArt({ kind }: { kind: keyof typeof ART }) {
    return (
        <svg viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
            {ART[kind].map(([x, y, w, h, fill]) => (
                <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} fill={fill} />
            ))}
        </svg>
    );
}
