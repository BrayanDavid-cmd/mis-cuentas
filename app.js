import * as L from './logic.js';
import { $, el, estado, vistas, nuevoId, nombreMes, nombreDia, pintar, recargar, aplicar, avisar, fila, barra, formulario, icono, marcarError } from './ui.js';
import './deudas.js';
import './resumen.js';
import { CLAVE_RESPALDO } from './ajustes.js';

let editando = null;

function pintarMovimientos() {
  const { datos, mes } = estado;
  const gastos = L.delMes(datos.gastos, mes);
  const ingresos = L.delMes(datos.ingresos, mes);
  const propios = L.mios(gastos);
  const suma = L.total(propios);
  $('mesNombre').textContent = nombreMes(mes);
  $('totalMes').textContent = L.formatCOP(suma);
  $('entroMes').textContent = L.formatCOP(L.total(ingresos));

  const tengo = L.disponible(datos);
  $('disponible').textContent = tengo === null ? 'Anotar mis ahorros' : L.formatCOP(tengo);
  $('disponible').classList.toggle('pide', tengo === null);
  const deben = L.totalPorCobrar(datos.prestamos) + Math.max(L.saldoPareja(datos), 0);
  $('reparto').hidden = deben <= 0;
  $('heroDeben').textContent = L.formatCOP(deben);
  $('parteDisponible').style.flexGrow = Math.max(tengo ?? 0, 0);
  $('partePrestado').style.flexGrow = deben;

  const pendientes = mes === L.fechaLocal().slice(0, 7) ? L.fijosPendientes(datos.fijos, datos.gastos, mes) : [];
  $('porPagar').hidden = !pendientes.length;
  $('listaFijos').replaceChildren(...pendientes.sort((a, b) => (a.dia || 99) - (b.dia || 99)).map(f => fila({
    titulo: f.nombre,
    pie: f.dia ? `Día ${f.dia}` : 'Sin fecha fija',
    valor: L.formatCOP(f.monto),
    dibujo: f.categoria,
    alTocar: () => pagarFijo(f),
  })));

  // Categorías: con presupuesto, la barra es contra el límite; sin él, contra el total del mes.
  const porCat = new Map(L.porCategoria(propios));
  for (const [c, limite] of Object.entries(datos.presupuestos)) if (limite && !porCat.has(c)) porCat.set(c, 0);
  $('bloqueCategorias').hidden = !porCat.size;
  $('categorias').replaceChildren(...[...porCat].map(([nombre, valor]) => {
    const limite = datos.presupuestos[nombre];
    const como = L.estado(valor, limite);
    const div = el('div', 'cat');
    div.append(el('span', '', nombre),
      el('b', '', limite ? `${L.formatCOP(valor)} de ${L.formatCOP(limite)}` : L.formatCOP(valor)),
      barra(valor / (limite || suma), como));
    if (como === 'pasado') div.append(el('small', 'alerta pasado', `⚠ Te pasaste ${L.formatCOP(valor - limite)}`));
    if (como === 'cerca') div.append(el('small', 'alerta', valor === limite ? 'Llegaste al límite' : `Te quedan ${L.formatCOP(limite - valor)}`));
    return div;
  }));

  const todos = [...gastos, ...ingresos.map(i => ({ ...i, esIngreso: true }))]
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado);
  $('lista').replaceChildren(...(todos.length ? [el('h2', 'seccion', 'Movimientos')] : []), ...[...new Set(todos.map(m => m.fecha))].map(fecha => {
    const grupo = el('div', 'dia');
    const filas = el('ul', 'tarjeta');
    filas.append(...todos.filter(m => m.fecha === fecha).map(m => m.esIngreso
      ? fila({ titulo: m.nota || m.fuente, pie: m.nota ? m.fuente : 'Ingreso', valor: `+${L.formatCOP(m.monto)}`,
          clase: 'entra', dibujo: 'Ingreso', alTocar: () => abrirIngreso(m) })
      : fila({ titulo: m.nota || m.categoria,
          pie: [m.nota ? m.categoria : '', m.negocio,
            m.compartido ? `tu parte de ${L.formatCOP(m.monto)}${m.pagadoPor === 'pareja' ? ', pagó tu pareja' : ''}` : ''].filter(Boolean).join(', '),
          valor: L.formatCOP(L.miParte(m)), dibujo: m.categoria, alTocar: () => abrirGasto(m) })));
    grupo.append(el('h3', '', nombreDia(fecha)), filas);
    return grupo;
  }));
  $('vacio').hidden = todos.length > 0;
}
vistas.push(pintarMovimientos);

