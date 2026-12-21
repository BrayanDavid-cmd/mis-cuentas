// Cálculos puros: no tocan la pantalla ni el almacenamiento.
export const CATEGORIAS = ['Casa', 'Comida', 'Transporte', 'Personal', 'Negocio', 'Gustos', 'Otros'];

export function parseMonto(texto) {
  return Number(String(texto).replace(/\D/g, '')) || 0;
}

export function formatCOP(n) {
  const cifra = String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '-$' : '$') + cifra;
}

// Fecha del celular (AAAA-MM-DD). toISOString daría la fecha UTC, un día adelante en las noches.
export function fechaLocal(d = new Date()) {
  const dos = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

export function moverMes(mes, delta) {
  const [a, m] = mes.split('-').map(Number);
  return fechaLocal(new Date(a, m - 1 + delta, 1)).slice(0, 7);
}

export function delMes(gastos, mes) {
  return gastos
    .filter(g => g.fecha.startsWith(mes))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado);
}

export function total(gastos) {
  return gastos.reduce((s, g) => s + g.monto, 0);
}

export function porCategoria(gastos) {
  const sumas = new Map();
  for (const g of gastos) sumas.set(g.categoria, (sumas.get(g.categoria) || 0) + g.monto);
  return [...sumas].sort((a, b) => b[1] - a[1]);
}

export function pendiente(prestamo) {
  return prestamo.monto - total(prestamo.abonos);
}

export function totalPorCobrar(prestamos) {
  return prestamos.reduce((s, p) => s + pendiente(p), 0);
}

// Solo cuenta lo anotado después de contar el saldo: gastos y préstamos
// "de ahorros" restan, y los abonos que te consignan suman.
export function ahorroActual(saldo, gastos, prestamos = []) {
  if (!saldo) return null;
  const nuevo = m => m.creado > saldo.creado && m.fecha >= saldo.fecha;
  const sale = m => m.deAhorros && nuevo(m);
  return saldo.monto - total(gastos.filter(sale)) - total(prestamos.filter(sale)) +
    total(prestamos.flatMap(p => p.abonos).filter(nuevo));
}

export function leerRespaldo(texto) {
  const datos = JSON.parse(texto);
  const fechaOk = f => /^\d{4}-\d{2}-\d{2}$/.test(f);
  const montoOk = n => Number.isFinite(n) && n >= 0;
  const gastoOk = g => g && typeof g.id === 'string' && montoOk(g.monto) && g.monto > 0 &&
    CATEGORIAS.includes(g.categoria) && fechaOk(g.fecha);
  if (!datos || !Array.isArray(datos.gastos) || !datos.gastos.every(gastoOk)) {
    throw new Error('El archivo no es un respaldo válido.');
  }
  const s = datos.saldo;
  if (s && !(montoOk(s.monto) && fechaOk(s.fecha))) throw new Error('El saldo del respaldo no es válido.');
  const prestamos = datos.prestamos ?? [];
  const movimientoOk = m => m && typeof m.id === 'string' && montoOk(m.monto) && m.monto > 0 && fechaOk(m.fecha);
  const prestamoOk = p => movimientoOk(p) && typeof p.persona === 'string' &&
    Array.isArray(p.abonos) && p.abonos.every(movimientoOk);
  if (!Array.isArray(prestamos) || !prestamos.every(prestamoOk)) {
    throw new Error('Los préstamos del respaldo no son válidos.');
  }
  return { version: 1, gastos: datos.gastos, saldo: s || null, prestamos };
}
