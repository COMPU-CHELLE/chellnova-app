import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '../../../auth';
import { apiRequest, explainError } from '../../../api';
import { BrandHeader } from '../../../components/BrandHeader';
import { colors, styles } from '../../../ui';

type DocumentStats = { total: number; abiertas: number; cerradas: number };
type DashboardSummary = { cotizaciones: DocumentStats; facturas: DocumentStats; total_ventas: number };

const EMPTY_SUMMARY: DashboardSummary = {
  cotizaciones: { total: 0, abiertas: 0, cerradas: 0 },
  facturas: { total: 0, abiertas: 0, cerradas: 0 },
  total_ventas: 0,
};

function MetricGroup({ title, stats }: { title: string; stats: DocumentStats }) {
  const values = [
    { label: 'TOTALES', value: stats.total },
    { label: 'ABIERTAS', value: stats.abiertas },
    { label: 'CERRADAS', value: stats.cerradas },
  ];

  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>{title}</Text>
      <View style={{ flexDirection: 'row', marginTop: 16 }}>
        {values.map((item, index) => (
          <View key={item.label} style={{ flex: 1, alignItems: 'center', borderRightWidth: index < values.length - 1 ? 1 : 0, borderRightColor: colors.border }}>
            <Text style={{ color: colors.navy, fontSize: 22, fontWeight: '900' }}>{item.value.toLocaleString('es-CO')}</Text>
            <Text style={{ color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 0.7, marginTop: 5 }}>{item.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function money(value: number) {
  return Number(value ?? 0).toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
}

export default function Dashboard() {
  const { token, session, signOut } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    (async () => {
      if (!token) return;
      setLoading(true);
      setError('');
      try {
        const response = await apiRequest('/resumen', token);
        if (active) setSummary({ ...EMPTY_SUMMARY, ...(response.data ?? {}) });
      } catch (err) {
        if (active) setError(explainError(err));
      } finally {
        if (active) { setLoading(false); setRefreshing(false); }
      }
    })();
    return () => { active = false; };
  }, [token, reload]));

  return (
    <View style={styles.safe}>
      <BrandHeader onSignOut={() => { void signOut(); }} />
      <ScrollView
        style={styles.page}
        contentContainerStyle={[styles.content, { paddingTop: 18, paddingBottom: 30 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); setReload(value => value + 1); }} tintColor={colors.blue} />}
      >
        <Text style={styles.eyebrow}>RESUMEN COMERCIAL</Text>
        <Text style={styles.title}>Hola, {session?.usuario?.nombre ?? 'Usuario'}</Text>
        <Text style={styles.muted}>{session?.empresa?.nombre ?? 'Empresa activa'} · Datos asociados a tu usuario</Text>

        {loading ? <ActivityIndicator color={colors.blue} style={{ marginTop: 28 }} /> : <>
          {!!error && <View style={styles.error}>
            <Text style={{ color: colors.red, fontSize: 13 }}>{error}</Text>
            <Pressable onPress={() => { setLoading(true); setReload(value => value + 1); }} style={{ marginTop: 8 }}><Text style={{ color: colors.blue, fontWeight: '800' }}>Reintentar</Text></Pressable>
          </View>}
          <View style={{ marginTop: 20 }}>
            <MetricGroup title="COTIZACIONES" stats={summary.cotizaciones} />
            <MetricGroup title="FACTURAS" stats={summary.facturas} />
          </View>
          <View style={{ backgroundColor: colors.navy, borderRadius: 18, padding: 20, marginTop: 3 }}>
            <Text style={{ color: '#A7B2C9', fontSize: 10, fontWeight: '800', letterSpacing: 1.1 }}>TOTAL VENTAS</Text>
            <Text adjustsFontSizeToFit numberOfLines={1} style={{ color: colors.white, fontSize: 28, fontWeight: '900', marginTop: 8 }}>{money(summary.total_ventas)}</Text>
            <Text style={{ color: '#CAD5EB', fontSize: 11, marginTop: 5 }}>Facturas activas · Acumulado histórico</Text>
          </View>
          <Text style={[styles.muted, { textAlign: 'center', fontSize: 11, marginTop: 14 }]}>Desliza hacia abajo para actualizar</Text>
        </>}
      </ScrollView>
    </View>
  );
}
