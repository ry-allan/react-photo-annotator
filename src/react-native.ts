export {
    Arrow,
    Circle,
    Freehand,
    Label,
    MarkupOverlay,
    Marks,
    useMarkupOverlay,
    type MarkupOverlayMetrics,
    type MarkupOverlayProps,
    type MarksProps,
} from './native/overlay.js';
export {
    usePhotoMarkupEditor,
    type MarkupFeedback,
    type PhotoMarkupEditorOptions,
    type PhotoMarkupEditor,
    type PhotoMarkupViewport,
} from './core/editor.js';
export {
    PhotoAnnotator,
    PhotoAnnotatorCanvas,
    type PhotoAnnotatorProps,
    type PhotoAnnotatorCanvasProps,
    type PhotoAnnotatorControls,
} from './native/annotator.js';
export { annotationColors, type AnnotationColor } from './core/palette.js';
