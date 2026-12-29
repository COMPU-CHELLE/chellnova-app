import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../../auth';
import { apiRequest, explainError } from '../../../api';
import { BrandHeader } from '../../../components/BrandHeader';
import { colors, styles } from '../../../ui';

type Product = { id: number; codigo: string; nombre: string; unidad?: string; unidad_nombre?: string; clase_nombre?: string; grupo_nombre?: string; precio_venta?: number; iva?: number; es_servicio?: boolean };
export default function ProductosScreen() {
  const router = useRouter(); const { token, signOut } = useAuth();
  const [items, setItems] = useState<Product[]>([]); const [searchInput, setSearchInput] = useState(''); const [search, setSearch] = useState('');
  const [page, setPage] = useState(1); const [lastPage, setLastPage] = useState(1); const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true); const [error, setError] = useState(''); const [reload, setReload] = useState(0);
  useFocusEffect(useCallback(() => { let active = true; (async () => {
    setBusy(true); setError('');
    try { const q = new URLSearchParams({ page: '1', per_page: '20' }); if (search) q.set('search', search);
      const res = await apiRequest(`/productos?${q}`, token ?? undefined); const rows = Array.isArray(res.data) ? res.data : [];
      if (active) { setItems(rows); setPage(1); setLastPage(Number(res.meta?.last_page ?? 1)); setTotal(Number(res.meta?.total ?? rows.length)); }
    } catch (e) { if (active) { setItems([]); setError(explainError(e)); } } finally { if (active) setBusy(false); }
  })(); return () => { active = false; }; }, [token, search, reload]));
  async function more() { if (!token || busy || page >= lastPage) return; setBusy(true); try {
    const q = new URLSearchParams({ page: String(page + 1), per_page: '20' }); if (search) q.set('search', search);
    const res = await apiRequest(`/productos?${q}`, token); setItems(rows => [...rows, ...(Array.isArray(res.data) ? res.data : [])]); setPage(page + 1);
  } catch (e) { setError(explainError(e)); } finally { setBusy(false); } }
  return <View style={styles.safe}><BrandHeader onSignOut={() => { void signOut(); }} /><View style={styles.page}>
    <View style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 10 }}><Text style={styles.eyebrow}>MÓDULO</Text>
      <Text style={[styles.title, { marginTop: 3 }]}>Productos</Text><Text style={styles.muted}>{total} referencias activas</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}><TextInput value={searchInput} onChangeText={setSearchInput} onSubmitEditing={() => setSearch(searchInput.trim())} returnKeyType="search" placeholder="Código o nombre" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, paddingVertical: 10 }]} />
        <Pressable onPress={() => setSearch(searchInput.trim())} style={[styles.button, { marginTop: 0, minHeight: 44 }]}><Text style={styles.buttonText}>Buscar</Text></Pressable></View>
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
    {busy && page === 1 ? <ActivityIndicator color={colors.blue} style={{ marginTop: 28 }} /> : <FlatList data={items} keyExtractor={item => String(item.id)} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, flexGrow: items.length ? 0 : 1 }}
      refreshControl={<RefreshControl refreshing={busy && page === 1} onRefresh={() => setReload(k => k + 1)} tintColor={colors.blue} />}
      ListEmptyComponent={!error ? <Text style={styles.empty}>No hay productos para mostrar.</Text> : undefined}
      ListFooterComponent={page < lastPage ? <Pressable disabled={busy} onPress={more} style={[styles.buttonOutline, { alignItems: 'center', marginTop: 4 }]}><Text style={styles.buttonOutlineText}>{busy ? 'Cargando…' : 'Cargar más'}</Text></Pressable> : undefined}
      renderItem={({ item }) => <Pressable onPress={() => router.push({ pathname: '/(protected)/producto-detalle', params: { id: String(item.id) } })} style={[styles.card, { padding: 15 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}><View style={{ flex: 1 }}><Text style={styles.moduleTitle}>{item.nombre}</Text><Text style={styles.muted}>{item.codigo}{item.unidad_nombre ? ` · ${item.unidad_nombre}` : ''}</Text></View><Text style={{ color: colors.blue, fontWeight: '900' }}>›</Text></View>
        {!!(item.clase_nombre || item.grupo_nombre) && <Text style={[styles.muted, { marginTop: 6 }]}>{[item.clase_nombre, item.grupo_nombre].filter(Boolean).join(' · ')}</Text>}
        <Text style={[styles.muted, { marginTop: 6 }]}>{item.es_servicio ? 'Servicio' : 'Inventariable'} · IVA {Number(item.iva ?? 0)}%</Text>
      </Pressable>} />}
  </View></View>;
}
