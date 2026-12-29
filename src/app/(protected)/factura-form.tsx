import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, TextInput, View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../auth';
import { apiRequest, explainError } from '../../api';
import { BrandHeader } from '../../components/BrandHeader';
import { OptionPicker, PickerOption } from '../../components/OptionPicker';
import { SearchPicker } from '../../components/SearchPicker';
import { useFeedback } from '../../feedback';
import { colors, styles } from '../../ui';
import { formatQty, newIdempotencyKey, parseDecimal, priceInput, productUnitPrice, searchQuery } from '../../utils';

type Row = Record<string, any>;
type InvoiceLine = {
  refere: string;
  name: string;
  quantity: string;
  price: string;
  priceEdited?: boolean;
  /** Solo facturas desde cotización: cantidad pendiente (tope de lo que se puede facturar). */
  pending?: number;
  selected?: boolean;
  product?: Row;
  unitId?: string;
  unitLabel?: string;
  units?: PickerOption[];
};
type Contact = { phone: string; email: string; address: string; city: string };

const emptyContact: Contact = { phone: '', email: '', address: '', city: '' };
const TOLERANCE = 0.00001;

const customerLabel = (x: Row) => `${x.nombre || x.razon_social || x.codigo} · ${x.numero_documento ?? ''}`;
const contactOf = (row?: Row | null): Contact => ({
  phone: row?.telefono ?? '', email: row?.email ?? '', address: row?.direccion ?? '', city: row?.ciudad ?? '',
});

