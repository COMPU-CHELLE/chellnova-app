import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../auth';
import { apiRequest, explainError } from '../../api';
import { BrandHeader } from '../../components/BrandHeader';
import { OptionPicker, PickerOption } from '../../components/OptionPicker';
import { SearchPicker } from '../../components/SearchPicker';
import { useFeedback } from '../../feedback';
import { colors, styles } from '../../ui';
import { newIdempotencyKey, parseDecimal, priceInput, productUnitPrice, searchQuery, todayLocal } from '../../utils';

type Row = Record<string, any>;
type Line = {
  product_id: string;
  name: string;
  code: string;
  undmed: string;
  units: PickerOption[];
  product: Row;
  quantity: string;
  price: string;
  priceEdited: boolean;
  discount: string;
};
type Contact = { phone: string; email: string; address: string; city: string };

const blankContact: Contact = { phone: '', email: '', address: '', city: '' };
const customerLabel = (x: Row) => `${x.nombre || x.razon_social || x.codigo} · ${x.numero_documento ?? ''}`;
const contactOf = (row?: Row | null): Contact => ({
  phone: row?.telefono ?? '', email: row?.email ?? '', address: row?.direccion ?? '', city: row?.ciudad ?? '',
});

export default function CotizacionFormScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const editing = Boolean(id);

  const router = useRouter();
  const { token, session, signOut } = useAuth();
  const { notify } = useFeedback();
  const auth = token ?? undefined;

  const [catalogs, setCatalogs] = useState<Row | null>(null);
  const [customer, setCustomer] = useState<Row | null>(null);
  const [contact, setContact] = useState<Contact>(blankContact);
  const [branch, setBranch] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [costCenter, setCostCenter] = useState('');
  const [priceList, setPriceList] = useState('');
  const [accountType, setAccountType] = useState('');
  const [movementType, setMovementType] = useState('');
  const [paymentType, setPaymentType] = useState('');
  const [paymentForm, setPaymentForm] = useState('');
  const [detail, setDetail] = useState('');
  // Datos de la cotización que se conservan al editar (antes se perdían al guardar)
  const [days, setDays] = useState('0');
  const [date, setDate] = useState('');
  const [freight, setFreight] = useState(0);
  const [insurance, setInsurance] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Una clave por contenido enviado: reintentar la misma cotización no crea otra
  const keyRef = useRef<{ hash: string; key: string } | null>(null);
  const keyFor = (hash: string) => {
    if (keyRef.current?.hash !== hash) keyRef.current = { hash, key: newIdempotencyKey() };
    return keyRef.current.key;
  };

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const base = await apiRequest(editing ? `/cotizaciones/${id}/edit` : '/cotizaciones/create', auth);
        if (!active) return;

        const cats = base.data?.catalogos ?? {};
        const quote = base.data?.cotizacion;
        setCatalogs(cats);
        setDocumentNumber(String(quote?.number ?? cats.next_number ?? ''));

        setBranch(String(quote?.branch_id ?? cats.defaults?.codsed ?? cats.branches?.[0]?.value ?? ''));
        setCostCenter(String(quote?.cost_center_id ?? cats.defaults?.codcos ?? cats.cost_centers?.[0]?.value ?? ''));
        setAccountType(String(quote?.tipcta ?? cats.defaults?.tipcta ?? ''));
        setMovementType(String(quote?.tipmov ?? cats.defaults?.tipmov ?? ''));

        if (!quote) return;

        // Solo el cliente y los productos de esta cotización (no listas completas)
        const [clientRow, products] = await Promise.all([
          quote.customer?.id ? apiRequest(`/clientes/${quote.customer.id}`, auth).then(r => r.data).catch(() => null) : null,
          Promise.all(
            (quote.details ?? []).map((x: Row) => apiRequest(`/productos/${x.product_id}`, auth).then(r => r.data).catch(() => null)),
          ),
        ]);
        if (!active) return;

        setCustomer(clientRow ?? { id: quote.customer?.id, nombre: quote.customer?.name });
        setContact({
          phone: quote.phone ?? clientRow?.telefono ?? '',
          email: quote.email ?? clientRow?.email ?? '',
          address: quote.address ?? clientRow?.direccion ?? '',
          city: clientRow?.ciudad ?? '',
        });
        const loadedPriceList = String(quote.price_list_id ?? clientRow?.lista_precios_id ?? '');
        setPriceList(loadedPriceList);
        setPaymentType(String(quote.payment_type_id ?? ''));
        setPaymentForm(String(quote.payment_form_id ?? ''));
        setDetail(quote.detail ?? '');
        setDays(String(quote.days ?? 0));
        setDate(String(quote.date ?? '').slice(0, 10));
        setFreight(Number(quote.freight ?? 0));
        setInsurance(Number(quote.insurance ?? 0));
        setLines(
          (quote.details ?? []).map((x: Row, i: number) => {
            const units = productUnits(products[i]);
            if (!units.some(u => u.value === String(x.unit_id))) units.unshift({ value: String(x.unit_id), label: `Unidad ${x.unit_id}` });
            return {
              product_id: String(x.product_id),
              name: x.name,
              code: x.refere,
              undmed: String(x.unit_id),
              units,
              product: products[i] ?? { id: x.product_id, precio_venta: x.unit_price },
              quantity: String(x.quantity),
              price: String(x.unit_price),
              priceEdited: true,
              discount: String(x.discount_percent ?? 0),
            };
          }),
        );
      } catch (e) {
        if (active) setError(explainError(e));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => { active = false; };
  }, [id, editing, token]); // eslint-disable-line react-hooks/exhaustive-deps

  const listAssignedToClient = Boolean(customer?.lista_precios_id);

  const searchCustomers = async (query: string): Promise<Row[]> =>
    (await apiRequest(`/clientes?per_page=20${searchQuery(query)}`, auth)).data ?? [];
  const searchProducts = async (query: string): Promise<Row[]> =>
    (await apiRequest(`/productos?per_page=20${searchQuery(query)}`, auth)).data ?? [];

  function repriceLines() {
    setLines(old => old.map(line => ({
      ...line,
      price: '',
      priceEdited: false,
    })));
  }

  function changePriceList(value: string) {
    setPriceList(value);
    repriceLines();
  }

  function changeBranch(value: string) {
    setBranch(value);
    repriceLines();
  }

  function selectCustomer(row: Row) {
    setCustomer(row);
    setContact(contactOf(row));
    const nextPriceList = String(row.lista_precios_id ?? '');
    setPriceList(nextPriceList);
    repriceLines();
  }

  async function addProduct(product: Row) {
    const productId = String(product.id);
    if (lines.some(l => l.product_id === productId)) { setError('Ese producto ya está agregado.'); return; }
    try {
      const detail = (await apiRequest(`/productos/${productId}`, auth)).data ?? product;
      const units = productUnits(detail);
      const undmed = units[0]?.value ?? '';
      const lineProduct = { ...product, ...detail };
      setLines(old => [...old, { product_id: productId, name: lineProduct.nombre, code: lineProduct.codigo, undmed, units, product: lineProduct, quantity: '1', price: '', priceEdited: false, discount: '0' }]);
      setError('');
    } catch (e) {
      setError(explainError(e));
    }
  }

  function updateLine(index: number, key: 'undmed' | 'quantity' | 'price' | 'discount', value: string) {
    setLines(old => old.map((line, i) => (i === index ? {
      ...line,
      [key]: value,
      ...(key === 'undmed' ? { price: '', priceEdited: false } : {}),
    } : line)));
  }

  function updatePrice(index: number, value: string) {
    setLines(old => old.map((line, i) => i === index ? { ...line, price: value, priceEdited: true } : line));
  }

  /** Mensaje si la línea tiene datos inválidos. */
  function lineProblem(line: Line): string | null {
    const quantity = parseDecimal(line.quantity);
    if (quantity === null || quantity <= 0) return 'Cantidad inválida';
    const shownPrice = line.priceEdited ? line.price : priceInput(productUnitPrice(line.product, branch, priceList, line.undmed));
    if (shownPrice.trim()) {
      const price = parseDecimal(shownPrice);
      if (price === null || price <= 0) return 'Precio inválido';
    }
    const discount = parseDecimal(line.discount || '0');
    if (discount === null || discount < 0 || discount > 100) return 'El descuento debe estar entre 0 y 100';
    if (!line.undmed) return 'Seleccione la unidad';
    return null;
  }

  const branchFixed = Boolean(catalogs?.defaults?.codsed);
  const centerFixed = Boolean(catalogs?.defaults?.codcos);
  const allowed = editing ? Boolean(session?.permisos?.cotizaciones?.editar) : Boolean(session?.permisos?.cotizaciones?.crear);

  async function submit() {
    const missing = [
      !customer?.id && 'Cliente',
      !branch && 'Sede',
      !costCenter && 'Centro de costo',
      !lines.length && 'Al menos un producto',
      !catalogs?.defaults?.tipcta && !accountType && 'Tipo de cuenta',
      !catalogs?.defaults?.tipmov && !movementType && 'Tipo de movimiento',
    ].filter(Boolean) as string[];
    if (missing.length) {
      const message = `Completa: ${missing.join(', ')}.`;
      setError(message);
      notify('error', 'Faltan datos de la cotización', message);
      return;
    }

    const bad = lines.find(l => lineProblem(l));
    if (bad) {
      const message = `${bad.name}: ${lineProblem(bad)}`;
      setError(message);
      notify('error', 'Revisa el detalle', message);
      return;
    }

    setSaving(true);
    setError('');

    try {
      const payload = {
        codter: Number(customer?.id),
        codsed: Number(branch),
        codcos: Number(costCenter),
        lispre: priceList ? Number(priceList) : null,
        tipcta: accountType ? Number(accountType) : null,
        tipmov: movementType ? Number(movementType) : null,
        tippag: paymentType ? Number(paymentType) : null,
        forpag: paymentForm ? Number(paymentForm) : null,
        // Al editar se conserva la fecha original; solo una cotización nueva toma la de hoy
        fecope: editing && date ? date : todayLocal(),
        days: Math.max(0, Math.floor(parseDecimal(days) ?? 0)),
        valfle: freight,
        valseg: insurance,
        address: contact.address || null,
        email: contact.email || null,
        phone: contact.phone || null,
        detail: detail || null,
        details: lines.map(line => ({
          product_id: Number(line.product_id),
          undmed: Number(line.undmed),
          cantid: parseDecimal(line.quantity),
          pordes: parseDecimal(line.discount || '0') ?? 0,
          ...(line.priceEdited && line.price.trim() ? { valund: parseDecimal(line.price) } : {}),
        })),
      };

      const json = JSON.stringify(payload);
      const res = await apiRequest(editing ? `/cotizaciones/${id}` : '/cotizaciones', auth, {
        method: editing ? 'PUT' : 'POST',
        body: json,
        ...(editing ? {} : { idempotencyKey: keyFor(json) }),
      });

      notify('success', editing ? 'Cotización actualizada' : 'Cotización creada');
      router.replace({ pathname: '/(protected)/cotizacion-detalle', params: { id: String(res.data?.id ?? id) } });
    } catch (e) {
      const message = explainError(e);
      setError(message);
      notify('error', 'No se pudo guardar la cotización', message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.safe}>
      <BrandHeader onSignOut={() => { void signOut(); }} />
      <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => router.back()}>
            <Text style={{ color: colors.blue, fontWeight: '800' }}>‹  Volver</Text>
          </Pressable>
          <Text style={styles.title}>{editing ? 'Editar cotización' : 'Nueva cotización'}</Text>
          {!!error && <Text style={styles.error}>{error}</Text>}

          {loading ? (
            <ActivityIndicator color={colors.blue} style={{ marginTop: 30 }} />
          ) : !catalogs ? null : (
            <>
              <View style={styles.card}>
                <Text style={styles.eyebrow}>DATOS DEL DOCUMENTO</Text>
                <Info label="Prefijo" value="COT" />
                <Field label="Número" value={documentNumber} onChange={() => undefined} disabled />
                <SearchPicker
                  label="Cliente *"
                  placeholder="Buscar cliente por nombre, código o documento"
                  selectedLabel={customer ? customerLabel(customer) : ''}
                  search={searchCustomers}
                  itemLabel={customerLabel}
                  itemKey={x => String(x.id)}
                  onSelect={selectCustomer}
                />
                {contact.city ? <Info label="Ciudad del cliente" value={contact.city} /> : null}

                {branchFixed
                  ? <Info label="Sede asignada" value={optionLabel(catalogs.branches, branch)} />
                  : <OptionPicker label="Sede *" value={branch} options={catalogs.branches ?? []} onChange={changeBranch} />}
                {centerFixed
                  ? <Info label="Centro de costo asignado" value={optionLabel(catalogs.cost_centers, costCenter)} />
                  : <OptionPicker label="Centro de costo *" value={costCenter} options={catalogs.cost_centers ?? []} onChange={setCostCenter} />}
                {listAssignedToClient
                  ? <Info label="Lista de precios del cliente" value={optionLabel(catalogs.price_lists, priceList)} />
                  : <OptionPicker label="Lista de precios" value={priceList} options={catalogs.price_lists ?? []} onChange={changePriceList} placeholder="Precio base" />}
                {!catalogs.defaults?.tipcta && <OptionPicker label="Tipo de cuenta *" value={accountType} options={catalogs.account_types ?? []} onChange={setAccountType} />}
                {!catalogs.defaults?.tipmov && <OptionPicker label="Tipo de movimiento *" value={movementType} options={catalogs.movement_types ?? []} onChange={setMovementType} />}
                <OptionPicker label="Tipo de pago" value={paymentType} options={catalogs.payment_types ?? []} onChange={setPaymentType} />
                <OptionPicker label="Forma de pago" value={paymentForm} options={catalogs.payment_forms ?? []} onChange={setPaymentForm} />
                <Field label="Días de crédito" value={days} onChange={setDays} numeric />
                <Field label="Detalle" value={detail} onChange={setDetail} />
              </View>

              <View style={styles.card}>
                <Text style={styles.eyebrow}>PRODUCTOS</Text>
                <Text style={styles.muted}>El precio se calcula con la lista seleccionada; puedes escribir otro valor si necesitas ajustarlo.</Text>
                <SearchPicker
                  label="Agregar producto"
                  placeholder="Buscar producto por nombre o código"
                  search={searchProducts}
                  itemLabel={x => `${x.codigo} · ${x.nombre}`}
                  itemKey={x => String(x.id)}
                  onSelect={addProduct}
                />

                {lines.map((line, i) => {
                  const problem = lineProblem(line);
                  return (
                    <View key={`${line.product_id}-${i}`} style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, marginTop: 7 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.moduleTitle}>{line.name}</Text>
                          <Text style={styles.muted}>{line.code}</Text>
                        </View>
                        <Pressable onPress={() => setLines(x => x.filter((_, j) => j !== i))}>
                          <Text style={{ color: colors.red, fontWeight: '800' }}>Quitar</Text>
                        </Pressable>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View style={{ flex: 1 }}><Field label="Cantidad" value={line.quantity} onChange={v => updateLine(i, 'quantity', v)} numeric /></View>
                        <View style={{ flex: 1 }}><Field label="Precio" value={line.priceEdited ? line.price : priceInput(productUnitPrice(line.product, branch, priceList, line.undmed))} onChange={v => updatePrice(i, v)} numeric /></View>
                        <View style={{ flex: 1 }}><Field label="Desc. %" value={line.discount} onChange={v => updateLine(i, 'discount', v)} numeric /></View>
                      </View>
                      <OptionPicker label="Unidad" value={line.undmed} options={line.units} onChange={v => updateLine(i, 'undmed', v)} />
                      {!!problem && <Text style={{ color: colors.red, fontSize: 12 }}>{problem}</Text>}
                    </View>
                  );
                })}
              </View>

              <Pressable disabled={!allowed || saving} onPress={submit} style={[styles.button, { opacity: !allowed || saving ? 0.5 : 1 }]}>
                {saving ? <ActivityIndicator color={colors.white} /> : <Text style={styles.buttonText}>{editing ? 'Guardar cambios' : 'Crear cotización'}</Text>}
              </Pressable>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Field({ label, value, onChange, numeric = false, disabled = false }: { label: string; value: string; onChange: (v: string) => void; numeric?: boolean; disabled?: boolean }) {
  return (
    <View style={{ marginBottom: 9 }}>
      <Text style={[styles.label, { marginTop: 6 }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        editable={!disabled}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        autoCapitalize="none"
        placeholder={label}
        placeholderTextColor={colors.muted}
        style={[styles.input, disabled && { backgroundColor: '#F1F5F9' }]}
      />
    </View>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={{ color: colors.navy, fontWeight: '700', textAlign: 'right', flexShrink: 1 }}>{value || '—'}</Text>
    </View>
  );
}

function optionLabel(options: PickerOption[] = [], value: string) {
  return options.find(x => x.value === String(value))?.label ?? '';
}

function productUnits(p: Row | null | undefined): PickerOption[] {
  if (!p) return [];
  const units: PickerOption[] = p.unidad_id ? [{ value: String(p.unidad_id), label: p.unidad_nombre || 'Unidad base' }] : [];
  if (p.unidad_paquete_id && String(p.unidad_paquete_id) !== String(p.unidad_id)) {
    units.push({ value: String(p.unidad_paquete_id), label: `${p.unidad_paquete_nombre || 'Unidad de paquete'} × ${p.factor_paquete || 1}` });
  }
  return units;
}
