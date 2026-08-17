// <RichTextField /> — a lazy "tap to edit" rich-text field. It shows the stored HTML
// read-only until tapped; tapping mounts a focused <RichTextEditor /> (with its toolbar)
// and, on a settled blur, reverts to the read-only display. Only the focused field runs a
// live Froala WebView — so a form with many fields (question + options) never mounts more
// than one editor at a time, and only ONE toolbar is ever visible (the focused field's).
//
// The read-only display is supplied by the consumer via `renderDisplay` (reuse the
// module's own inline HTML renderer) so this core component stays theme/renderer-agnostic.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { RichTextEditor } from './RichTextEditor';
import type { RichTextEditorTokens } from './types';

// Coordinates a set of RichTextFields so only ONE is active (an editor with its toolbar)
// at a time. Each editor is its own WebView, so focusing field B does NOT blur field A's
// WebView — without this, tapping between fields would leave several toolbars open. Wrap
// the fields (question + options) in <RichTextFieldGroup> and activation of one collapses
// the rest. Fields used outside a group fall back to self-managing their active state.
interface GroupCtx {
  activeId: string | null;
  setActiveId: Dispatch<SetStateAction<string | null>>;
}
const RichTextFieldGroupContext = createContext<GroupCtx | null>(null);

export const RichTextFieldGroup = ({ children }: { children: ReactNode }): JSX.Element => {
  const [activeId, setActiveId] = useState<string | null>(null);
  return (
    <RichTextFieldGroupContext.Provider value={{ activeId, setActiveId }}>
      {children}
    </RichTextFieldGroupContext.Provider>
  );
};

export interface RichTextFieldProps {
  /** Controlled HTML value. */
  value: string;
  /** Fires on every edit with the serialized HTML. */
  onChange: (html: string) => void;
  /** Shown in the read-only box (and the editor) when empty. */
  placeholder?: string;
  tokens?: RichTextEditorTokens;
  hiddenTools?: string[];
  onRequestImage?: () => Promise<string | null>;
  /** Render the stored HTML for the inactive state — reuse the module's inline renderer. */
  renderDisplay: (html: string) => ReactNode;
  /** Style for the tappable read-only box (make it look like the field it replaces). */
  displayStyle?: StyleProp<ViewStyle>;
  /** Text style for the empty-state placeholder (pass the module font for a 1:1 match). */
  placeholderStyle?: StyleProp<TextStyle>;
  /** Height of the editor while active. Falls back to <RichTextEditor>'s default. */
  editorHeight?: number;
  editorStyle?: StyleProp<ViewStyle>;
}

// Grace period so a transient blur→refocus (e.g. after a tool-sheet applies and the editor
// re-focuses) does not collapse the field. A real tap-away has no cancelling refocus.
const BLUR_GRACE_MS = 150;

export const RichTextField = ({
  value,
  onChange,
  placeholder,
  tokens,
  hiddenTools,
  onRequestImage,
  renderDisplay,
  displayStyle,
  placeholderStyle,
  editorHeight,
  editorStyle,
}: RichTextFieldProps): JSX.Element => {
  const id = useId();
  const group = useContext(RichTextFieldGroupContext);
  // Uncontrolled fallback when used outside a <RichTextFieldGroup>.
  const [selfActive, setSelfActive] = useState(false);
  const active = group ? group.activeId === id : selfActive;
  const deactivateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (deactivateTimer.current) {
      clearTimeout(deactivateTimer.current);
      deactivateTimer.current = null;
    }
  }, []);

  const activate = useCallback(() => {
    clearTimer();
    if (group) group.setActiveId(id);
    else setSelfActive(true);
  }, [clearTimer, group, id]);

  const deactivate = useCallback(() => {
    if (group) group.setActiveId((cur) => (cur === id ? null : cur));
    else setSelfActive(false);
  }, [group, id]);

  useEffect(() => clearTimer, [clearTimer]);
  // If another field takes over (this one goes inactive), cancel any pending deactivate so
  // a stale timer can't clear the new active field.
  useEffect(() => {
    if (!active) clearTimer();
  }, [active, clearTimer]);

  const handleBlur = useCallback(() => {
    clearTimer();
    deactivateTimer.current = setTimeout(deactivate, BLUR_GRACE_MS);
  }, [clearTimer, deactivate]);

  const handleFocus = useCallback(() => clearTimer(), [clearTimer]);

  if (active) {
    return (
      <RichTextEditor
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        tokens={tokens}
        hiddenTools={hiddenTools}
        onRequestImage={onRequestImage}
        autoFocus
        height={editorHeight}
        style={editorStyle as ViewStyle}
        onFocus={handleFocus}
        onBlur={handleBlur}
      />
    );
  }

  const mutedSoft = tokens?.colors.mutedSoft ?? '#6E6E68';
  return (
    <Pressable style={displayStyle} onPress={activate}>
      {value && value.replace(/<[^>]+>/g, '').trim() ? (
        renderDisplay(value)
      ) : (
        <View>
          <Text style={[styles.placeholder, { color: mutedSoft }, placeholderStyle]}>
            {placeholder ?? ''}
          </Text>
        </View>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  placeholder: { fontSize: 14 },
});