export default function FacturaFormScreen() {
  const params = useLocalSearchParams<{ codord?: string }>();
  const codord = Array.isArray(params.codord) ? params.codord[0] : params.codord;
  const fromQuote = Boolean(codord);

  const router = useRouter();
  const { token, session, signOut } = useAuth();
  const { notify } = useFeedback();
  const auth = token ?? undefined;

  const [catalogs, setCatalogs] = useState<Row | null>(null);
  const [quote, setQuote] = useState<Row | null>(null);
  const [customer, setCustomer] = useState<Row | null>(null);
  const [contact, setContact] = useState<Contact>(emptyContact);
  const [tipdoc, setTipdoc] = useState<'FV' | 'FT'>('FV');
  const [prefix, setPrefix] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [branch, setBranch] = useState('');
  const [costCenter, setCostCenter] = useState('');
  const [priceList, setPriceList] = useState('');
  const [accountType, setAccountType] = useState('');
  const [movementType, setMovementType] = useState('');
  const [paymentType, setPaymentType] = useState('');
  const [paymentForm, setPaymentForm] = useState('');
  const [detail, setDetail] = useState('');
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Una clave por contenido enviado: un reintento del mismo documento no crea una segunda factura
  const keyRef = useRef<{ hash: string; key: string } | null>(null);
  const keyFor = (hash: string) => {
    if (keyRef.current?.hash !== hash) keyRef.current = { hash, key: newIdempotencyKey() };
    return keyRef.current.key;
  };

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const base = await apiRequest('/facturas/create', auth);
        if (!active) return;

        const cats = base.data?.catalogos ?? {};
        setCatalogs(cats);

        const defaultPrefix = cats.prefixes?.FV?.[0] ?? cats.prefixes?.FT?.[0];
        if (defaultPrefix) {
          setTipdoc(defaultPrefix.tipdoc as 'FV' | 'FT');
          setPrefix(defaultPrefix.value);
          setDocumentNumber(String(defaultPrefix.next_number ?? ''));
          setAccountType(defaultPrefix.tipcta || '');
          setMovementType(defaultPrefix.tipmov || '');
          setBranch(String(cats.defaults?.codsed ?? defaultPrefix.codsed ?? cats.branches?.[0]?.value ?? ''));
        }
        setCostCenter(String(cats.defaults?.codcos ?? cats.cost_centers?.[0]?.value ?? ''));

        if (!fromQuote) return;

        const q = await apiRequest(`/cotizaciones/${codord}`, auth);
        if (!active) return;

        const data = q.data;
        if (!data) throw new Error('No se encontró la cotización.');
        setQuote(data);

        // Datos del cliente de la cotización (solo ese cliente, no la lista completa)
        const clientRow = data.customer?.id
          ? (await apiRequest(`/clientes/${data.customer.id}`, auth).catch(() => null))?.data
          : null;
        if (!active) return;

        setCustomer(clientRow ?? { id: data.customer?.id });
        setContact({
          phone: data.phone ?? clientRow?.telefono ?? '',
          email: data.email ?? clientRow?.email ?? '',
          address: data.address ?? clientRow?.direccion ?? '',
          city: clientRow?.ciudad ?? '',
        });
        setBranch(String(data.branch_id ?? ''));
        setCostCenter(String(data.cost_center_id ?? ''));
        setPriceList(String(data.price_list_id ?? ''));
        setAccountType(String(data.tipcta ?? defaultPrefix?.tipcta ?? ''));
        setMovementType(String(data.tipmov ?? defaultPrefix?.tipmov ?? ''));
        setPaymentType(String(data.payment_type_id ?? ''));
        setPaymentForm(String(data.payment_form_id ?? ''));
        setDetail(data.detail ?? '');
        const pendingItems: Row[] = (data.pending_by_item ?? []).filter((x: Row) => Number(x.quantity_pending) > 0);
        const detailsByReference = new Map<string, Row>((data.details ?? []).map((row: Row) => [String(row.refere), row]));
        const unitProducts = await Promise.all(pendingItems.map(async (item: Row) => {
          const quoteLine = detailsByReference.get(String(item.refere));
          if (!quoteLine?.product_id) return null;
          return apiRequest(`/productos/${quoteLine.product_id}`, auth).then(r => r.data).catch(() => null);
        }));
        if (!active) return;
        setLines(pendingItems.map((x: Row, index: number) => {
          const quoteLine = detailsByReference.get(String(x.refere));
          const product = unitProducts[index];
          const unitId = String(quoteLine?.unit_id ?? '');
          return {
            refere: String(x.refere),
            name: x.name,
            quantity: formatQty(Number(x.quantity_pending)), // por defecto, todo lo pendiente
            price: '',
            pending: Number(x.quantity_pending),
            selected: true,
            product: product ?? undefined,
            unitId,
            unitLabel: unitName(product, unitId),
          };
        }));
        if (!data.has_pending) setError('Esta cotización no tiene cantidades pendientes.');
      } catch (e) {
        if (active) setError(explainError(e));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => { active = false; };
  }, [token, codord, fromQuote]); // eslint-disable-line react-hooks/exhaustive-deps

  const assignedList = Boolean(customer?.lista_precios_id);
  const prefixes: PickerOption[] = catalogs?.prefixes?.[tipdoc] ?? [];
  const selectedPrefix: Row | undefined = prefixes.find((x: Row) => x.value === prefix);
  const prefixHasAccount = Number(selectedPrefix?.tipcta) > 0;
  const prefixHasMovement = Number(selectedPrefix?.tipmov) > 0;
  const branchLocked = Boolean(fromQuote || Number(catalogs?.defaults?.codsed) > 0 || Number(selectedPrefix?.codsed) > 0);
  const centerLocked = Boolean(fromQuote || Number(catalogs?.defaults?.codcos) > 0);
  const branchOptions: PickerOption[] = catalogs?.branches ?? [];
  const centers: PickerOption[] = catalogs?.cost_centers ?? [];

  const searchCustomers = async (query: string): Promise<Row[]> =>
    (await apiRequest(`/clientes?per_page=20${searchQuery(query)}`, auth)).data ?? [];
  const searchProducts = async (query: string): Promise<Row[]> =>
    (await apiRequest(`/productos?per_page=20${searchQuery(query)}`, auth)).data ?? [];

  function repriceLines() {
    setLines(old => old.map(line => line.product && line.unitId ? {
      ...line,
      price: '',
      priceEdited: false,
    } : line));
  }

  function changePriceList(value: string) {
    setPriceList(value);
    repriceLines();
  }

  function changeBranch(value: string) {
    setBranch(value);
    repriceLines();
  }

  function chooseCustomer(row: Row) {
    setCustomer(row);
    setContact(contactOf(row));
    const nextPriceList = String(row.lista_precios_id ?? '');
    setPriceList(nextPriceList);
    repriceLines();
  }

  function choosePrefix(value: string) {
    const item: Row | undefined = prefixes.find((x: Row) => x.value === value);
    setPrefix(value);
    setDocumentNumber(String(item?.next_number ?? ''));
    setAccountType(item?.tipcta ?? '');
    setMovementType(item?.tipmov ?? '');
    if (!fromQuote && !catalogs?.defaults?.codsed) {
      const nextBranch = String(item?.codsed || catalogs?.branches?.[0]?.value || '');
      setBranch(nextBranch);
      repriceLines();
    }
  }

  async function addProduct(product: Row) {
    const code = String(product.codigo);
    if (lines.some(x => x.refere === code)) { setError('Ese producto ya está agregado.'); return; }
    try {
      const detail = (await apiRequest(`/productos/${product.id}`, auth)).data ?? product;
      const lineProduct = { ...product, ...detail };
      const units = productUnits(lineProduct);
      const unitId = units[0]?.value ?? '';
      setLines(old => [...old, {
        refere: code,
        name: lineProduct.nombre,
        quantity: '1',
        price: '',
        priceEdited: false,
        product: lineProduct,
        unitId,
        unitLabel: unitName(lineProduct, unitId),
        units,
      }]);
      setError('');
    } catch (e) {
      setError(explainError(e));
    }
  }

  function updateLine(index: number, patch: Partial<InvoiceLine>) {
    setLines(old => old.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  function changeLineUnit(index: number, unitId: string) {
    const line = lines[index];
    if (!line?.product) return;
    updateLine(index, {
      unitId,
      unitLabel: unitName(line.product, unitId),
      price: '',
      priceEdited: false,
    });
  }

  /** Mensaje si la línea tiene datos inválidos (cantidad, tope del pendiente o precio). */
  function lineProblem(line: InvoiceLine): string | null {
    const quantity = parseDecimal(line.quantity);
    if (quantity === null || quantity <= 0) return 'Cantidad inválida';
    if (fromQuote && line.pending !== undefined && quantity > line.pending + TOLERANCE) return `Máximo ${formatQty(line.pending)}`;
    if (!fromQuote && !line.unitId) return 'Seleccione la unidad';
    const shownPrice = line.priceEdited ? line.price : priceInput(productUnitPrice(line.product, branch, priceList, line.unitId ?? ''));
    if (!fromQuote && shownPrice.trim()) {
      const price = parseDecimal(shownPrice);
      if (price === null || price <= 0) return 'Precio inválido';
    }
    return null;
  }

  const chosen = fromQuote ? lines.filter(x => x.selected) : lines;
  const allowed = Boolean(session?.permisos?.facturas?.crear);

  async function submit() {
    const missing = [
      !prefix && 'Prefijo',
      !fromQuote && !customer?.id && 'Cliente',
      !fromQuote && !catalogs?.defaults?.codsed && !branch && 'Sede',
      !fromQuote && !catalogs?.defaults?.codcos && !costCenter && 'Centro de costo',
      !chosen.length && (fromQuote ? 'Al menos una referencia pendiente' : 'Al menos un producto'),
      !prefixHasAccount && !accountType && 'Tipo de cuenta',
      !prefixHasMovement && !movementType && 'Tipo de movimiento',
    ].filter(Boolean) as string[];
    if (missing.length) {
      const message = `Completa: ${missing.join(', ')}.`;
      setError(message);
      notify('error', 'Faltan datos de la factura', message);
      return;
    }

    const bad = chosen.find(x => lineProblem(x));
    if (bad) {
      const message = `${bad.name}: ${lineProblem(bad)}`;
      setError(message);
      notify('error', 'Revisa el detalle', message);
      return;
    }

    setSaving(true);
    setError('');

    try {
      const common = {
        tipdoc,
        prefij: prefix,
        detail: detail || null,
        tippag: paymentType ? Number(paymentType) : null,
        forpag: paymentForm ? Number(paymentForm) : null,
        tipcta: accountType ? Number(accountType) : null,
        tipmov: movementType ? Number(movementType) : null,
      };

      const body = fromQuote
        ? {
            ...common,
            codord: Number(codord),
            // Facturación parcial: referencias elegidas y la cantidad indicada (nunca más que el pendiente)
            details: chosen.map(x => ({ refere: x.refere, cantid: parseDecimal(x.quantity) })),
          }
        : {
            ...common,
            codter: Number(customer?.id),
            address: contact.address || null,
            email: contact.email || null,
            phone: contact.phone || null,
            lispre: priceList ? Number(priceList) : null,
            codcos: costCenter ? Number(costCenter) : null,
            codsed: branch ? Number(branch) : null,
            details: chosen.map(x => ({
              refere: x.refere,
              undmed: Number(x.unitId),
              cantid: parseDecimal(x.quantity),
              ...(x.priceEdited && x.price.trim() ? { valund: parseDecimal(x.price) } : {}),
              pordes: 0,
            })),
          };

      const json = JSON.stringify(body);
      const response = await apiRequest(fromQuote ? '/facturas/cotizacion' : '/facturas/directa', auth, {
        method: 'POST',
        body: json,
        idempotencyKey: keyFor(json),
      });

      // Si la emisión electrónica quedó pendiente o con error, se avisa antes de volver a la lista
      const emission = response.data?.emision_electronica;
      const emissionIssue = emission?.requerida && /pendiente|error|rechaz|reject|fail/i.test(String(emission.estado));
      if (emissionIssue) {
        notify('info', 'Factura creada', 'La emisión electrónica está pendiente o tuvo un error. Revisa la factura en la lista.');
      } else {
        notify('success', 'Factura creada', 'El documento quedó registrado.');
      }

      router.replace('/(protected)/(tabs)/facturas');
    } catch (e) {
      const message = explainError(e);
      setError(message);
      notify('error', 'No se pudo crear la factura', message);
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
            <Text style={{ color: colors.blue, fontWeight: '800' }}>‹  Volver a facturas</Text>
          </Pressable>
          <Text style={styles.title}>{fromQuote ? 'Facturar cotización' : 'Nueva factura'}</Text>
          {!!error && <Text style={styles.error}>{error}</Text>}

          {loading ? (
            <ActivityIndicator color={colors.blue} style={{ marginTop: 30 }} />
          ) : !catalogs ? null : (
            <>
              <View style={styles.card}>
                <Text style={styles.eyebrow}>DOCUMENTO</Text>
                <Text style={styles.label}>Tipo de factura</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                  {(['FV', 'FT'] as const).map(t => (
                    <Pressable
                      key={t}
                      disabled={fromQuote}
                      onPress={() => {
                        setTipdoc(t);
                        const first = catalogs.prefixes?.[t]?.[0];
                        setPrefix(first?.value ?? '');
                        setDocumentNumber(String(first?.next_number ?? ''));
                        setAccountType(first?.tipcta ?? '');
                        setMovementType(first?.tipmov ?? '');
                        if (!fromQuote && !catalogs.defaults?.codsed) setBranch(String(first?.codsed || catalogs.branches?.[0]?.value || ''));
                      }}
                      style={{
                        flex: 1, padding: 11, alignItems: 'center', borderRadius: 10,
                        backgroundColor: tipdoc === t ? colors.blue : '#EFF6FF', opacity: fromQuote ? 0.65 : 1,
                      }}
                    >
                      <Text style={{ color: tipdoc === t ? colors.white : colors.navy, fontWeight: '800' }}>{t}</Text>
                    </Pressable>
                  ))}
                </View>

                <OptionPicker label="Prefijo *" value={prefix} options={prefixes} onChange={choosePrefix} placeholder="Seleccionar prefijo" />
                <Field label="Número" value={documentNumber} onChange={() => undefined} disabled />

                {fromQuote ? (
                  <Info label="Cliente" value={quote?.customer?.name ?? ''} />
                ) : (
                  <SearchPicker
                    label="Cliente *"
                    placeholder="Buscar cliente por nombre, código o documento"
                    selectedLabel={customer ? customerLabel(customer) : ''}
                    search={searchCustomers}
                    itemLabel={customerLabel}
                    itemKey={x => String(x.id)}
                    onSelect={chooseCustomer}
                  />
                )}

                {fromQuote ? (
                  <>
                    <Info label="Sede de cotización" value={optionLabel(branchOptions, branch)} />
                    <Info label="Centro de costo" value={optionLabel(centers, costCenter)} />
                    <Info label="Lista de precios" value={optionLabel(catalogs.price_lists, priceList)} />
                  </>
                ) : (
                  <>
                    {branchLocked
                      ? <Info label="Sede asignada por usuario/prefijo" value={optionLabel(branchOptions, branch)} />
                      : <OptionPicker label="Sede *" value={branch} options={branchOptions} onChange={changeBranch} />}
                    {centerLocked
                      ? <Info label="Centro de costo asignado" value={optionLabel(centers, costCenter)} />
                      : <OptionPicker label="Centro de costo *" value={costCenter} options={centers} onChange={setCostCenter} />}
                    {assignedList
                      ? <Info label="Lista de precios del cliente" value={optionLabel(catalogs.price_lists, priceList)} />
                      : <OptionPicker label="Lista de precios" value={priceList} options={catalogs.price_lists ?? []} onChange={changePriceList} placeholder="Precio base" />}
                  </>
                )}

                {!prefixHasAccount && <OptionPicker label="Tipo de cuenta *" value={accountType} options={catalogs.account_types ?? []} onChange={setAccountType} />}
                {!prefixHasMovement && <OptionPicker label="Tipo de movimiento *" value={movementType} options={catalogs.movement_types ?? []} onChange={setMovementType} />}
                <OptionPicker label="Tipo de pago" value={paymentType} options={catalogs.payment_types ?? []} onChange={setPaymentType} />
                <OptionPicker label="Forma de pago" value={paymentForm} options={catalogs.payment_forms ?? []} onChange={setPaymentForm} />
                <Field label="Detalle" value={detail} onChange={setDetail} />
              </View>

              <View style={styles.card}>
                <Text style={styles.eyebrow}>{fromQuote ? 'REFERENCIAS PENDIENTES' : 'PRODUCTOS'}</Text>
                {fromQuote ? (
                  <Text style={styles.muted}>
                    Marca las referencias que vas a facturar y ajusta la cantidad: no puede superar lo pendiente. Lo que no factures queda disponible para otra factura.
                  </Text>
                ) : (
                  <>
                    <Text style={styles.muted}>El precio se toma de la lista seleccionada; puedes escribir un precio distinto por producto.</Text>
                    <SearchPicker
                      label="Agregar producto"
                      placeholder="Buscar producto por nombre o código"
                      search={searchProducts}
                      itemLabel={x => `${x.codigo} · ${x.nombre}`}
                      itemKey={x => String(x.id)}
                      onSelect={addProduct}
                    />
                  </>
                )}

                {lines.map((line, i) => {
                  const problem = !fromQuote || line.selected ? lineProblem(line) : null;
                  return (
                    <View key={`${line.refere}-${i}`} style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, marginTop: 7 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        {fromQuote && <Switch value={Boolean(line.selected)} onValueChange={v => updateLine(i, { selected: v })} />}
                        <View style={{ flex: 1 }}>
                          <Text style={styles.moduleTitle}>{line.name}</Text>
                          <Text style={styles.muted}>{line.refere}</Text>
                        </View>
                        {!fromQuote && (
                          <Pressable onPress={() => setLines(old => old.filter((_, n) => n !== i))}>
                            <Text style={{ color: colors.red, fontWeight: '800' }}>Quitar</Text>
                          </Pressable>
                        )}
                      </View>

                      {fromQuote ? (
                        line.selected && <>
                          <Text style={[styles.muted, { marginTop: 7 }]}>Unidad: {line.unitLabel || '—'}</Text>
                          <Field
                            label={`Cantidad a facturar (pendiente: ${formatQty(line.pending ?? 0)})`}
                            value={line.quantity}
                            onChange={v => updateLine(i, { quantity: v })}
                            numeric
                          />
                        </>
                      ) : (
                        <>
                          <OptionPicker label="Unidad" value={line.unitId ?? ''} options={line.units ?? []} onChange={v => changeLineUnit(i, v)} />
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <View style={{ flex: 1 }}><Field label="Cantidad" value={line.quantity} onChange={v => updateLine(i, { quantity: v })} numeric /></View>
                            <View style={{ flex: 1 }}><Field label="Precio" value={line.priceEdited ? line.price : priceInput(productUnitPrice(line.product, branch, priceList, line.unitId ?? ''))} onChange={v => updateLine(i, { price: v, priceEdited: true })} numeric /></View>
                          </View>
                        </>
                      )}
                      {!!problem && <Text style={{ color: colors.red, fontSize: 12 }}>{problem}</Text>}
                    </View>
                  );
                })}
                {!lines.length && <Text style={styles.empty}>No hay productos o cantidades pendientes.</Text>}
              </View>

              <Pressable disabled={!allowed || saving} onPress={submit} style={[styles.button, { opacity: !allowed || saving ? 0.5 : 1 }]}>
                {saving ? <ActivityIndicator color={colors.white} /> : <Text style={styles.buttonText}>{fromQuote ? 'Crear factura' : 'Crear y emitir factura'}</Text>}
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

function productUnits(product: Row): PickerOption[] {
  const units: PickerOption[] = product.unidad_id ? [{
    value: String(product.unidad_id),
    label: product.unidad_nombre || 'Unidad base',
  }] : [];
  if (product.unidad_paquete_id && String(product.unidad_paquete_id) !== String(product.unidad_id)) {
    units.push({
      value: String(product.unidad_paquete_id),
      label: `${product.unidad_paquete_nombre || 'Unidad de paquete'} × ${product.factor_paquete || 1}`,
    });
  }
  return units;
}

function unitName(product: Row | null | undefined, unitId: string) {
  if (!product) return '';
  return productUnits(product).find(unit => unit.value === String(unitId))?.label ?? '';
}
