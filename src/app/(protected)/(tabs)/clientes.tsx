import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../../auth';
import { apiRequest, explainError } from '../../../api';
import { BrandHeader } from '../../../components/BrandHeader';
import { colors, styles } from '../../../ui';

type Client = { id: number; codigo?: string; nombre: string; tipo_documento?: string; numero_documento?: string; email?: string; telefono?: string };

export default function ClientesScreen() {
  const router = useRouter();
  const { token, session, signOut } = useAuth();
  const [items, setItems] = useState<Client[]>([]);
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const canCreate = Boolean(session?.permisos?.clientes?.crear);
  const canEdit = Boolean(session?.permisos?.clientes?.editar);

  useFocusEffect(useCallback(() => {
    let active = true;
    (async () => {
      setBusy(true); setError('');
      try {
        const params = new URLSearchParams({ page: '1', per_page: '20' });
        if (query) params.set('search', query);
        const response = await apiRequest(`/clientes?${params.toString()}`, token ?? undefined);
        const rows = Array.isArray(response.data) ? response.data : [];
        if (!active) return;
        setItems(rows); setPage(1);
        setLastPage(Number(response.meta?.last_page ?? 1));
        setTotal(Number(response.meta?.total ?? rows.length));
      } catch (err) {
        if (active) setError(explainError(err));
      } finally { if (active) setBusy(false); }
    })();
    return () => { active = false; };
  }, [token, query, refreshKey]));

  async function loadMore() {
    if (busy || page >= lastPage || !token) return;
    const nextPage = page + 1;
    setBusy(true); setError('');
    try {
      const params = new URLSearchParams({ page: String(nextPage), per_page: '20' });
      if (query) params.set('search', query);
      const response = await apiRequest(`/clientes?${params.toString()}`, token);
      const rows = Array.isArray(response.data) ? response.data : [];
      setItems(current => [...current, ...rows]); setPage(nextPage);
    } catch (err) { setError(explainError(err)); }
    finally { setBusy(false); }
  }

  function applySearch() { setPage(1); setQuery(queryInput.trim()); }
  function openForm(id?: number) {
    router.push({ pathname: '/(protected)/clientes-form', params: id ? { id: String(id) } : {} });
  }

  return <View style={styles.safe}>
    <BrandHeader onSignOut={() => { void signOut(); }} />
    <View style={styles.page}>
      <View style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 10 }}>
        <Text style={styles.eyebrow}>MÓDULO</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[styles.title, { marginTop: 3 }]}>Clientes</Text>
          {canCreate && <Pressable onPress={() => openForm()} style={[styles.button, { minHeight: 40, marginTop: 0 }]}><Text style={styles.buttonText}>+ Nuevo</Text></Pressable>}
        </View>
        <Text style={styles.muted}>{total} clientes activos</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          <TextInput value={queryInput} onChangeText={setQueryInput} onSubmitEditing={applySearch} returnKeyType="search" placeholder="Nombre, documento o correo" placeholderTextColor={colors.muted} style={[styles.input, { flex: 1, paddingVertical: 10 }]} />
          <Pressable onPress={applySearch} style={[styles.button, { marginTop: 0, minHeight: 44 }]}><Text style={styles.buttonText}>Buscar</Text></Pressable>
        </View>
        {!!error && <Text style={styles.error}>{error}</Text>}
      </View>
      {busy && page === 1 ? <ActivityIndicator color={colors.blue} style={{ marginTop: 28 }} /> : <FlatList
        data={items}
        keyExtractor={item => String(item.id)}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, flexGrow: items.length ? 0 : 1 }}
        refreshControl={<RefreshControl refreshing={busy && page === 1} onRefresh={() => { setPage(1); setRefreshKey(key => key + 1); }} tintColor={colors.blue} />}
        ListEmptyComponent={!error ? <Text style={styles.empty}>No hay clientes para mostrar.</Text> : undefined}
        ListFooterComponent={page < lastPage ? <Pressable disabled={busy} onPress={loadMore} style={[styles.buttonOutline, { alignItems: 'center', marginTop: 4 }]}><Text style={styles.buttonOutlineText}>{busy ? 'Cargando…' : 'Cargar más'}</Text></Pressable> : undefined}
        renderItem={({ item }) => <View style={[styles.card, styles.row, { padding: 15 }]}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.moduleTitle}>{item.nombre || 'Cliente'}</Text>
            <Text style={styles.muted}>{[item.tipo_documento, item.numero_documento].filter(Boolean).join(' · ') || item.codigo || 'Sin documento'}</Text>
            {!!item.email && <Text style={[styles.muted, { fontSize: 11 }]}>{item.email}</Text>}
          </View>
          {canEdit && <Pressable accessibilityRole="button" accessibilityLabel={`Editar ${item.nombre}`} onPress={() => openForm(item.id)} style={{ borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#EFF6FF' }}><Text style={{ color: colors.blue, fontWeight: '800', fontSize: 12 }}>Editar</Text></Pressable>}
        </View>}
      />}
      {!canCreate && <Text style={styles.apiHint}>Tu usuario no tiene permiso para crear clientes.</Text>}
    </View>
  </View>;
}
