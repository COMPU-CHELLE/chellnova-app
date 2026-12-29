import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../../auth';
import { apiRequest, explainError } from '../../../api';
import { BrandHeader } from '../../../components/BrandHeader';
import { colors, styles } from '../../../ui';

export default function CotizacionesScreen() {
  const router = useRouter(); const { token, session, signOut } = useAuth();
  const [items, setItems] = useState<any[]>([]); const [queryInput, setQueryInput] = useState(''); const [query, setQuery] = useState('');
  const [page, setPage] = useState(1); const [lastPage, setLastPage] = useState(1); const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true); const [error, setError] = useState(''); const [reload, setReload] = useState(0);
  const canCreate = Boolean(session?.permisos?.cotizaciones?.crear); const canEdit = Boolean(session?.permisos?.cotizaciones?.editar);
  useFocusEffect(useCallback(() => { let active = true; (async () => { setBusy(true); setError(''); try {
    const q = new URLSearchParams({ page: '1', per_page: '15' }); if (query) q.set('search', query);
    const res = await apiRequest(`/cotizaciones?${q}`, token ?? undefined); const rows = Array.isArray(res.data) ? res.data : [];
    if (active) { setItems(rows); setPage(1); setLastPage(Number(res.meta?.last_page ?? 1)); setTotal(Number(res.meta?.total ?? rows.length)); }
  } catch (e) { if (active) { setItems([]); setError(explainError(e)); } } finally { if (active) setBusy(false); } })(); return () => { active = false; }; }, [token, query, reload]));
  async function more() { if (!token || busy || page >= lastPage) return; setBusy(true); try { const q = new URLSearchParams({ page: String(page + 1), per_page: '15' }); if (query) q.set('search', query); const res = await apiRequest(`/cotizaciones?${q}`, token); setItems(rows => [...rows, ...(Array.isArray(res.data) ? res.data : [])]); setPage(page + 1); } catch (e) { setError(explainError(e)); } finally { setBusy(false); } }
  return <View style={styles.safe}><BrandHeader onSignOut={() => { void signOut(); }} /><View style={styles.page}>
    <View style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 10 }}><Text style={styles.eyebrow}>MÓDULO</Text><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={[styles.title, { marginTop: 3 }]}>Cotizaciones</Text>{canCreate && <Pressable onPress={() => router.push('/(protected)/cotizacion-form')} style={[styles.button, { minHeight: 40, marginTop: 0 }]}><Text style={styles.buttonText}>+ Nueva</Text></Pressable>}</View>
      <Text style={styles.muted}>{total} cotizaciones activas</Text><View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}><TextInput value={queryInput} onChangeText={setQueryInput} onSubmitEditing={() => setQuery(queryInput.trim())} returnKeyType="search" placeholder="Número o cliente" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, paddingVertical: 10 }]} /><Pressable onPress={() => setQuery(queryInput.trim())} style={[styles.button, { marginTop: 0, minHeight: 44 }]}><Text style={styles.buttonText}>Buscar</Text></Pressable></View>{!!error && <Text style={styles.error}>{error}</Text>}</View>
    {busy && page === 1 ? <ActivityIndicator color={colors.blue} style={{ marginTop: 28 }} /> : <FlatList data={items} keyExtractor={item => String(item.id)} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, flexGrow: items.length ? 0 : 1 }} refreshControl={<RefreshControl refreshing={busy && page === 1} onRefresh={() => setReload(k => k + 1)} tintColor={colors.blue} />} ListEmptyComponent={!error ? <Text style={styles.empty}>No hay cotizaciones para mostrar.</Text> : undefined} ListFooterComponent={page < lastPage ? <Pressable disabled={busy} onPress={more} style={[styles.buttonOutline, { alignItems: 'center' }]}><Text style={styles.buttonOutlineText}>{busy ? 'Cargando…' : 'Cargar más'}</Text></Pressable> : undefined} renderItem={({ item }) => {
      const pending = (item.details ?? []).reduce((sum: number, line: any) => sum + Number(line.quantity_pending ?? 0), 0);
      return <View style={[styles.card, { padding: 15 }]}><Pressable onPress={() => router.push({ pathname: '/(protected)/cotizacion-detalle', params: { id: String(item.id) } })}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={styles.moduleTitle}>COT {item.number}</Text><Text style={{ color: colors.navy, fontWeight: '800' }}>{new Date(`${item.date}T12:00:00`).toLocaleDateString('es-CO')}</Text></View><Text style={styles.muted}>{item.customer?.name ?? 'Cliente'}</Text><Text style={[styles.muted, { marginTop: 8 }]}>{(item.details ?? []).length} referencias · {pending > 0 ? `${pending} unidades pendientes` : 'Facturada'}</Text></Pressable>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>{pending > 0 && <Pressable onPress={() => router.push({ pathname: '/(protected)/factura-form', params: { codord: String(item.id) } })} style={[styles.button, { flex: 1, marginTop: 0, minHeight: 40 }]}><Text style={styles.buttonText}>Facturar pendientes</Text></Pressable>}{canEdit && item.editable && <Pressable onPress={() => router.push({ pathname: '/(protected)/cotizacion-form', params: { id: String(item.id) } })} style={[styles.buttonOutline, { justifyContent: 'center', minHeight: 40 }]}><Text style={styles.buttonOutlineText}>Editar</Text></Pressable>}</View>
      </View>;
    }} />}
  </View></View>;
}
