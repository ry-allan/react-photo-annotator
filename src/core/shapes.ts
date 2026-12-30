import type { Point } from '../index.js';
import { defineTool } from '../tools/definition.js';

export type ShapeMark<Name extends string = string> = {
    kind: 'shape';
    shape: Name;
    color: string;
    from: Point;
    to: Point;
};

/** A drag-to-size outline, expressed in source image pixels. */
export type ShapeTool<Name extends string = string> = {
    name: Name;
    label: string;
    outline: (box: Pick<ShapeMark, 'from' | 'to'>) => readonly Point[];
    closed?: boolean;
};

export function defineShape<const Name extends string>(tool: ShapeTool<Name>) {
    const definition = defineTool({
        tool: `shape:${tool.name}` as const,
        label: tool.label,
        kind: 'shape',
        begin: ({ at, color }) => ({
            kind: 'shape',
            shape: tool.name,
            color,
            from: at,
            to: at,
        }),
        update: (mark, at) => ({ ...mark, to: at }),
    });
    return { ...tool, ...definition };
}

export const noShapes: readonly ShapeTool[] = [];

export function shapePath(mark: ShapeMark, tools: readonly ShapeTool[]): string | undefined {
    const tool = tools.find(({ name }) => name === mark.shape);
    const points = tool?.outline(mark);
    if (!points?.length) return undefined;
    return (
        points.map(({ x, y }, index) => `${index ? 'L' : 'M'}${x} ${y}`).join('') +
        (tool?.closed === false ? '' : 'Z')
    );
}
