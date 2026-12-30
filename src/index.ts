import type { ShapeMark, ShapeTool } from './core/shapes.js';

export { defineShape, type ShapeMark, type ShapeTool } from './core/shapes.js';

export type Point = { x: number; y: number };
export type CanvasSize = { width: number; height: number };

type MarkPropsByKind = {
    draw: { color: string; points: Point[] };
    arrow: { color: string; from: Point; to: Point };
    circle: { color: string; from: Point; to: Point };
    shape: Omit<ShapeMark, 'kind'>;
    label: { color: string; at: Point; text: string; size: number };
};

export type MarkKind = keyof MarkPropsByKind;
export type BuiltInTool = Exclude<MarkKind, 'shape'>;
export type AnnotationTool = BuiltInTool | `shape:${string}`;
export type MarkProps<Kind extends MarkKind> = MarkPropsByKind[Kind];

/** All coordinates and sizes are in the source image's pixels. */
export type Mark<Kind extends MarkKind = MarkKind> = {
    [Tool in Kind]: { kind: Tool } & MarkProps<Tool>;
}[Kind];

/** An editable drawing stored separately from its source image. */
export type Markup = CanvasSize & { marks: Mark[] };

export const MAX_ZOOM = 5;
/** How closely the photo is being looked at, and the photo point in the middle of the frame. */
export type Zoom = { zoom: number; centre: Point };

/** Where the photo sits in its frame. It never leaves a gap that it could fill. */
export function place(frame: CanvasSize, canvas: CanvasSize, { zoom, centre }: Zoom) {
    const scale = zoom * Math.min(frame.width / canvas.width, frame.height / canvas.height);
    const along = (room: number, size: number, middle: number) =>
        size <= room ? (room - size) / 2 : Math.max(room - size, Math.min(room / 2 - middle, 0));
    return {
        scale,
        left: along(frame.width, canvas.width * scale, centre.x * scale),
        top: along(frame.height, canvas.height * scale, centre.y * scale),
    };
}

/** How far to zoom for the photo to cover its frame. */
export function fill(frame: CanvasSize, canvas: CanvasSize) {
    const [across, down] = [frame.width / canvas.width, frame.height / canvas.height];
    return Math.min(Math.max(across, down) / Math.min(across, down), MAX_ZOOM);
}

/** Two fingers: `under` is the photo point that stays between them as they spread and move. */
export function pinch(
    frame: CanvasSize,
    canvas: CanvasSize,
    zoom: number,
    under: Point,
    middle: Point,
): Zoom {
    const next = Math.max(1, Math.min(zoom, MAX_ZOOM));
    const { scale } = place(frame, canvas, { zoom: next, centre: under });
    return {
        zoom: next,
        centre: {
            x: under.x + (frame.width / 2 - middle.x) / scale,
            y: under.y + (frame.height / 2 - middle.y) / scale,
        },
    };
}

export const lineWidth = ({ width, height }: CanvasSize) => Math.max(width, height) * 0.007;
export const fontSize = ({ width, height }: CanvasSize) => Math.max(width, height) * 0.045;

/** Curves through the midpoints, which hides the corners between touches. A lone tap leaves a dot. */
export function linePath(points: readonly Point[]) {
    const first = points[0];
    if (!first) return '';
    let path = `M${first.x} ${first.y}`;
    if (points.length === 1) return path + 'h0.01';

    const last = points.length - 1;
    for (let index = 1; index < last; index++) {
        const point = points[index];
        const next = points[index + 1];
        path += `Q${point.x} ${point.y} ${(point.x + next.x) / 2} ${(point.y + next.y) / 2}`;
    }
    return path + `L${points[last].x} ${points[last].y}`;
}

/** The head scales with the line but never swallows a short arrow. */
export function arrowPath(from: Point, to: Point, stroke: number) {
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const head = Math.min(6 * stroke, Math.hypot(to.x - from.x, to.y - from.y) / 2);
    const side = (turn: number) =>
        `${(to.x - head * Math.cos(angle + turn)).toFixed(1)} ${(to.y - head * Math.sin(angle + turn)).toFixed(1)}`;
    return `M${from.x} ${from.y}L${to.x} ${to.y}M${side(0.5)}L${to.x} ${to.y}L${side(-0.5)}`;
}

/** Light inks need a dark edge to be read; the rest get a light one. */
export const outlineFor = (color: string) =>
    ['#FFFFFF', '#FFCC1A'].includes(color.toUpperCase()) ? '#1C211F' : '#FFFFFF';

