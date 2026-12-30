import { createContext, Fragment, memo, useContext, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle as SvgCircle, Ellipse, Path, Rect, Text } from 'react-native-svg';

import {
    arrowPath,
    bounds,
    handleOf,
    linePath,
    lineWidth,
    outlineFor,
    placeLabel,
    type CanvasSize,
    type Mark,
    type MarkProps,
    type Markup,
} from '../index.js';
import { noShapes, shapePath, type ShapeTool } from '../core/shapes.js';
import { markKeys } from '../core/mark-keys.js';

export type MarkupOverlayMetrics = Readonly<{
    canvas: Readonly<CanvasSize>;
    stroke: number;
}>;

const OverlayContext = createContext<MarkupOverlayMetrics | null>(null);

/** Read the image dimensions and stroke width when building a custom SVG shape. */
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
};

/** Place over an image in a shared parent. Match the image's contain or cover fit. */
export function MarkupOverlay({
    width,
    height,
    fit = 'contain',
    strokeScale = 1,
    viewBox,
    children,
}: MarkupOverlayProps) {
    const metrics = useMemo(() => {
        const canvas = { width, height };
        return { canvas, stroke: lineWidth(canvas) * strokeScale };
    }, [width, height, strokeScale]);
    return (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Svg
                width="100%"
                height="100%"
                viewBox={viewBox ?? `0 0 ${width} ${height}`}
                preserveAspectRatio={fit === 'cover' ? 'xMidYMid slice' : 'xMidYMid meet'}
            >
                <OverlayContext.Provider value={metrics}>{children}</OverlayContext.Provider>
            </Svg>
        </View>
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
    return <Path d={linePath(points)} {...ink(color, stroke)} />;
}

export function Arrow({ color, from, to }: MarkProps<'arrow'>) {
    const { stroke } = useMarkupOverlay();
    return <Path d={arrowPath(from, to, stroke)} {...ink(color, stroke)} />;
}

export function Circle({ color, from, to }: MarkProps<'circle'>) {
    const { stroke } = useMarkupOverlay();
    return (
        <Ellipse
            {...ink(color, stroke)}
            cx={(from.x + to.x) / 2}
            cy={(from.y + to.y) / 2}
            rx={Math.abs(to.x - from.x) / 2}
            ry={Math.abs(to.y - from.y) / 2}
        />
    );
}

export function Label({ at, color, text, size }: MarkProps<'label'>) {
    const { canvas } = useMarkupOverlay();
    const { x, y, size: fontSize } = placeLabel({ at, text, size }, canvas);
    return (
        <>
            <Text
                x={x}
                y={y}
                fontSize={fontSize}
                fontWeight="bold"
                fill="none"
                stroke={outlineFor(color)}
                strokeWidth={fontSize * 0.16}
                strokeLinejoin="round"
            >
                {text}
            </Text>
            <Text x={x} y={y} fontSize={fontSize} fontWeight="bold" fill={color}>
                {text}
            </Text>
        </>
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

function Outline({ mark, shapes }: { mark: Mark<'shape'>; shapes: readonly ShapeTool[] }) {
    const { stroke } = useMarkupOverlay();
    const path = shapePath(mark, shapes);
    return path ? <Path d={path} {...ink(mark.color, stroke)} /> : null;
}

function Selection({ mark }: { mark: Mark }) {
    const { canvas, stroke } = useMarkupOverlay();
    const { left, top, right, bottom } = bounds(mark, canvas);
    const handle = handleOf(mark, canvas);
    return (
        <>
            <Rect
                x={left - 3 * stroke}
                y={top - 3 * stroke}
                rx={2 * stroke}
                fill="none"
                width={right - left + 6 * stroke}
                height={bottom - top + 6 * stroke}
                stroke="#FFFFFF"
                strokeWidth={stroke / 2}
                strokeDasharray={[2 * stroke, 1.5 * stroke]}
            />
            {handle && (
                <SvgCircle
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

export type MarksProps = Pick<MarkupOverlayProps, 'fit' | 'viewBox'> & {
    markup: Markup;
    selected?: number | null;
    /** Thicken strokes and omit labels in thumbnails. */
    small?: boolean;
    shapes?: readonly ShapeTool[];
    /** Override a saved mark's appearance. Return undefined to use the built-in shape. */
    renderMark?: (mark: Mark, index: number) => ReactNode;
    children?: ReactNode;
};

/** Render a saved drawing with the built-in shapes. */
export function Marks({
    markup,
    selected = null,
    fit,
    small,
    shapes = noShapes,
    viewBox,
    renderMark,
    children,
}: MarksProps) {
    const { width, height } = markup;
    const marks = small ? markup.marks.filter(({ kind }) => kind !== 'label') : markup.marks;
    const keys = markKeys(marks);
    const held = selected === null ? undefined : marks[selected];
    return (
        <MarkupOverlay
            width={width}
            height={height}
            fit={fit}
            viewBox={viewBox}
            strokeScale={small ? 2.5 : 1}
        >
            {marks.map((mark, index) => {
                const custom = renderMark?.(mark, index);
                return (
                    <Fragment key={keys[index]}>
                        {custom === undefined ? <Shape mark={mark} shapes={shapes} /> : custom}
                    </Fragment>
                );
            })}
            {children}
            {held && <Selection mark={held} />}
        </MarkupOverlay>
    );
}
