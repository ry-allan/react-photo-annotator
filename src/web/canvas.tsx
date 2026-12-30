import {
    createContext,
    Fragment,
    memo,
    useMemo,
    useContext,
    useRef,
    type CSSProperties,
    type PointerEvent,
    type ReactNode,
} from 'react';

import {
    arrowPath,
    bounds,
    handleOf,
    linePath,
    lineWidth,
    outlineFor,
    placeLabel,
    type Mark,
    type CanvasSize,
    type Point,
    type MarkProps,
} from '../index.js';
import { shapePath, type ShapeTool } from '../core/shapes.js';
import { markKeys } from '../core/mark-keys.js';
import type { WebPhotoMarkupEditor } from './editor.js';

/** Hit target in screen pixels regardless of displayed photo size. */
const REACH = 16;

export type MarkupOverlayMetrics = Readonly<{
    canvas: Readonly<CanvasSize>;
    stroke: number;
}>;
const OverlayContext = createContext<MarkupOverlayMetrics | null>(null);

export function useMarkupOverlay(): MarkupOverlayMetrics {
    const overlay = useContext(OverlayContext);
    if (!overlay) throw new Error('Place drawing components inside <MarkupOverlay>.');
    return overlay;
}

export type MarkupOverlayProps = CanvasSize & {
    children: ReactNode;
    fit?: 'contain' | 'cover';
    strokeScale?: number;
    viewBox?: string;
    className?: string;
    style?: CSSProperties;
};

export function MarkupOverlay({
    width,
    height,
    children,
    fit = 'contain',
    strokeScale = 1,
    viewBox,
    className,
    style,
}: MarkupOverlayProps) {
    const metrics = useMemo(() => {
        const canvas = { width, height };
        return { canvas, stroke: lineWidth(canvas) * strokeScale };
    }, [width, height, strokeScale]);
    return (
        <svg
            aria-hidden="true"
            className={className}
            viewBox={viewBox ?? `0 0 ${width} ${height}`}
            preserveAspectRatio={fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
            style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                pointerEvents: 'none',
                ...style,
            }}
        >
            <OverlayContext.Provider value={metrics}>{children}</OverlayContext.Provider>
        </svg>
    );
}

function ink(color: string, stroke: number) {
    return {
        stroke: color,
        strokeWidth: stroke,
        fill: 'none',
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
    } as const;
}

export function Freehand({ color, points }: MarkProps<'draw'>) {
    const { stroke } = useMarkupOverlay();
    return <path d={linePath(points)} {...ink(color, stroke)} />;
}

export function Arrow({ color, from, to }: MarkProps<'arrow'>) {
    const { stroke } = useMarkupOverlay();
    return <path d={arrowPath(from, to, stroke)} {...ink(color, stroke)} />;
}

export function Circle({ color, from, to }: MarkProps<'circle'>) {
    const { stroke } = useMarkupOverlay();
    return (
        <ellipse
            cx={(from.x + to.x) / 2}
            cy={(from.y + to.y) / 2}
            rx={Math.abs(to.x - from.x) / 2}
            ry={Math.abs(to.y - from.y) / 2}
            {...ink(color, stroke)}
        />
    );
}

export function Label({ text, size, at, color }: MarkProps<'label'>) {
    const { canvas } = useMarkupOverlay();
    const placed = placeLabel({ at, text, size }, canvas);
    return (
        <text
            x={placed.x}
            y={placed.y}
            fontSize={placed.size}
            fontWeight="bold"
            fontFamily="sans-serif"
            fill={color}
            stroke={outlineFor(color)}
            strokeWidth={placed.size * 0.16}
            strokeLinejoin="round"
            paintOrder="stroke"
        >
            {text}
        </text>
    );
}

// Editors preserve the identity of every mark they are not editing.
const Shape = memo(function Shape({ mark, shapes }: { mark: Mark; shapes: readonly ShapeTool[] }) {
    switch (mark.kind) {
        case 'draw':
            return <Freehand {...mark} />;
        case 'arrow':
            return <Arrow {...mark} />;
        case 'circle':
            return <Circle {...mark} />;
        case 'shape':
            return <Outline mark={mark} shapes={shapes} />;
        case 'label':
            return <Label {...mark} text={mark.text || 'Label'} />;
    }
});