// Avisa solo cuando este gasto es el que hace pasar el límite.
function guardarGasto(gasto) {
  const otros = estado.datos.gastos.filter(g => g.id !== gasto.id);
  const mes = gasto.fecha.slice(0, 7);
  const gastado = lista => L.total(L.mios(L.delMes(lista, mes)).filter(g => g.categoria === gasto.categoria));
  const limite = estado.datos.presupuestos[gasto.categoria];
  const antes = L.estado(gastado(estado.datos.gastos), limite);
  estado.mes = mes;
  if (!aplicar({ gastos: [...otros, gasto] })) return false;
  if (antes !== 'pasado' && L.estado(gastado(estado.datos.gastos), limite) === 'pasado') {
    avisar(`⚠ Te pasaste del presupuesto de ${gasto.categoria}`);
  }
  return true;
}

function pagarFijo(f) {
  const mes = estado.mes;
  formulario({
    titulo: f.nombre,
    ayuda: 'Confirma el pago de este mes.',
    campos: [
      { id: 'monto', etiqueta: 'Valor', tipo: 'monto', valor: f.monto },
      { id: 'fecha', etiqueta: 'Fecha', tipo: 'fecha', valor: L.fechaLocal() },
      { id: 'omitir', etiqueta: 'Ya estaba pagado antes de contar mi saldo (no anotar)', tipo: 'check' },
    ],
    guardar: v => {
      if (v.omitir) {
        aplicar({ fijos: estado.datos.fijos.map(x => x.id === f.id ? { ...x, omitidos: [...(x.omitidos || []), mes] } : x) });
        return;
      }
      if (!v.monto) return ['monto', 'Escribe el valor.'];
      if (!v.fecha) return ['fecha', 'Elige la fecha.'];
      guardarGasto({ id: nuevoId(), creado: Date.now(), monto: v.monto, categoria: f.categoria, nota: f.nombre,
        fecha: v.fecha, fijoId: f.id, mesFijo: mes, negocio: f.categoria === 'Negocio' ? f.negocio || '' : '',
        compartido: !!f.compartido, parte: estado.datos.pareja.parte, pagadoPor: 'yo' });
    },
  });
}

function abrirIngreso(i) {
  const costo = i && estado.datos.gastos.find(g => g.ingresoId === i.id);
  formulario({
    titulo: i ? 'Editar ingreso' : 'Nuevo ingreso',
    campos: [
      { id: 'monto', etiqueta: 'Monto', tipo: 'monto', valor: i?.monto },
      { id: 'fuente', etiqueta: '¿De dónde viene?', tipo: 'opciones', opciones: L.FUENTES, valor: i?.fuente },
      { id: 'costo', etiqueta: '¿Cuánto te costó este trabajo? (opcional)', tipo: 'monto', valor: costo?.monto,
        visibleSi: ['fuente', L.NEGOCIOS] },
      { id: 'nota', etiqueta: 'Nota (opcional)', valor: i?.nota },
      { id: 'fecha', etiqueta: 'Fecha', tipo: 'fecha', valor: i?.fecha || L.fechaLocal() },
    ],
    guardar: ({ costo: valorCosto, ...v }) => {
      if (!v.monto) return ['monto', 'Escribe el monto.'];
      if (!v.fecha) return ['fecha', 'Elige la fecha.'];
      const ingreso = { id: i?.id || nuevoId(), creado: i?.creado || Date.now(), ...v };
      const gastos = estado.datos.gastos.filter(g => g.ingresoId !== ingreso.id);
      // El gasto lleva la misma fecha y hora de anotado que su ingreso: entran o salen juntos del saldo.
      if (valorCosto && L.NEGOCIOS.includes(v.fuente)) {
        gastos.push({ id: nuevoId(), ...costo, monto: valorCosto, categoria: 'Negocio', negocio: v.fuente,
          nota: v.nota ? `Costo: ${v.nota}` : `Costo de ${v.fuente}`, fecha: v.fecha, creado: ingreso.creado,
          ingresoId: ingreso.id });
      }
      estado.mes = v.fecha.slice(0, 7);
      aplicar({ ingresos: [...estado.datos.ingresos.filter(x => x.id !== ingreso.id), ingreso], gastos });
    },
    borrar: i && (() => {
      aplicar({ ingresos: estado.datos.ingresos.filter(x => x.id !== i.id),
        gastos: estado.datos.gastos.filter(g => g.ingresoId !== i.id) });
      avisar(costo ? 'Ingreso y su costo borrados' : 'Ingreso borrado', () => aplicar({
        ingresos: [...estado.datos.ingresos, i],
        gastos: costo ? [...estado.datos.gastos, costo] : estado.datos.gastos }));
    }),
  });
}

