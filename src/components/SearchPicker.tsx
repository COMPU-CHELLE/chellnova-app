import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { explainError } from '../api';
import { colors, styles } from '../ui';

type Props<T> = {
  label: string;
  placeholder?: string;
  /** Texto del elemento ya elegido (se muestra en el campo). */
  selectedLabel?: string;
  disabled?: boolean;
  /** Consulta en el servidor; solo se llama después de escribir al menos 2 caracteres. */
  search: (query: string) => Promise<T[]>;
  itemLabel: (item: T) => string;
  itemKey: (item: T) => string;
  onSelect: (item: T) => void;
};

/**
 * Selector con búsqueda en el servidor. Con catálogos grandes, solo trae resultados
 * después de escribir al menos 2 caracteres.
 */
export function SearchPicker<T>({ label, placeholder = 'Buscar', selectedLabel, disabled, search, itemLabel, itemKey, onSelect }: Props<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  useEffect(() => {
    if (!open) return;

    const current = ++requestId.current;
    const term = query.trim();
    if (term.length < 2) {
      setItems([]);
      setLoading(false);
      setError('');
      return;
    }

    setLoading(true);
    setError('');

    // Espera 350 ms después de la última tecla para no consultar en cada letra
    const timer = setTimeout(async () => {
      try {
        const rows = await search(term);
        if (current === requestId.current) setItems(rows);
      } catch (e) {
        if (current === requestId.current) {
          setItems([]);
          setError(explainError(e));
        }
      } finally {
        if (current === requestId.current) setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
    // `search` cambia de identidad en cada render; solo importa el texto y si está abierto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query]);

  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={[styles.label, { marginTop: 7 }]}>{label}</Text>
      <Pressable
        disabled={disabled}
        onPress={() => { setQuery(''); setOpen(true); }}
        style={[styles.input, { minHeight: 48, justifyContent: 'center', opacity: disabled ? 0.6 : 1 }]}
      >
        <Text style={{ color: selectedLabel ? colors.navy : colors.muted }}>{selectedLabel || placeholder}</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0F172A66' }}>
          <Pressable onPress={() => setOpen(false)} style={{ flex: 1 }} />
          <View style={{ height: '75%', backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18 }}>
            <Text style={[styles.title, { fontSize: 19, marginTop: 0 }]}>{label}</Text>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={placeholder}
              placeholderTextColor={colors.muted}
              autoFocus
              autoCapitalize="none"
              style={[styles.input, { marginVertical: 10 }]}
            />
            {loading && <ActivityIndicator color={colors.blue} style={{ marginVertical: 8 }} />}
            {!!error && <Text style={styles.error}>{error}</Text>}
            <FlatList
              data={items}
              keyExtractor={itemKey}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={loading ? undefined : <Text style={styles.empty}>{query.trim().length < 2 ? 'Escribe al menos 2 caracteres para buscar.' : 'Sin resultados.'}</Text>}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => { onSelect(item); setOpen(false); }}
                  style={{ paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.border }}
                >
                  <Text style={{ color: colors.navy }}>{itemLabel(item)}</Text>
                </Pressable>
              )}
            />
            <Pressable onPress={() => setOpen(false)} style={[styles.buttonOutline, { alignItems: 'center', marginTop: 10 }]}>
              <Text style={styles.buttonOutlineText}>Cerrar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}
