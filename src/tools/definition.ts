import type { AnnotationTool, CanvasSize, Mark, MarkKind, Point } from '../index.js';

type Begin = { at: Point; color: string; canvas: CanvasSize };

export type ToolDefinition = {
    tool: AnnotationTool;
    label: string;
    begin: (input: Begin) => Mark;
    advance: (mark: Mark, at: Point) => Mark;
};

export function defineTool<const Name extends AnnotationTool, const Kind extends MarkKind>({
    tool,
    label,
    kind,
    begin,
    update,
}: {
    tool: Name;
    label: string;
    kind: Kind;
    begin: (input: Begin) => Extract<Mark, { kind: Kind }>;
    update: (mark: Extract<Mark, { kind: Kind }>, at: Point) => Extract<Mark, { kind: Kind }>;
}) {
    const matches = (mark: Mark): mark is Extract<Mark, { kind: Kind }> => mark.kind === kind;
    return {
        tool,
        label,
        begin,
        advance: (mark: Mark, at: Point) => (matches(mark) ? update(mark, at) : mark),
    };
}
