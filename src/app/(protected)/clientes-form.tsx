import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../auth';
import { apiRequest, explainError } from '../../api';
import { BrandHeader } from '../../components/BrandHeader';
import { OptionPicker } from '../../components/OptionPicker';
import { useFeedback } from '../../feedback';
import { colors, styles } from '../../ui';
import { newIdempotencyKey, parseDecimal } from '../../utils';

type Option = { value: string; label: string };
type Catalogs = { document_classes: Option[]; economic_activities: Option[]; retention_types: Option[]; price_lists: Option[] };
type ClientForm = {
  orgtip: 1 | 2; cladoc: string; nitnum: string; nitdig: string; code: string; razsoc: string;
  nomuno: string; nomdos: string; apeuno: string; apedos: string; email: string; phone: string;
  address: string; acteco: string; codret_cli: string; codlis: string; quota: string;
  coniva: boolean; conret: boolean; conica: boolean; concre: boolean; gracon: boolean; especi: boolean;
};

const EMPTY: ClientForm = {
  orgtip: 2, cladoc: '', nitnum: '', nitdig: '', code: '', razsoc: '', nomuno: '', nomdos: '', apeuno: '', apedos: '',
  email: '', phone: '', address: '', acteco: '', codret_cli: '', codlis: '', quota: '0',
  coniva: false, conret: false, conica: false, concre: false, gracon: false, especi: false,
};

function FormField({ label, value, onChangeText, placeholder, keyboardType = 'default', autoCapitalize = 'sentences', required = false }: {
  label: string; value: string; onChangeText: (value: string) => void; placeholder?: string;
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad' | 'decimal-pad'; autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters'; required?: boolean;
}) {
  return <View style={{ marginBottom: 13 }}>
    <Text style={[styles.label, { marginTop: 7 }]}>{label}{required ? ' *' : ''}</Text>
    <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder ?? label} placeholderTextColor={colors.muted} keyboardType={keyboardType} autoCapitalize={autoCapitalize} autoCorrect={false} style={styles.input} />
  </View>;
}

function SelectField({ label, value, options, onChange, placeholder, required = false }: { label: string; value: string; options: Option[]; onChange: (value: string) => void; placeholder: string; required?: boolean }) {
  return <OptionPicker label={`${label}${required ? ' *' : ''}`} value={value} options={options} onChange={onChange} placeholder={placeholder} />;
}

function Toggle({ label, value, onValueChange }: { label: string; value: boolean; onValueChange: (value: boolean) => void }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.border }}>
    <Text style={{ color: colors.ink, fontSize: 13, flex: 1, paddingRight: 8 }}>{label}</Text>
    <Switch value={value} onValueChange={onValueChange} trackColor={{ false: '#CBD5E1', true: '#93C5FD' }} thumbColor={value ? colors.blue : '#F8FAFC'} />
  </View>;
}

