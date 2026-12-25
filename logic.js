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

export const FUENTES = ['Sueldo', 'Software', 'ConfíaTec', 'Ventas', 'Otros'];

export const miParte = g => g.compartido ? Math.round(g.monto * g.parte / 100) : g.monto;

// Los gastos vistos desde mi bolsillo: en los compartidos cuenta solo mi parte.
export const mios = gastos => gastos.map(g => ({ ...g, monto: miParte(g) }));

// Plata que debería tener hoy: lo contado la última vez más todo lo que entró y salió después.
export function disponible({ saldo, gastos, ingresos = [], prestamos = [], pagosPareja = [] }) {
  if (!saldo) return null;
  const nuevo = m => m.creado > saldo.creado && m.fecha >= saldo.fecha;
  const suma = lista => total(lista.filter(nuevo));
  return saldo.monto
    + suma(ingresos)
    - suma(gastos.filter(g => g.pagadoPor !== 'pareja'))
    - suma(prestamos.filter(p => p.deAhorros))
    + suma(prestamos.flatMap(p => p.abonos))
    + suma(pagosPareja);
}

// Positivo: la pareja me debe. Negativo: yo le debo. Un pago positivo es plata que me dio.
export function saldoPareja({ gastos, pagosPareja = [] }) {
  const deuda = gastos.filter(g => g.compartido).reduce((s, g) =>
    s + (g.pagadoPor === 'pareja' ? -miParte(g) : g.monto - miParte(g)), 0);
  return deuda - total(pagosPareja);
}

export function fijosPendientes(fijos, gastos, mes) {
  return fijos.filter(f => !f.omitidos?.includes(mes) &&
    !gastos.some(g => g.fijoId === f.id && g.mesFijo === mes));
}

export function estado(gastado, limite) {
  if (!limite) return '';
  if (gastado > limite) return 'pasado';
  return gastado >= limite * 0.8 ? 'cerca' : 'bien';
}

export function serie({ gastos, ingresos }, mesFinal, cuantos) {
  return Array.from({ length: cuantos }, (_, i) => {
    const mes = moverMes(mesFinal, i - cuantos + 1);
    return { mes, ingresos: total(delMes(ingresos, mes)), gastos: total(delMes(mios(gastos), mes)) };
  });
}

// Lo que entró por cada fuente en un mes ('2027-01') o en un año ('2027').
export function porFuente(ingresos, periodo) {
  return Object.fromEntries(FUENTES.map(fuente => {
    const lista = ingresos.filter(i => i.fuente === fuente && i.fecha.startsWith(periodo));
    return [fuente, { total: total(lista), veces: lista.length }];
  }));
}

export const NEGOCIOS = ['ConfíaTec', 'Software', 'Ventas'];

// Entró, costó y quedó por negocio en un mes o en un año. En los compartidos cuesta solo mi parte.
export function porNegocio(ingresos, gastos, periodo) {
  const delPeriodo = lista => lista.filter(m => m.fecha.startsWith(periodo));
  return Object.fromEntries(NEGOCIOS.map(n => {
    const entro = total(delPeriodo(ingresos).filter(i => i.fuente === n));
    const costos = total(mios(delPeriodo(gastos).filter(g => g.negocio === n)));
    return [n, { entro, costos, quedo: entro - costos }];
  }));
}

// Los extras son ganancia: a lo que no es sueldo se le restan los costos de los negocios.
export function extrasYSueldo(ingresos, mes, gastos = []) {
  const lista = ingresos.filter(i => i.fecha.startsWith(mes));
  const sueldo = total(lista.filter(i => i.fuente === 'Sueldo'));
  const costos = total(mios(gastos.filter(g => g.negocio && g.fecha.startsWith(mes))));
  return { sueldo, extras: total(lista) - sueldo - costos };
}

// Meses seguidos en que los ingresos extra igualan el sueldo. El mes en curso suma si ya cumple.
export function mesesSeguidos(ingresos, mesActual, gastos = []) {
  const cumple = m => {
    const { sueldo, extras } = extrasYSueldo(ingresos, m, gastos);
    return sueldo > 0 && extras >= sueldo;
  };
  let n = cumple(mesActual) ? 1 : 0;
  for (let m = moverMes(mesActual, -1); cumple(m); m = moverMes(m, -1)) n++;
  return n;
}

export function vacio() {
  return { version: 1, gastos: [], ingresos: [], saldo: null, prestamos: [], pagosPareja: [],
    fijos: [], presupuestos: {}, cuadres: [], metas: { clientes: 1, resenas: 0 },
    pareja: { nombre: 'Mi pareja', parte: 50 } };
}

export function leerRespaldo(texto) {
  const datos = JSON.parse(texto);
  const mal = () => { throw new Error('El archivo no es un respaldo válido.'); };
  if (!datos || !Array.isArray(datos.gastos)) mal();
  const todo = { ...vacio(), ...datos };
  const fechaOk = f => /^\d{4}-\d{2}-\d{2}$/.test(f);
  const numOk = n => Number.isFinite(n) && n >= 0;
  const conId = m => m && typeof m.id === 'string';
  const movimiento = m => conId(m) && numOk(m.monto) && m.monto > 0 && fechaOk(m.fecha);
  const listas = {
    gastos: g => movimiento(g) && CATEGORIAS.includes(g.categoria),
    ingresos: i => movimiento(i) && FUENTES.includes(i.fuente),
    prestamos: p => movimiento(p) && typeof p.persona === 'string' && Array.isArray(p.abonos) && p.abonos.every(movimiento),
    pagosPareja: p => conId(p) && Number.isFinite(p.monto) && fechaOk(p.fecha),
    fijos: f => conId(f) && numOk(f.monto) && typeof f.nombre === 'string' && CATEGORIAS.includes(f.categoria),
    cuadres: c => c && fechaOk(c.fecha) && Number.isFinite(c.contado) && Number.isFinite(c.esperado),
  };
  for (const [nombre, ok] of Object.entries(listas)) {
    if (!Array.isArray(todo[nombre]) || !todo[nombre].every(ok)) mal();
  }
  const s = todo.saldo;
  if (s && !(numOk(s.monto) && fechaOk(s.fecha))) mal();
  if (!Object.values(todo.presupuestos).every(numOk)) mal();
  return { ...todo, version: 1 };
}
