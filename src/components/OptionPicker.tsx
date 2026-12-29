import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { colors, styles } from '../ui';
export type PickerOption = { value: string; label: string };
export function OptionPicker({ label, value, options, onChange, placeholder = 'Seleccionar' }: { label: string; value: string; options: PickerOption[]; onChange: (value: string) => void; placeholder?: string }) {
  const [open, setOpen] = useState(false); const [query, setQuery] = useState('');
  const normalizedQuery = query.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
  const matching = useMemo(() => {
    if (normalizedQuery.length < 2) return [];
    return options.filter(x => `${x.label} ${x.value}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().includes(normalizedQuery));
  }, [options, normalizedQuery]);
  const filtered = matching.slice(0, 60);
  const selected = options.find(x => String(x.value) === String(value));
  return <View style={{ marginBottom: 12 }}><Text style={[styles.label, { marginTop: 7 }]}>{label}</Text><Pressable onPress={() => { setQuery(''); setOpen(true); }} style={[styles.input, { minHeight: 48, justifyContent: 'center' }]}><Text style={{ color: selected ? colors.navy : colors.muted }}>{selected?.label ?? placeholder}</Text></Pressable>
    <Modal visible={open} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setOpen(false)}><View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0F172A66' }}><Pressable onPress={() => setOpen(false)} style={{ flex: 1 }} /><View style={{ height: '75%', backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18 }}><Text style={[styles.title, { fontSize: 19, marginTop: 0 }]}>{label}</Text><TextInput value={query} onChangeText={setQuery} placeholder="Escribe para buscar" placeholderTextColor={colors.muted} autoFocus autoCapitalize="none" autoCorrect={false} style={[styles.input, { marginVertical: 10 }]} /><FlatList data={filtered} keyExtractor={x => String(x.value)} keyboardShouldPersistTaps="handled" ListEmptyComponent={<Text style={styles.empty}>{normalizedQuery.length < 2 ? 'Escribe al menos 2 caracteres para buscar.' : 'No hay opciones que coincidan.'}</Text>} ListHeaderComponent={matching.length > 60 ? <Text style={styles.muted}>Se muestran 60 de {matching.length} resultados. Escribe más para precisar.</Text> : undefined} renderItem={({ item }) => <Pressable onPress={() => { onChange(String(item.value)); setOpen(false); }} style={{ paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.border }}><Text style={{ color: colors.navy }}>{item.label}</Text></Pressable>} /><Pressable onPress={() => setOpen(false)} style={[styles.buttonOutline, { alignItems: 'center', marginTop: 10 }]}><Text style={styles.buttonOutlineText}>Cerrar</Text></Pressable></View></View></Modal>
  </View>;
}