/** Turns a rough hand-drawn ring into a true oval, and takes the shake out of anything else. */
export function tidy(color: string, points: Point[], canvas: CanvasSize): Mark {
    const { left, top, right, bottom } = bounds({ kind: 'draw', color, points }, canvas);
    const [rx, ry] = [(right - left) / 2, (bottom - top) / 2];
    const [first, last] = [points[0], points[points.length - 1]];
    const closes = Math.hypot(first.x - last.x, first.y - last.y) < 0.8 * Math.min(rx, ry);
    if (points.length >= 8 && closes) {
        const strays = points.map(({ x, y }) =>
            Math.abs(Math.hypot((x - left - rx) / rx, (y - top - ry) / ry) - 1),
        );
        if (strays.reduce((a, b) => a + b) / strays.length < 0.15 && Math.max(...strays) < 0.45) {
            return {
                kind: 'circle',
                color,
                from: { x: left, y: top },
                to: { x: right, y: bottom },
            };
        }
    }
    let smooth = points;
    for (let pass = 0; pass < 3; pass++) {
        const before = smooth;
        smooth = before.map((point, index) => {
            const [a, b] = [before[index - 1], before[index + 1]];
            return a && b
                ? {
                      x: (a.x + 2 * point.x + b.x) / 4,
                      y: (a.y + 2 * point.y + b.y) / 4,
                  }
                : point;
        });
    }
    return { kind: 'draw', color, points: smooth };
}

/** Touches arrive far closer together than the line is wide. Fewer look the same and stay within the server's limits. */
function thin(points: Point[], gap: number) {
    let last = points[0];
    return points.filter((point, index) => {
        const keep =
            index === 0 ||
            index === points.length - 1 ||
            Math.hypot(point.x - last.x, point.y - last.y) >= gap;
        if (keep) last = point;
        return keep;
    });
}

/** What gets stored: whole pixels, with labels where they are actually shown. */
export function settle({ width, height, marks }: Markup): Markup | null {
    if (!marks.length) return null;
    const settleLabel = (mark: Mark<'label'>) => {
        const { size, ...at } = placeLabel(mark, { width, height });
        return { ...mark, at: whole(at), size: Math.round(size) };
    };
    const whole = ({ x, y }: Point) => ({ x: Math.round(x), y: Math.round(y) });
    return {
        width: Math.round(width),
        height: Math.round(height),
        marks: marks.map((mark) =>
            mark.kind === 'draw'
                ? {
                      ...mark,
                      points: thin(mark.points, lineWidth({ width, height }) / 4).map(whole),
                  }
                : mark.kind === 'label'
                  ? settleLabel(mark)
                  : { ...mark, from: whole(mark.from), to: whole(mark.to) },
        ),
    };
}

// An emoji may be several characters joined together, but shows as one that is about as wide as two letters.
const emoji =
    // oxlint-disable-next-line no-misleading-character-class -- Skin tone modifiers are matched individually.
    /[\u{1F1E6}-\u{1F1FF}]{2}|[\u{1F000}-\u{1FAFF}\u2190-\u2BFF][\uFE0F\u{1F3FB}-\u{1F3FF}]*(?:\u200D[\u{1F000}-\u{1FAFF}\u2190-\u2BFF][\uFE0F\u{1F3FB}-\u{1F3FF}]*)*/gu;

