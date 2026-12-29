import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../auth';
import { apiRequest, explainError } from '../../api';
import { BrandHeader } from '../../components/BrandHeader';
import { colors, styles } from '../../ui';

export default function ProductoDetalleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(); const router = useRouter(); const { token, signOut } = useAuth();
  const [product, setProduct] = useState<any>(null); const [stock, setStock] = useState<any>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => { let alive = true; (async () => { setLoading(true); try {
    const [p, s] = await Promise.all([apiRequest(`/productos/${id}`, token ?? undefined), apiRequest(`/productos/${id}/existencias`, token ?? undefined)]);
    if (alive) { setProduct(p.data); setStock(s.data); }
  } catch (e) { if (alive) setError(explainError(e)); } finally { if (alive) setLoading(false); } })(); return () => { alive = false; }; }, [id, token]);
  return <View style={styles.safe}><BrandHeader onSignOut={() => { void signOut(); }} /><ScrollView style={styles.page} contentContainerStyle={{ padding: 20, paddingBottom: 30 }}>
    <Pressable onPress={() => router.back()}><Text style={{ color: colors.blue, fontWeight: '800' }}>‹  Volver a productos</Text></Pressable>
    {loading ? <ActivityIndicator color={colors.blue} style={{ marginTop: 35 }} /> : error ? <Text style={styles.error}>{error}</Text> : product && <>
      <Text style={styles.eyebrow}>PRODUCTO</Text><Text style={styles.title}>{product.nombre}</Text><Text style={styles.muted}>{product.codigo}{product.codigo_barras ? ` · ${product.codigo_barras}` : ''}</Text>
      {!!product.detalle && <Text style={[styles.muted, { marginTop: 8 }]}>{product.detalle}</Text>}
      <View style={styles.card}><Text style={styles.eyebrow}>DATOS DE VENTA</Text><Info label="Unidad" value={product.unidad_nombre || '—'} />{product.unidad_paquete_id > 0 && <Info label="Unidad de paquete" value={`${product.unidad_paquete_nombre || '—'} × ${product.factor_paquete || 1}`} />}<Info label="Precio de venta" value={money(product.precio_venta)} /><Info label="IVA" value={`${Number(product.iva ?? 0)}%`} /><Info label="Precio base" value={money(Number(product.precio_venta ?? 0) * (1 + Number(product.iva ?? 0) / 100))} /></View>
      <View style={styles.card}><Text style={styles.eyebrow}>CLASIFICACIÓN</Text><Info label="Clase" value={product.clase_nombre || '—'} /><Info label="Grupo" value={product.grupo_nombre || '—'} /></View>
      <View style={styles.card}><Text style={styles.eyebrow}>EXISTENCIAS</Text><Text style={[styles.title, { fontSize: 26 }]}>{Number(stock?.cantidad_total ?? 0).toLocaleString('es-CO')}</Text><Text style={styles.muted}>Unidades disponibles en sedes asignadas</Text>
        {(stock?.existencias_por_sede ?? []).map((row: any) => <View key={row.sede_id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}><Text style={{ color: colors.ink, flex: 1 }}>{row.sede_nombre}</Text><Text style={{ color: colors.navy, fontWeight: '800' }}>{Number(row.cantidad ?? 0).toLocaleString('es-CO')}</Text></View>)}
      </View>
      {!!product.precios?.length && <View style={styles.card}><Text style={styles.eyebrow}>PRECIOS POR LISTA</Text>{product.precios.map((price: any, i: number) => <Info key={`${price.lista_id}-${i}`} label={`${price.lista} · ${price.sede}`} value={money(price.valor)} />)}</View>}
    </>}
  </ScrollView></View>;
}
function Info({ label, value }: { label: string; value: string }) { return <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border }}><Text style={styles.muted}>{label}</Text><Text style={{ color: colors.navy, fontWeight: '700', textAlign: 'right', flexShrink: 1 }}>{value}</Text></View>; }
function money(value: any) { return Number(value ?? 0).toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 2 }); }
