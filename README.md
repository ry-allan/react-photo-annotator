# React Photo Annotator

Editable photo annotations for React Native and React web. Add freehand strokes, arrows, ellipses, and text labels with a ready-made editor, composable SVG shapes, or your own interface.

Both platforms use the same annotation JSON, so a drawing made on a phone can be reopened and edited in a browser. Annotations are stored separately from the original image.

![Photo with freehand, arrow, circle, label, and triangle annotations](https://raw.githubusercontent.com/ry-allan/react-photo-annotator/main/docs/images/photo-annotator-example-aligned.png)

## Installation

```sh
pnpm add react-photo-annotator
```

React Native apps also need `react-native-svg`; use versions compatible with your Expo SDK. Web apps need React DOM. The core and web entry points can be used without React Native.

## React Native

```tsx
import { useState } from 'react';
import { View } from 'react-native';
import type { Markup } from 'react-photo-annotator';
import { PhotoAnnotator } from 'react-photo-annotator/react-native';

export function PhotoEditor({ uri }: { uri: string }) {
    const [markup, setMarkup] = useState<Markup | null>(null);
    return (
        <View style={{ flex: 1 }}>
            <PhotoAnnotator
                source={{ uri }}
                canvas={{ width: 1600, height: 1200 }}
                initialMarkup={markup}
                onSave={setMarkup}
            />
        </View>
    );
}
```

Give the parent a measured height or flex layout. Compute `canvas` from the original photo metadata or `Image.getSize()` before mounting. The native editor supports pinch-to-zoom and zoom reset.

## React web

```tsx
import { useState } from 'react';
import type { Markup } from 'react-photo-annotator';
import { PhotoAnnotator } from 'react-photo-annotator/web';

export function PhotoEditor({ url }: { url: string }) {
    const [markup, setMarkup] = useState<Markup | null>(null);
    return (
        <PhotoAnnotator
            source={url}
            canvas={{ width: 1600, height: 1200 }}
            initialMarkup={markup}
            onSave={setMarkup}
            style={{ maxWidth: 720 }}
        />
    );
}
```

Mount the interactive editor in a client component when your framework distinguishes server and client components. Mouse and touch are supported. Ctrl/Cmd+Z undoes an edit; Delete or Backspace removes the selected mark.

## Editor props

`canvas` contains the source image's positive width and height in pixels. Display size can change without changing the saved coordinates.

| Prop             | Behavior                                                              |
| ---------------- | --------------------------------------------------------------------- |
| `source`         | React Native image source or web image URL                            |
| `initialMarkup`  | Previously saved annotations for this editing session                 |
| `initialTool`    | `'draw'`, `'arrow'`, `'circle'`, or `'label'`; defaults to `'circle'` |
| `initialColor`   | Starting ink color                                                    |
| `colors`         | Palette entries shaped as `{ name: string; value: string }`           |
| `onSave`         | Receives normalized markup, or `null` for an empty drawing            |
| `renderControls` | Replaces the toolbar with custom platform controls                    |
| `renderMark`     | Overrides a mark's SVG rendering without changing its saved data      |
| `style`          | Styles the outer editor container                                     |

Web also accepts `className`. Native accepts `keyboardVerticalOffset`, `onTouchStart`, and `onFeedback`.

Use a React `key` tied to the photo ID when switching images. Your app handles persistence, error feedback, and discard confirmation.

### Styling

Use `className` on web or `style` on either platform for the editor container. The web toolbar uses semantic HTML, so CSS can style its buttons and selected tools:

```tsx
<PhotoAnnotator className="photo-editor" source={url} canvas={canvas} onSave={save} />
```

```css
.photo-editor {
    overflow: hidden;
    border: 1px solid #d9e0e8;
    border-radius: 16px;
    background: white;
}
.photo-editor button {
    padding: 8px 12px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    background: #f8fafc;
}
.photo-editor button[aria-pressed='true'] {
    border-color: #1f7ae0;
    background: #e3f0ff;
}
```

Use `renderControls` for a completely custom toolbar and `renderMark` for custom SVG appearance.

### Custom color palette

The `colors` prop replaces the default palette. Spread `annotationColors` to extend it instead:

```tsx
import { annotationColors, PhotoAnnotator, type AnnotationColor } from 'react-photo-annotator/web';

const colors = [
    ...annotationColors,
    { name: 'Purple', value: '#8B5CF6' },
] satisfies readonly AnnotationColor[];

<PhotoAnnotator
    source={url}
    canvas={{ width: 1600, height: 1200 }}
    colors={colors}
    onSave={saveAnnotations}
/>;
```

The same exports are available from `react-photo-annotator/react-native`. Color names label the controls, and values are stored in the saved marks. `initialColor` defaults to the first palette entry.

### Custom toolbar

```tsx
<PhotoAnnotator
    source={url}
    canvas={{ width: 1600, height: 1200 }}
    onSave={saveAnnotations}
    renderControls={({ editor, save }) => (
        <div role="group" aria-label="Annotation tools">
            <button onClick={() => editor.chooseTool('arrow')}>Point to an area</button>
            <button onClick={() => editor.chooseTool('circle')}>Circle an area</button>
            <button onClick={save}>Apply annotations</button>
        </div>
    )}
/>
```

For a custom layout, pair `PhotoAnnotatorCanvas` with `usePhotoMarkupEditor` on native or `useWebPhotoMarkupEditor` on web.

## Custom drawing tools

Define an outline once and use it on both platforms:

```tsx
import { defineShape } from 'react-photo-annotator';

export const triangle = defineShape({
    name: 'triangle',
    label: 'Triangle',
    outline: ({ from, to }) => [
        { x: (from.x + to.x) / 2, y: from.y },
        { x: to.x, y: to.y },
        { x: from.x, y: to.y },
    ],
});
```

Pass `shapes={[triangle]}` to `PhotoAnnotator`. The toolbar gains a Triangle button; a custom toolbar can call `editor.chooseTool(triangle.tool)` with its literal TypeScript type preserved.

The editor uses the outline for rendering and hit testing and supplies moving, resizing, recoloring, undo, and saving. Set `closed: false` for an open polyline. Keep shape names unique and definitions stable across renders and platforms. Validate custom shape names when accepting external JSON.

## Import shapes and types

Import the built-in shapes from your platform's entry point:

```tsx
// React web
import {
    Arrow,
    Circle,
    Freehand,
    Label,
    MarkupOverlay,
    useMarkupOverlay,
} from 'react-photo-annotator/web';
```

```tsx
// React Native: the same component names are available here
import {
    Arrow,
    Circle,
    Freehand,
    Label,
    MarkupOverlay,
    useMarkupOverlay,
} from 'react-photo-annotator/react-native';
```

Import custom-tool definitions and shared TypeScript types from the core entry point:

```tsx
import {
    defineShape,
    type Mark,
    type MarkProps,
    type Markup,
    type ShapeMark,
} from 'react-photo-annotator';
```

### Read-only overlays and custom SVG

Place `MarkupOverlay` over an image using its original dimensions, then compose any built-in shapes:

```tsx
<MarkupOverlay width={1600} height={1200}>
    <Freehand
        color="#E5322D"
        points={[
            { x: 100, y: 300 },
            { x: 180, y: 260 },
            { x: 260, y: 290 },
        ]}
    />
    <Arrow from={{ x: 900, y: 180 }} to={{ x: 740, y: 285 }} color="#1F7AE0" />
    <Circle from={{ x: 390, y: 290 }} to={{ x: 750, y: 510 }} color="#E5322D" />
    <Label at={{ x: 450, y: 560 }} text="Check seal" size={72} color="#E5322D" />
</MarkupOverlay>
```

Set `fit` to match the image's `contain` or `cover` layout. Use DOM SVG nodes on web and `react-native-svg` nodes on native. `useMarkupOverlay()` provides image dimensions and computed stroke width. On native, `<Marks markup={saved} />` renders a complete saved drawing.

## Save and reopen a drawing

Save the value from `onSave` alongside the original image or its ID. The value is editable annotation data, and `null` means the drawing is empty. To reopen it, pass the original image as `source` and the saved data as `initialMarkup`. Use the original image dimensions for `canvas` on both platforms. If the drawing uses custom shapes, register the same shape definitions when reopening it.

```json
{
    "width": 1600,
    "height": 1200,
    "marks": [
        {
            "kind": "arrow",
            "color": "#1F7AE0",
            "from": { "x": 900, "y": 180 },
            "to": { "x": 740, "y": 285 }
        },
        {
            "kind": "label",
            "color": "#E5322D",
            "at": { "x": 450, "y": 560 },
            "text": "Check seal",
            "size": 72
        }
    ]
}
```

Coordinates start at the source image's top-left corner. Import `Markup` for a complete drawing, `Mark` for the discriminated union, or `Mark<'arrow'>` for a specific mark. Custom shapes use `ShapeMark<'triangle'>`.

Validate external JSON before rendering or storing it. Cropping, rotating, or resizing the source image may require transforming its coordinates. The package saves editable JSON; flattened image export is left to the host app.

## Bundling and performance

Named ESM exports, separate platform entry points, and `sideEffects: false` support tree shaking. Unchanged marks are reused while drawing. Treat markup and point arrays as immutable so renderers can detect changes efficiently.
