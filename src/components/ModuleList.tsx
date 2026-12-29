import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useAuth } from '../auth';
import { apiRequest, explainError } from '../api';
import { BrandHeader } from './BrandHeader';
import { colors, styles } from '../ui';

export type MobileModule = 'clientes' | 'productos' | 'cotizaciones' | 'facturas';

export function ModuleList({ module, title, description }: { module: MobileModule; title: string; description: string }) {
  const { token, signOut } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey(key => key + 1), []);

  useEffect(() => {
    let active = true;
    (async () => {
      setBusy(true); setError('');
      try {
        const response = await apiRequest(`/${module}`, token ?? undefined);
        const payload = response.data;
        const records = Array.isArray(payload) ? payload : (payload?.data ?? payload?.items ?? []);
        if (active) setItems(Array.isArray(records) ? records : []);
      } catch (err) {
        if (active) { setItems([]); setError(explainError(err)); }
      } finally { if (active) setBusy(false); }
    })();
    return () => { active = false; };
  }, [module, token, refreshKey]);

  return <View style={styles.safe}>
    <BrandHeader onSignOut={() => { void signOut(); }} />
    <View style={styles.page}>
      <View style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8 }}>
        <Text style={styles.eyebrow}>MÓDULO</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[styles.title, { marginTop: 3 }]}>{title}</Text>
          <Pressable onPress={refresh} style={styles.buttonOutline}><Text style={styles.buttonOutlineText}>Actualizar</Text></Pressable>
        </View>
        <Text style={styles.muted}>{description}</Text>
        {!!error && <Text style={styles.error}>{error}</Text>}
      </View>
      {busy ? <ActivityIndicator color={colors.blue} style={{ marginTop: 28 }} /> : items.length ? <FlatList
        data={items}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20 }}
        keyExtractor={(item, index) => String(item.id ?? item.codmov ?? item.codigo ?? index)}
        renderItem={({ item }) => <View style={styles.card}>
          <Text style={styles.moduleTitle}>{item.nombre ?? item.razon_social ?? item.descripcion ?? item.numero ?? item.codigo ?? 'Registro'}</Text>
          <Text style={styles.muted}>{item.codigo ?? item.estado ?? item.fecha ?? item.documento ?? ''}</Text>
        </View>}
      /> : !error ? <Text style={styles.empty}>No hay registros para mostrar.</Text> : null}
      {module === 'productos' && <Text style={styles.apiHint}>Las existencias se consultan desde el detalle del producto.</Text>}
    </View>
  </View>;
}