function abrirSaldo() {
  const esperado = L.disponible(estado.datos);
  formulario({
    titulo: esperado === null ? '¿Cuánto tienes ahorrado hoy?' : 'Cuadrar mi plata',
    ayuda: esperado === null
      ? 'Cuenta lo real: banco, Nequi y efectivo. Desde hoy la app suma lo que entra y resta lo que sale.'
      : `Según tus anotaciones deberías tener ${L.formatCOP(esperado)}. Cuenta banco, Nequi y efectivo y escribe lo que hay de verdad.`,
    campos: [{ id: 'monto', etiqueta: 'Tengo en total', tipo: 'monto' }],
    guardar: v => {
      if (!v.monto) return ['monto', 'Escribe cuánto tienes.'];
      const saldo = { monto: v.monto, fecha: L.fechaLocal(), creado: Date.now() };
      const cuadres = esperado === null ? estado.datos.cuadres
        : [...estado.datos.cuadres, { fecha: saldo.fecha, contado: v.monto, esperado }];
      if (!aplicar({ saldo, cuadres }) || esperado === null) return;
      const dif = v.monto - esperado;
      avisar(dif === 0 ? 'Todo cuadra.'
        : dif < 0 ? `Se fueron ${L.formatCOP(-dif)} sin anotar.` : `Tienes ${L.formatCOP(dif)} más de lo anotado.`);
    },
  });
}

function abrirGasto(g) {
  editando = g || null;
  $('formGasto').reset();
  $('errorGasto').textContent = '';
  $('tituloGasto').textContent = g ? 'Editar gasto' : 'Nuevo gasto';
  $('borrar').hidden = !g;
  $('monto').value = g ? L.formatCOP(g.monto).slice(1) : '';
  $('nota').value = g?.nota || '';
  $('fecha').value = g?.fecha || L.fechaLocal();
  $('compartido').checked = !!g?.compartido;
  $('pagadoPor').value = g?.pagadoPor || 'yo';
  $('bloquePago').hidden = !g?.compartido;
  $('negocio').value = g?.negocio || '';
  $('bloqueNegocio').hidden = g?.categoria !== 'Negocio';
  if (g) document.querySelector(`input[name=categoria][value="${g.categoria}"]`).checked = true;
  $('dlgGasto').showModal();
}
$('compartido').onchange = () => { $('bloquePago').hidden = !$('compartido').checked; };

$('chips').append(...L.CATEGORIAS.map(c => {
  const label = el('label');
  const radio = el('input');
  Object.assign(radio, { type: 'radio', name: 'categoria', value: c });
  const chip = el('span');
  chip.append(icono(c), c);
  label.append(radio, chip);
  return label;
}));

const OPCIONES_NEGOCIO = [['', 'Ninguno en particular'], ...L.NEGOCIOS.map(n => [n, n])];
$('negocio').append(...OPCIONES_NEGOCIO.map(([valor, texto]) => {
  const op = el('option', '', texto);
  op.value = valor;
  return op;
}));
$('chips').addEventListener('change', e => { $('bloqueNegocio').hidden = e.target.value !== 'Negocio'; });

$('monto').addEventListener('input', () => {
  const n = L.parseMonto($('monto').value);
  $('monto').value = n ? L.formatCOP(n).slice(1) : '';
});

$('formGasto').addEventListener('submit', e => {
  e.preventDefault();
  const monto = L.parseMonto($('monto').value);
  const categoria = document.querySelector('input[name=categoria]:checked')?.value;
  if (!monto) return marcarError($('monto'), $('errorGasto'), 'Escribe el monto.');
  if (!categoria) return marcarError(document.querySelector('input[name=categoria]'), $('errorGasto'), 'Elige una categoría.');
  if (!$('fecha').value) return marcarError($('fecha'), $('errorGasto'), 'Elige la fecha.');
  const compartido = $('compartido').checked;
  const gasto = {
    ...editando,
    id: editando?.id || nuevoId(),
    creado: editando?.creado || Date.now(),
    monto,
    categoria,
    nota: $('nota').value.trim(),
    fecha: $('fecha').value,
    compartido,
    parte: editando?.compartido ? editando.parte : estado.datos.pareja.parte,
    pagadoPor: compartido ? $('pagadoPor').value : 'yo',
    negocio: categoria === 'Negocio' ? $('negocio').value : '',
  };
  if (guardarGasto(gasto)) $('dlgGasto').close();
});