/** Around the mark that was picked, with a dot to pull it into shape. */
function Outline({ mark, shapes }: { mark: Mark<'shape'>; shapes: readonly ShapeTool[] }) {
    const { stroke } = useMarkupOverlay();
    const path = shapePath(mark, shapes);
    return path ? <path d={path} {...ink(mark.color, stroke)} /> : null;
}

function Selection({ mark, canvas }: { mark: Mark; canvas: CanvasSize }) {
    const { left, top, right, bottom } = bounds(mark, canvas);
    const handle = handleOf(mark, canvas);
    const stroke = lineWidth(canvas);

    return (
        <>
            <rect
                x={left - 3 * stroke}
                y={top - 3 * stroke}
                width={right - left + 6 * stroke}
                height={bottom - top + 6 * stroke}
                rx={2 * stroke}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={stroke / 2}
                strokeDasharray={`${2 * stroke} ${1.5 * stroke}`}
            />
            {handle && (
                <circle
                    cx={handle.x}
                    cy={handle.y}
                    r={1.8 * stroke}
                    fill="#FFFFFF"
                    stroke={mark.color}
                    strokeWidth={stroke / 2}
                />
            )}
        </>
    );
}

export type PhotoAnnotatorCanvasProps = {
    source: string;
    canvas: CanvasSize;
    editor: WebPhotoMarkupEditor;
    accessibilityLabel?: string;
    className?: string;
    style?: CSSProperties;
    renderMark?: (mark: Mark, index: number) => ReactNode;
};

export function PhotoAnnotatorCanvas({
    source,
    canvas,
    editor: drawing,
    accessibilityLabel = 'Photo being annotated',
    className,
    style,
    renderMark,
}: PhotoAnnotatorCanvasProps) {
    const { width, height } = canvas;
    const metrics = useMemo(() => {
        const canvas = { width, height };
        return { canvas, stroke: lineWidth(canvas) };
    }, [width, height]);
    const svg = useRef<SVGSVGElement>(null);
    const pointer = useRef<number | null>(null);
    const keys = markKeys(drawing.shown);

    function cancel(event: PointerEvent) {
        if (pointer.current !== event.pointerId) return;
        pointer.current = null;
        drawing.cancel();
    }
    const matrix = () => svg.current?.getScreenCTM() ?? new DOMMatrix();
    const reach = () => REACH / matrix().a;
    const point = ({ clientX, clientY }: PointerEvent): Point => {
        const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(matrix().inverse());
        const within = (value: number, limit: number) => Math.max(0, Math.min(value, limit));

        return {
            x: within(x, canvas.width),
            y: within(y, canvas.height),
        };
    };

    return (
        <svg
            ref={svg}
            role="img"
            tabIndex={-1}
            aria-label={accessibilityLabel}
            viewBox={`0 0 ${canvas.width} ${canvas.height}`}
            className={className}
            style={{
                display: 'block',
                maxWidth: '100%',
                cursor: 'crosshair',
                touchAction: 'none',
                userSelect: 'none',
                ...style,
            }}
            // Keeps typing in the label while it is moved.
            onMouseDown={(event) => event.preventDefault()}
            onPointerDown={(event) => {
                if (pointer.current === null && event.isPrimary && event.button === 0) {
                    // Away from a button that Undo has just switched off, or keys would go nowhere.
                    if (!drawing.typing) {
                        event.currentTarget.focus();
                    }
                    event.currentTarget.setPointerCapture(event.pointerId);
                    pointer.current = event.pointerId;
                    drawing.start(point(event), reach());
                }
            }}
            onPointerMove={(event) => {
                if (pointer.current === event.pointerId && event.buttons) {
                    drawing.move(point(event));
                }
            }}
            onPointerUp={(event) => {
                if (pointer.current !== event.pointerId) return;
                pointer.current = null;
                drawing.finish(reach());
            }}
            onPointerCancel={cancel}
            onLostPointerCapture={cancel}
        >
            <image href={source} width={canvas.width} height={canvas.height} />
            <OverlayContext.Provider value={metrics}>
                {drawing.shown.map((mark, index) => {
                    const custom = renderMark?.(mark, index);
                    return (
                        <Fragment key={keys[index]}>
                            {custom === undefined ? (
                                <Shape mark={mark} shapes={drawing.shapes} />
                            ) : (
                                custom
                            )}
                        </Fragment>
                    );
                })}
                {drawing.selected !== null && (
                    <Selection mark={drawing.shown[drawing.selected]} canvas={canvas} />
                )}
            </OverlayContext.Provider>
        </svg>
    );
}
