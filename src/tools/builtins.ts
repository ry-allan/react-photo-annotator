import { fontSize, type AnnotationTool, type Mark, type ShapeTool } from '../index.js';
import { defineShape } from '../core/shapes.js';
import { defineTool, type ToolDefinition } from './definition.js';

// Bound the amount of geometry rebuilt per pointer event on both platforms.
const MAX_LIVE_STROKE_POINTS = 4096;

const builtIns = [
    defineTool({
        tool: 'draw',
        label: 'Draw',
        kind: 'draw',
        begin: ({ at, color }) => ({ kind: 'draw', color, points: [at] }),
        update: (mark, at) => {
            const { points } = mark;
            const last = points[points.length - 1];
            if (last.x === at.x && last.y === at.y) return mark;
            // Make room for new samples while retaining the start and the most recent segment.
            const retained =
                points.length < MAX_LIVE_STROKE_POINTS
                    ? points
                    : points.filter((_, index) => index % 4 !== 3 || index === points.length - 1);
            return { ...mark, points: [...retained, at] };
        },
    }),
    defineTool({
        tool: 'arrow',
        label: 'Arrow',
        kind: 'arrow',
        begin: ({ at, color }) => ({ kind: 'arrow', color, from: at, to: at }),
        update: (mark, at) => ({ ...mark, to: at }),
    }),
    defineTool({
        tool: 'circle',
        label: 'Circle',
        kind: 'circle',
        begin: ({ at, color }) => ({ kind: 'circle', color, from: at, to: at }),
        update: (mark, at) => ({ ...mark, to: at }),
    }),
    defineTool({
        tool: 'label',
        label: 'Label',
        kind: 'label',
        begin: ({ at, color, canvas }) => ({
            kind: 'label',
            color,
            at,
            text: '',
            size: fontSize(canvas),
        }),
        update: (mark, at) => ({ ...mark, at }),
    }),
];

export function drawingTools(
    shapes: readonly ShapeTool[],
): ReadonlyMap<AnnotationTool, ToolDefinition> {
    return new Map(
        [...builtIns, ...shapes.map(defineShape)].map((definition) => [
            definition.tool,
            definition,
        ]),
    );
}

export function markTool(mark: Mark): AnnotationTool {
    return mark.kind === 'shape' ? `shape:${mark.shape}` : mark.kind;
}
