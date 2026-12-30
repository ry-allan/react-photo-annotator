import type { ReactNode } from 'react';
import {
    ActivityIndicator,
    Image,
    KeyboardAvoidingView,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
    useColorScheme,
    type ImageSourcePropType,
    type StyleProp,
    type ViewStyle,
} from 'react-native';

import { MAX_ZOOM, type CanvasSize, type Markup } from '../index.js';
import {
    usePhotoMarkupEditor,
    type PhotoMarkupEditor,
    type PhotoMarkupEditorOptions,
} from '../core/editor.js';
import { Marks, type MarksProps } from './overlay.js';
import { annotationColors, type AnnotationColor } from '../core/palette.js';

export type PhotoAnnotatorCanvasProps = {
    source: ImageSourcePropType;
    editor: PhotoMarkupEditor;
    style?: StyleProp<ViewStyle>;
    accessibilityLabel?: string;
    accessibilityHint?: string;
    cornerRadius?: number;
    loadingColor?: string;
    renderMark?: MarksProps['renderMark'];
};

export function PhotoAnnotatorCanvas({
    source,
    editor,
    style,
    accessibilityLabel = 'Photo being annotated',
    accessibilityHint,
    cornerRadius = 0,
    loadingColor,
    renderMark,
}: PhotoAnnotatorCanvasProps) {
    const { left, top, scale, zoom, viewBox } = editor.viewport;
    const { preview } = editor;
    const transform = zoom / MAX_ZOOM;
    return (
        <View
            accessible={!!preview}
            accessibilityRole="image"
            accessibilityLabel={accessibilityLabel}
            accessibilityHint={accessibilityHint}
            style={[styles.canvas, style]}
            {...editor.stageProps}
        >
            {preview && scale ? (
                <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                    {/* Decode at full zoom so a small initial frame does not soften the photo. */}
                    <Image
                        source={source}
                        accessible={false}
                        style={{
                            position: 'absolute',
                            left,
                            top,
                            borderRadius: cornerRadius / transform,
                            transformOrigin: 'top left',
                            transform: [{ scale: transform }],
                            width: (preview.width * scale) / transform,
                            height: (preview.height * scale) / transform,
                        }}
                    />
                    <Marks
                        markup={preview}
                        selected={editor.selected}
                        viewBox={viewBox}
                        renderMark={renderMark}
                        shapes={editor.shapes}
                    />
                </View>
            ) : (
                <ActivityIndicator accessibilityLabel="Opening photo" color={loadingColor} />
            )}
        </View>
    );
}

export type PhotoAnnotatorControls = {
    editor: PhotoMarkupEditor;
    save: () => void;
};

export type PhotoAnnotatorProps = Omit<PhotoMarkupEditorOptions, 'canvas'> & {
    source: ImageSourcePropType;
    canvas: CanvasSize;
    colors?: readonly AnnotationColor[];
    onSave: (markup: Markup | null) => void;
    renderControls?: (controls: PhotoAnnotatorControls) => ReactNode;
    renderMark?: MarksProps['renderMark'];
    style?: StyleProp<ViewStyle>;
    keyboardVerticalOffset?: number;
};

/** A self-contained drawing surface and toolbar. Use a React key when changing photos. */
export function PhotoAnnotator({
    source,
    canvas,
    onSave,
    colors = annotationColors,
    renderControls,
    renderMark,
    style,
    keyboardVerticalOffset,
    initialColor = colors[0]?.value,
    ...options
}: PhotoAnnotatorProps) {
    const editor = usePhotoMarkupEditor({ ...options, canvas, initialColor });
    const save = () => onSave(editor.finishMarkup());
    return (
        <KeyboardAvoidingView
            behavior="padding"
            keyboardVerticalOffset={keyboardVerticalOffset}
            style={[styles.root, style]}
        >
            <PhotoAnnotatorCanvas source={source} editor={editor} renderMark={renderMark} />
            {renderControls ? (
                renderControls({ editor, save })
            ) : (
                <Controls editor={editor} save={save} colors={colors} />
            )}
        </KeyboardAvoidingView>
    );
}