/** Labels start where the photo was touched, moved only as far as needed to stay on it. */
export function placeLabel(
    { at, text, size }: Pick<Mark<'label'>, 'at' | 'text' | 'size'>,
    canvas: CanvasSize,
) {
    const edge = fontSize(canvas) * 0.4;
    // Bold characters average a little over half as wide as they are tall, thin ones a quarter. Long text shrinks to fit.
    const letters = text.replace(emoji, 'MM');
    const thin = letters.match(/[\s.,:;'!|ijltIf()-]/g)?.length ?? 0;
    const natural = ((letters.length - thin) * 0.6 + thin * 0.28) * size;
    const scale = Math.min(1, (canvas.width - 2 * edge) / natural);
    const clamp = (value: number, low: number, high: number) =>
        Math.max(low, Math.min(value, high));
    return {
        size: size * scale,
        width: natural * scale,
        x: clamp(at.x, edge, canvas.width - edge - natural * scale),
        y: clamp(at.y, size * scale, canvas.height - edge),
    };
}

export function bounds(mark: Mark, canvas: CanvasSize) {
    if (mark.kind === 'label') {
        const { size, width, x, y } = placeLabel(mark, canvas);
        return {
            left: x,
            top: y - size,
            right: x + width,
            bottom: y + size * 0.3,
        };
    }
    const points = mark.kind === 'draw' ? mark.points : [mark.from, mark.to];
    let { x: left, y: top } = points[0];
    let right = left;
    let bottom = top;
    for (let index = 1; index < points.length; index++) {
        const { x, y } = points[index];
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
    }
    return { left, top, right, bottom };
}

function within({ x, y }: Point, mark: Mark, reach: number, canvas: CanvasSize) {
    const { left, top, right, bottom } = bounds(mark, canvas);
    return x > left - reach && x < right + reach && y > top - reach && y < bottom + reach;
}

function touches(
    point: Point,
    mark: Mark,
    reach: number,
    canvas: CanvasSize,
    shapes: readonly ShapeTool[],
) {
    if (!within(point, mark, reach, canvas)) return false;
    if (mark.kind === 'label') return true;
    if (mark.kind === 'circle') {
        // Only the line counts, so what has been circled can still be labelled.
        const { left, top, right, bottom } = bounds(mark, canvas);
        const [rx, ry] = [(right - left) / 2, (bottom - top) / 2];
        const x = point.x - left - rx;
        const y = point.y - top - ry;
        const outside = Math.hypot(x / (rx + reach), y / (ry + reach)) > 1;
        const inside =
            rx > reach && ry > reach && Math.hypot(x / (rx - reach), y / (ry - reach)) < 1;
        return !outside && !inside;
    }
    const shape =
        mark.kind === 'shape' ? shapes.find(({ name }) => name === mark.shape) : undefined;
    const points =
        mark.kind === 'shape'
            ? (shape?.outline(mark) ?? [])
            : mark.kind === 'draw'
              ? mark.points
              : [mark.from, mark.to];
    return points.some((from, index) => {
        const to = points[index + 1] ?? (shape && shape.closed !== false ? points[0] : from);
        const [dx, dy] = [to.x - from.x, to.y - from.y];
        const along = Math.max(
            0,
            Math.min(
                1,
                ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy || 1),
            ),
        );
        return Math.hypot(point.x - from.x - along * dx, point.y - from.y - along * dy) < reach;
    });
}

/** The mark under a finger, newest first. A selected mark can be held anywhere, not just on its line. */
export function markAt(
    point: Point,
    marks: Mark[],
    selected: number | null,
    reach: number,
    canvas: CanvasSize,
    shapes: readonly ShapeTool[] = [],
) {
    if (selected !== null && marks[selected] && within(point, marks[selected], reach, canvas))
        return selected;
    const index = marks.findLastIndex((mark) => touches(point, mark, reach, canvas, shapes));
    return index < 0 ? null : index;
}

export function moveMark(mark: Mark, from: Point, to: Point, canvas: CanvasSize): Mark {
    const shift = ({ x, y }: Point) => ({
        x: x + to.x - from.x,
        y: y + to.y - from.y,
    });
    if (mark.kind === 'draw') return { ...mark, points: mark.points.map(shift) };
    // Start from where the label is shown, which may not be where it was first put.
    if (mark.kind === 'label') return { ...mark, at: shift(placeLabel(mark, canvas)) };
    return { ...mark, from: shift(mark.from), to: shift(mark.to) };
}

/** Where a mark can be pulled to change its shape or size. Drawings can only be moved. */
export function handleOf(mark: Mark, canvas: CanvasSize): Point | null {
    if (mark.kind === 'draw') return null;
    if (mark.kind !== 'label') return mark.to;
    // Clear of the words, so that small labels can still be picked up.
    const { right, bottom } = bounds(mark, canvas);
    const gap = 3 * lineWidth(canvas);
    return { x: right + gap, y: bottom + gap };
}

export function reshape(mark: Mark, from: Point, to: Point, canvas: CanvasSize): Mark {
    if (mark.kind === 'draw') return mark;
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    if (mark.kind !== 'label') return { ...mark, to: { x: mark.to.x + dx, y: mark.to.y + dy } };
    const { left, top, right, bottom } = bounds(mark, canvas);
    const [width, height] = [right - left, bottom - top];
    // How far the pull goes along the label's diagonal. Its top left corner stays put.
    const growth = 1 + (dx * width + dy * height) / (width * width + height * height);
    const size = Math.max(
        fontSize(canvas) * 0.4,
        Math.min(
            placeLabel(mark, canvas).size * growth,
            Math.min(canvas.width, canvas.height) * 0.6,
        ),
    );
    return { ...mark, size, at: { x: left, y: top + size } };
}

/** For a preview cropped to a square: leaves out labels that the crop would cut through. */
export function squareMarks(markup: Markup): Markup {
    const side = Math.min(markup.width, markup.height);
    const [x, y] = [(markup.width - side) / 2, (markup.height - side) / 2];
    return {
        ...markup,
        marks: markup.marks.filter((mark) => {
            if (mark.kind !== 'label') return true;
            const { left, top, right, bottom } = bounds(mark, markup);
            return left >= x && right <= x + side && top >= y && bottom <= y + side;
        }),
    };
}