$('borrar').onclick = () => {
  const borrado = editando;
  if (!aplicar({ gastos: estado.datos.gastos.filter(g => g.id !== borrado.id) })) return;
  $('dlgGasto').close();
  avisar('Gasto borrado', () => aplicar({ gastos: [...estado.datos.gastos, borrado] }));
};

$('ahorro').onclick = abrirSaldo;

document.querySelectorAll('[data-cerrar]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });

$('nuevo').onclick = () => abrirGasto();
$('nuevoIngreso').onclick = () => abrirIngreso();
$('cargar').onclick = () => $('importar').click();
for (const pestana of document.querySelectorAll('nav button')) {
  pestana.onclick = () => {
    const vista = pestana.dataset.vista;
    for (const v of document.querySelectorAll('.vista')) v.hidden = v.id !== `vista${vista}`;
    for (const b of document.querySelectorAll('nav button')) b.removeAttribute('aria-current');
    pestana.setAttribute('aria-current', 'page');
    $('accionesGastos').hidden = vista !== 'Gastos';
    $('nuevoPrestamo').hidden = vista !== 'Deudas';
    scrollTo(0, 0);
  };
}
$('mesAntes').onclick = () => { estado.mes = L.moverMes(estado.mes, -1); pintar(); };
$('mesDespues').onclick = () => { estado.mes = L.moverMes(estado.mes, 1); pintar(); };

$('exportar').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(estado.datos, null, 2)], { type: 'application/json' }));
  const a = el('a');
  a.href = url;
  a.download = `respaldo-cuentas-${L.fechaLocal()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  localStorage.setItem(CLAVE_RESPALDO, L.fechaLocal());
  pintar();
};

$('importar').onchange = async e => {
  const archivo = e.target.files[0];
  e.target.value = '';
  if (!archivo) return;
  let nuevos;
  try {
    nuevos = L.leerRespaldo(await archivo.text());
  } catch {
    return avisar('Ese archivo no es un respaldo válido.');
  }
  const anterior = estado.datos;
  if (aplicar(nuevos)) avisar(`Respaldo cargado: ${nuevos.gastos.length} gastos`, () => aplicar(anterior));
};

// Llave pública para las notificaciones; la privada vive en los secretos de GitHub.
const LLAVE_PUSH = 'BM-U05oJOa13TOfwJVf_RLf-HdhsvtD9tmIV2WLeP14tI4ofiH-Gj0X3Tfs2sj4tLCZLtYlhcUEpAkS7f6ohMJs';

$('recordatorios').onclick = () => {
  $('estadoAvisos').textContent = '';
  $('dlgAvisos').showModal();
};

$('activar').onclick = async () => {
  const estado = t => { $('estadoAvisos').textContent = t; };
  if (!('PushManager' in window)) {
    return estado('En iPhone primero agrega la app a la pantalla de inicio (iOS 16.4 o superior) y ábrela desde el ícono.');
  }
  if (await Notification.requestPermission() !== 'granted') {
    return estado('No diste permiso. Puedes activarlo en Ajustes > Notificaciones.');
  }
  estado('Activando…');
  try {
    const registro = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, no) => setTimeout(no, 10000)),
    ]);
    const suscripcion = await registro.pushManager.subscribe(
      { userVisibleOnly: true, applicationServerKey: LLAVE_PUSH });
    $('codigo').value = JSON.stringify(suscripcion);
    $('bloqueCodigo').hidden = $('copiar').hidden = false;
    estado('Permiso listo. Copia el código y pégalo en GitHub como el secreto SUSCRIPCION.');
  } catch {
    estado('No se pudo activar. Cierra la app, ábrela con internet e intenta otra vez.');
  }
};

$('copiar').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('codigo').value);
    $('estadoAvisos').textContent = 'Código copiado.';
  } catch {
    $('codigo').select();
    $('estadoAvisos').textContent = 'Selecciona el texto y cópialo.';
  }
};

// Si hay otra pestaña abierta, no pisar sus cambios.
window.addEventListener('storage', recargar);

navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
pintar();