function Controls({
    editor,
    save,
    colors,
}: PhotoAnnotatorControls & { colors: readonly AnnotationColor[] }) {
    const dark = useColorScheme() === 'dark';
    const foreground = dark ? '#FFFFFF' : '#171717';
    const selectedBackground = dark ? '#315279' : '#DBEDFF';
    const labelText = editor.labelText;

    return (
        <View style={[styles.controls, { backgroundColor: dark ? '#202020' : '#F5F5F5' }]}>
            {labelText !== null && (
                <TextInput
                    autoFocus
                    accessibilityLabel="Label text"
                    placeholder="Type a label"
                    placeholderTextColor={dark ? '#BDBDBD' : '#666666'}
                    value={labelText}
                    onChangeText={editor.setLabelText}
                    onSubmitEditing={editor.keepLabel}
                    returnKeyType="done"
                    maxLength={60}
                    style={[styles.input, { color: foreground }]}
                />
            )}
            <View accessibilityRole="radiogroup" accessibilityLabel="Tool" style={styles.row}>
                {editor.tools.map(({ tool: kind, label }) => (
                    <Pressable
                        key={kind}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: kind === editor.tool }}
                        style={[
                            styles.button,
                            kind === editor.tool && {
                                backgroundColor: selectedBackground,
                            },
                        ]}
                        onPress={() => editor.chooseTool(kind)}
                    >
                        <Text style={{ color: foreground }}>{label}</Text>
                    </Pressable>
                ))}
            </View>
            <View accessibilityRole="radiogroup" accessibilityLabel="Color" style={styles.row}>
                {colors.map(({ name, value }) => (
                    <Pressable
                        key={value}
                        accessibilityLabel={name}
                        accessibilityRole="radio"
                        accessibilityState={{
                            checked: editor.activeColor === value,
                        }}
                        style={[
                            styles.button,
                            editor.activeColor === value && {
                                backgroundColor: selectedBackground,
                            },
                        ]}
                        onPress={() => editor.chooseColor(value)}
                    >
                        <View
                            style={[
                                styles.swatch,
                                {
                                    backgroundColor: value,
                                    borderColor: foreground,
                                },
                            ]}
                        />
                    </Pressable>
                ))}
            </View>
            <View style={styles.row}>
                <Action
                    label="Undo"
                    color={foreground}
                    onPress={editor.undo}
                    disabled={!editor.canUndo}
                />
                {editor.hasMarks && (
                    <Action
                        label={editor.chosen ? 'Remove selected mark' : 'Clear all'}
                        color={foreground}
                        onPress={editor.chosen ? editor.remove : editor.clear}
                    />
                )}
                {editor.zoomed && (
                    <Action label="Zoom out" color={foreground} onPress={editor.resetZoom} />
                )}
                <Action label="Save annotations" color={foreground} onPress={save} />
            </View>
        </View>
    );
}

function Action({
    label,
    color,
    disabled,
    onPress,
}: {
    label: string;
    color: string;
    disabled?: boolean;
    onPress: () => void;
}) {
    return (
        <Pressable
            accessibilityRole="button"
            disabled={disabled}
            accessibilityState={{ disabled }}
            onPress={onPress}
            style={styles.button}
        >
            <Text style={{ color, opacity: disabled ? 0.45 : 1 }}>{label}</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    canvas: {
        flex: 1,
        overflow: 'hidden',
        justifyContent: 'center',
        alignItems: 'center',
    },
    controls: { padding: 8, gap: 4 },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
    button: {
        minWidth: 44,
        minHeight: 44,
        paddingHorizontal: 8,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 8,
    },
    input: { minHeight: 44, paddingHorizontal: 8 },
    swatch: { width: 22, height: 22, borderRadius: 11, borderWidth: 1 },
});
