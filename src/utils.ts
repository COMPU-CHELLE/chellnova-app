/**
 * Convierte lo digitado ("1,5", "1.234,56", "1234.5") en número.
 * En teléfonos configurados en español el teclado numérico escribe coma decimal;
 * `Number('1,5')` daría NaN. Devuelve null si el texto no es un número válido.
 */
export function parseDecimal(value: string | number | null | undefined): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;

  let text = String(value ?? '').trim().replace(/\s/g, '');
  if (!text) return null;

  const hasComma = text.includes(',');
  const hasDot = text.includes('.');

  if (hasComma && hasDot) {
    // El último separador es el decimal; el otro es de miles
    text =
      text.lastIndexOf(',') > text.lastIndexOf('.')
        ? text.replace(/\./g, '').replace(',', '.')
        : text.replace(/,/g, '');
  } else if (hasComma) {
    text = text.replace(/,/g, '.');
  } else if (hasDot && (text.match(/\./g) ?? []).length > 1) {
    text = text.replace(/\./g, ''); // 1.234.567 -> miles
  }

  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

/** Precio unitario con IVA para la lista, sede y unidad seleccionadas (misma regla del ERP). */
export function productUnitPrice(product: any, branchId: string, priceListId: string, unitId: string): number {
  const listPrice = branchId && priceListId ? (product?.precios ?? []).find((row: any) =>
    String(row.lista_id) === priceListId && String(row.sede_id) === branchId,
  ) : undefined;
  const iva = Number(product?.iva ?? 0);
  const base = listPrice
    ? Math.round(Number(listPrice.valor ?? 0) * (1 + iva / 100) * 100) / 100
    : Number(product?.precio_venta ?? 0);
  const packageId = String(product?.unidad_paquete_id ?? '');
  const factor = Number(product?.factor_paquete || 1);
  const isPackage = packageId && unitId === packageId;
  return isPackage ? base / factor : base;
}

/** Precio compacto para los campos editables de los formularios. */
export function priceInput(value: number): string {
  return String(value);
}

/** Cantidad sin ceros sobrantes (hasta 4 decimales). */
export function formatQty(value: number): string {
  return String(Number(value.toFixed(4)));
}

/** Clave única por intento de envío; la API la usa para no duplicar documentos al reintentar. */
export function newIdempotencyKey(): string {
  const hex = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0');
  return `${Date.now().toString(36)}-${hex()}${hex()}-${hex()}${hex()}`;
}

/** Fecha local AAAA-MM-DD (toISOString usa UTC y después de las 7 p. m. en Colombia ya sería "mañana"). */
export function todayLocal(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Texto para el parámetro de búsqueda en la URL. */
export const searchQuery = (query: string) => (query ? `&search=${encodeURIComponent(query)}` : '');