export default function ClienteFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const clientId = Array.isArray(id) ? id[0] : id;
  const router = useRouter();
  const { token, session, signOut } = useAuth();
  const { notify } = useFeedback();
  const [form, setForm] = useState<ClientForm>(EMPTY);
  const [catalogos, setCatalogos] = useState<Catalogs | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Una clave por contenido enviado: reintentar el mismo cliente no lo crea dos veces
  const clientKey = useRef<{ hash: string; key: string } | null>(null);
  const [error, setError] = useState('');
  const isEdit = Boolean(clientId);
  const title = isEdit ? 'Editar cliente' : 'Nuevo cliente';

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true); setError('');
      try {
        const path = isEdit ? `/clientes/${clientId}/edit` : '/clientes/create';
        const response = await apiRequest(path, token ?? undefined);
        const result = response.data;
        if (!active) return;
        setCatalogos(result?.catalogos ?? null);
        const source = result?.cliente;
        if (source) {
          setForm({
            orgtip: Number(source.tipo_persona_id) === 1 ? 1 : 2,
            cladoc: String(source.tipo_documento ?? ''), nitnum: String(source.numero_documento ?? ''), nitdig: String(source.dv ?? ''), code: String(source.codigo ?? ''),
            razsoc: String(source.razon_social ?? ''), nomuno: String(source.primer_nombre ?? ''), nomdos: String(source.segundo_nombre ?? ''),
            apeuno: String(source.primer_apellido ?? ''), apedos: String(source.segundo_apellido ?? ''), email: String(source.email ?? ''),
            phone: String(source.telefono ?? ''), address: String(source.direccion ?? ''), acteco: String(source.actividad_economica_id ?? ''),
            codret_cli: String(source.retencion_cliente_id ?? ''), codlis: String(source.lista_precios_id ?? ''), quota: String(source.cupo ?? 0),
            coniva: Boolean(source.impuestos?.reteiva), conret: Boolean(source.impuestos?.retefuente), conica: Boolean(source.impuestos?.reteica),
            concre: Boolean(source.impuestos?.renta), gracon: Boolean(source.impuestos?.gran_contribuyente), especi: Boolean(source.impuestos?.especial),
          });
        }
      } catch (err) { if (active) setError(explainError(err)); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [clientId, isEdit, token]);

  const setValue = <K extends keyof ClientForm>(key: K, value: ClientForm[K]) => setForm(current => ({ ...current, [key]: value }));
  const documentClasses = useMemo(() => catalogos?.document_classes ?? [], [catalogos]);

  async function submit() {
    const missing = [
      !form.cladoc && 'Clase de documento',
      !form.nitnum.trim() && 'Número de documento / NIT',
    ].filter(Boolean) as string[];
    if (missing.length) {
      const message = `Completa: ${missing.join(', ')}.`;
      setError(message);
      notify('error', 'Revisa los datos del cliente', message);
      return;
    }

    setSaving(true); setError('');
    const optionalId = (value: string) => value ? Number(value) : null;
    const payload = {
      tipo: 'cliente', orgtip: form.orgtip, cladoc: optionalId(form.cladoc), nitnum: form.nitnum.trim(), nitdig: form.nitdig.trim() || null,
      code: form.code.trim() || null,
      razsoc: form.orgtip === 1 ? form.razsoc.trim() : null,
      nomuno: form.orgtip === 2 ? form.nomuno.trim() : null, nomdos: form.orgtip === 2 ? form.nomdos.trim() : null,
      apeuno: form.orgtip === 2 ? form.apeuno.trim() : null, apedos: form.orgtip === 2 ? form.apedos.trim() : null,
      email: form.email.trim(), phone: form.phone.trim() || null, address: form.address.trim() || null,
      acteco: optionalId(form.acteco), codret_cli: optionalId(form.codret_cli), codlis: optionalId(form.codlis), quota: parseDecimal(form.quota) ?? 0,
      coniva: form.coniva, conret: form.conret, conica: form.conica, concre: form.concre, gracon: form.gracon, especi: form.especi,
    };
    try {
      const json = JSON.stringify(payload);
      if (clientKey.current?.hash !== json) clientKey.current = { hash: json, key: newIdempotencyKey() };
      await apiRequest(isEdit ? `/clientes/${clientId}` : '/clientes', token ?? undefined, {
        method: isEdit ? 'PUT' : 'POST',
        body: json,
        ...(isEdit ? {} : { idempotencyKey: clientKey.current.key }),
      });
      notify('success', isEdit ? 'Cliente actualizado' : 'Cliente creado');
      router.back();
    } catch (err) {
      const message = explainError(err);
      setError(message);
      notify('error', 'No se pudo guardar el cliente', message);
    }
    finally { setSaving(false); }
  }

  const canSave = isEdit ? Boolean(session?.permisos?.clientes?.editar) : Boolean(session?.permisos?.clientes?.crear);
  return <View style={styles.safe}>
    <BrandHeader onSignOut={() => { void signOut(); }} />
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()}><Text style={{ color: colors.blue, fontWeight: '800' }}>‹  Volver a clientes</Text></Pressable>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.muted}>Los catálogos y validaciones provienen del ERP.</Text>
        {!!error && <Text style={styles.error}>{error}</Text>}
        {loading ? <ActivityIndicator color={colors.blue} style={{ marginTop: 30 }} /> : !catalogos ? null : <>
          <View style={[styles.card, { marginTop: 18 }]}>
            <Text style={styles.eyebrow}>IDENTIFICACIÓN</Text>
            <Text style={[styles.label, { marginTop: 14 }]}>Tipo de persona *</Text>
            <View style={{ flexDirection: 'row', backgroundColor: '#EFF6FF', borderRadius: 12, padding: 4, marginBottom: 12 }}>
              {[{ id: 2 as const, label: 'Natural' }, { id: 1 as const, label: 'Jurídica' }].map(option => <Pressable key={option.id} onPress={() => setValue('orgtip', option.id)} style={{ flex: 1, borderRadius: 9, alignItems: 'center', paddingVertical: 10, backgroundColor: form.orgtip === option.id ? colors.blue : 'transparent' }}><Text style={{ color: form.orgtip === option.id ? colors.white : colors.navy, fontWeight: '800' }}>{option.label}</Text></Pressable>)}
            </View>
            <SelectField label="Clase de documento" value={form.cladoc} options={documentClasses} onChange={value => setValue('cladoc', value)} placeholder="Seleccionar documento" required />
            <FormField label="Número de documento / NIT" value={form.nitnum} onChangeText={value => setValue('nitnum', value)} keyboardType="default" autoCapitalize="characters" required />
            <FormField label="Dígito de verificación" value={form.nitdig} onChangeText={value => setValue('nitdig', value)} keyboardType="numeric" autoCapitalize="none" />
            <FormField label="Código del cliente" value={form.code} onChangeText={value => setValue('code', value)} placeholder="Vacío para usar el documento" autoCapitalize="characters" />
            <SelectField label="Lista de precios" value={form.codlis} options={catalogos.price_lists} onChange={value => setValue('codlis', value)} placeholder="Seleccionar lista (opcional)" />
          </View>

          <View style={styles.card}>
            <Text style={styles.eyebrow}>DATOS DEL CLIENTE</Text>
            {form.orgtip === 1 ? <FormField label="Razón social" value={form.razsoc} onChangeText={value => setValue('razsoc', value)} required /> : <>
              <FormField label="Primer nombre" value={form.nomuno} onChangeText={value => setValue('nomuno', value)} required />
              <FormField label="Segundo nombre" value={form.nomdos} onChangeText={value => setValue('nomdos', value)} />
              <FormField label="Primer apellido" value={form.apeuno} onChangeText={value => setValue('apeuno', value)} required />
              <FormField label="Segundo apellido" value={form.apedos} onChangeText={value => setValue('apedos', value)} />
            </>}
            <FormField label="Correo electrónico" value={form.email} onChangeText={value => setValue('email', value)} keyboardType="email-address" autoCapitalize="none" required />
            <FormField label="Teléfono" value={form.phone} onChangeText={value => setValue('phone', value)} keyboardType="phone-pad" autoCapitalize="none" />
            <FormField label="Dirección" value={form.address} onChangeText={value => setValue('address', value)} />
            <SelectField label="Actividad económica" value={form.acteco} options={catalogos.economic_activities} onChange={value => setValue('acteco', value)} placeholder="Seleccionar actividad (opcional)" />
            <SelectField label="Retención cliente" value={form.codret_cli} options={catalogos.retention_types} onChange={value => setValue('codret_cli', value)} placeholder="Seleccionar retención (opcional)" />
            <FormField label="Cupo" value={form.quota} onChangeText={value => setValue('quota', value)} keyboardType="decimal-pad" autoCapitalize="none" />
          </View>

          <View style={styles.card}>
            <Text style={styles.eyebrow}>RESPONSABILIDADES TRIBUTARIAS</Text>
            <Toggle label="Aplica retefuente" value={form.conret} onValueChange={value => setValue('conret', value)} />
            <Toggle label="Aplica reteiva" value={form.coniva} onValueChange={value => setValue('coniva', value)} />
            <Toggle label="Aplica reteica" value={form.conica} onValueChange={value => setValue('conica', value)} />
            <Toggle label="Aplica renta" value={form.concre} onValueChange={value => setValue('concre', value)} />
            <Toggle label="Gran contribuyente" value={form.gracon} onValueChange={value => setValue('gracon', value)} />
            <Toggle label="Tercero especial" value={form.especi} onValueChange={value => setValue('especi', value)} />
          </View>
          <Pressable disabled={saving || !canSave} onPress={submit} style={[styles.button, (saving || !canSave) && { opacity: 0.55 }]}>{saving ? <ActivityIndicator color={colors.white} /> : <Text style={styles.buttonText}>{isEdit ? 'Guardar cambios' : 'Crear cliente'}</Text>}</Pressable>
          {!canSave && <Text style={styles.apiHint}>Tu usuario no tiene permiso para {isEdit ? 'editar' : 'crear'} clientes.</Text>}
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}
