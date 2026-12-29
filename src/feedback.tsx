import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from './ui';

type FeedbackKind = 'success' | 'error' | 'info';
type FeedbackMessage = { kind: FeedbackKind; title: string; message?: string; id: number };
type FeedbackContextValue = { notify: (kind: FeedbackKind, title: string, message?: string) => void };

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

function FeedbackToast({ feedback, onDismiss }: { feedback: FeedbackMessage | null; onDismiss: () => void }) {
  const insets = useSafeAreaInsets();
  if (!feedback) return null;

  const palette = feedback.kind === 'success'
    ? { background: '#ECFDF3', border: '#86EFAC', title: '#166534' }
    : feedback.kind === 'error'
      ? { background: '#FFF1F0', border: '#FDA29B', title: '#B42318' }
      : { background: '#EFF6FF', border: '#93C5FD', title: colors.blue };

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: Math.max(12, insets.top + 8), left: 14, right: 14, zIndex: 1000, elevation: 12 }}>
      <Pressable
        accessibilityRole="alert"
        onPress={onDismiss}
        style={{ backgroundColor: palette.background, borderColor: palette.border, borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 13, shadowColor: '#0F172A', shadowOpacity: 0.14, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } }}
      >
        <Text style={{ color: palette.title, fontSize: 14, fontWeight: '800' }}>{feedback.title}</Text>
        {!!feedback.message && <Text style={{ color: colors.navy, fontSize: 13, lineHeight: 19, marginTop: 3 }}>{feedback.message}</Text>}
      </Pressable>
    </View>
  );
}

export function FeedbackProvider({ children }: PropsWithChildren) {
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismiss = useCallback(() => setFeedback(null), []);
  const notify = useCallback((kind: FeedbackKind, title: string, message?: string) => {
    if (timer.current) clearTimeout(timer.current);
    setFeedback({ kind, title, message, id: Date.now() });
    timer.current = setTimeout(() => setFeedback(null), 4500);
  }, []);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return (
    <FeedbackContext.Provider value={{ notify }}>
      <View style={{ flex: 1 }}>
        {children}
        <FeedbackToast feedback={feedback} onDismiss={dismiss} />
      </View>
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  const context = useContext(FeedbackContext);
  if (!context) throw new Error('useFeedback debe usarse dentro de FeedbackProvider.');
  return context;
}
