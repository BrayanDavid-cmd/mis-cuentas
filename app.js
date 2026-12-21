import * as L from './logic.js';
import { cargar, guardar } from './store.js';

const $ = id => document.getElementById(id);
const CLAVE_RESPALDO = 'finanzas.ultimoRespaldo';

let datos = cargar();
let mes = L.fechaLocal().slice(0, 7);
let editando = null;
let abierto = null; // id del préstamo que se está viendo

const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function el(tag, clase, texto) {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function nombreMes(m) {
  const [a, n] = m.split('-').map(Number);
  return new Date(a, n - 1, 1).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
}

function nombreDia(f) {
  const [a, m, d] = f.split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });
}

function pintar() {
  const gastos = L.delMes(datos.gastos, mes);
  const suma = L.total(gastos);
  $('mesNombre').textContent = nombreMes(mes);
  $('totalMes').textContent = L.formatCOP(suma);

  const ahorro = L.ahorroActual(datos.saldo, datos.gastos, datos.prestamos);
  $('disponible').textContent = ahorro === null ? 'Anotar mis ahorros' : L.formatCOP(ahorro);
  $('disponible').classList.toggle('pide', ahorro === null);
  const deben = L.totalPorCobrar(datos.prestamos);
  const tengo = Math.max(ahorro ?? 0, 0);
  $('reparto').hidden = deben <= 0;
  $('heroDeben').textContent = L.formatCOP(deben);
  $('parteDisponible').style.flexGrow = tengo;
  $('partePrestado').style.flexGrow = deben;

  $('categorias').replaceChildren(...L.porCategoria(gastos).map(([nombre, valor]) => {
    const fila = el('div', 'cat');
    const barra = el('div', 'barra');
    barra.append(el('i'));
    barra.firstChild.style.width = `${(valor / suma) * 100}%`;
    fila.append(el('span', '', nombre), el('b', '', L.formatCOP(valor)), barra);
    return fila;
  }));

  const dias = [...new Set(gastos.map(g => g.fecha))];
  $('lista').replaceChildren(...dias.map(fecha => {
    const grupo = el('div', 'dia');
    const filas = el('ul', 'tarjeta');
    filas.append(...gastos.filter(g => g.fecha === fecha).map(g => {
      const li = el('li');
      const b = el('button', 'gasto');
      b.type = 'button';
      const izq = el('span', 'detalle');
      izq.append(el('strong', '', g.nota || g.categoria));
      const pie = [g.nota ? g.categoria : '', g.deAhorros ? 'de ahorros' : ''].filter(Boolean).join(', ');
      if (pie) izq.append(el('small', '', pie));
      b.append(izq, el('b', '', L.formatCOP(g.monto)));
      b.onclick = () => abrirGasto(g);
      li.append(b);
      return li;
    }));
    grupo.append(el('h3', '', fecha === L.fechaLocal() ? 'Hoy' : nombreDia(fecha)), filas);
    return grupo;
  }));
  $('categorias').hidden = !gastos.length;
  $('vacio').hidden = gastos.length > 0;

  pintarPrestamos();

  const ultimo = localStorage.getItem(CLAVE_RESPALDO);
  $('ultimoRespaldo').textContent = ultimo
    ? `Último respaldo: ${nombreDia(ultimo)}`
    : 'Los datos están solo en este celular. Guarda un respaldo de vez en cuando.';
}

// Guarda primero; si falla, la pantalla no finge que quedó guardado.
function aplicar(nuevos) {
  try {
    guardar(nuevos);
  } catch {
    avisar('No se pudo guardar. Revisa el espacio del celular.');
    return false;
  }
  datos = nuevos;
  pintar();
  return true;
}

let temporizador;
function avisar(texto, deshacer) {
  clearTimeout(temporizador);
  $('avisoTexto').textContent = texto;
  $('deshacer').hidden = !deshacer;
  $('deshacer').onclick = () => { $('aviso').hidden = true; deshacer(); };
  $('aviso').hidden = false;
  temporizador = setTimeout(() => { $('aviso').hidden = true; }, 6000);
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
  $('deAhorros').checked = !!g?.deAhorros;
  if (g) document.querySelector(`input[name=categoria][value="${g.categoria}"]`).checked = true;
  $('dlgGasto').showModal();
}

$('chips').append(...L.CATEGORIAS.map(c => {
  const label = el('label');
  const radio = el('input');
  Object.assign(radio, { type: 'radio', name: 'categoria', value: c });
  label.append(radio, el('span', '', c));
  return label;
}));

for (const input of [$('monto'), $('saldoMonto'), $('prestamoMonto'), $('abonoMonto')]) {
  input.addEventListener('input', () => {
    const n = L.parseMonto(input.value);
    input.value = n ? L.formatCOP(n).slice(1) : '';
  });
}

$('formGasto').addEventListener('submit', e => {
  e.preventDefault();
  const monto = L.parseMonto($('monto').value);
  const categoria = document.querySelector('input[name=categoria]:checked')?.value;
  if (!monto) return void ($('errorGasto').textContent = 'Escribe el monto.');
  if (!categoria) return void ($('errorGasto').textContent = 'Elige una categoría.');
  const gasto = {
    id: editando?.id || nuevoId(),
    creado: editando?.creado || Date.now(),
    monto,
    categoria,
    nota: $('nota').value.trim(),
    fecha: $('fecha').value,
    deAhorros: $('deAhorros').checked,
  };
  const otros = datos.gastos.filter(g => g.id !== gasto.id);
  mes = gasto.fecha.slice(0, 7);
  if (aplicar({ ...datos, gastos: [...otros, gasto] })) $('dlgGasto').close();
});

$('borrar').onclick = () => {
  const borrado = editando;
  if (!aplicar({ ...datos, gastos: datos.gastos.filter(g => g.id !== borrado.id) })) return;
  $('dlgGasto').close();
  avisar('Gasto borrado', () => aplicar({ ...datos, gastos: [...datos.gastos, borrado] }));
};

$('ahorro').onclick = () => {
  const actual = L.ahorroActual(datos.saldo, datos.gastos, datos.prestamos);
  $('saldoMonto').value = actual > 0 ? L.formatCOP(actual).slice(1) : '';
  $('dlgSaldo').showModal();
};

$('formSaldo').addEventListener('submit', e => {
  e.preventDefault();
  const saldo = { monto: L.parseMonto($('saldoMonto').value), fecha: L.fechaLocal(), creado: Date.now() };
  if (aplicar({ ...datos, saldo })) $('dlgSaldo').close();
});

document.querySelectorAll('[data-cerrar]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });

$('nuevo').onclick = () => abrirGasto();
for (const pestana of document.querySelectorAll('nav button')) {
  pestana.onclick = () => {
    const vista = pestana.dataset.vista;
    for (const v of document.querySelectorAll('.vista')) v.hidden = v.id !== `vista${vista}`;
    for (const b of document.querySelectorAll('nav button')) b.removeAttribute('aria-current');
    pestana.setAttribute('aria-current', 'page');
    $('nuevo').hidden = vista !== 'Gastos';
    $('nuevoPrestamo').hidden = vista !== 'Prestamos';
    scrollTo(0, 0);
  };
}
$('mesAntes').onclick = () => { mes = L.moverMes(mes, -1); pintar(); };
$('mesDespues').onclick = () => { mes = L.moverMes(mes, 1); pintar(); };

$('exportar').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }));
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
  const anterior = datos;
  if (aplicar(nuevos)) avisar(`Respaldo cargado: ${nuevos.gastos.length} gastos`, () => aplicar(anterior));
};

function pintarPrestamos() {
  const porCobrar = L.totalPorCobrar(datos.prestamos);
  $('listaPrestamos').hidden = !datos.prestamos.length;
  $('porCobrar').textContent = datos.prestamos.length
    ? `Te deben ${L.formatCOP(porCobrar)}`
    : 'Anota aquí la plata que prestaste y lo que te van consignando.';
  const orden = [...datos.prestamos].sort((a, b) => L.pendiente(b) - L.pendiente(a));
  $('listaPrestamos').replaceChildren(...orden.map(p => {
    const li = el('li');
    const b = el('button', 'gasto');
    b.type = 'button';
    const izq = el('span', 'detalle');
    izq.append(el('strong', '', p.persona),
      el('small', '', `Abonado ${L.formatCOP(L.total(p.abonos))} de ${L.formatCOP(p.monto)}`));
    const avance = el('span', 'barra');
    avance.append(el('i'));
    avance.firstChild.style.width = `${(L.total(p.abonos) / p.monto) * 100}%`;
    b.append(izq, el('b', '', L.pendiente(p) > 0 ? L.formatCOP(L.pendiente(p)) : 'Pagado'), avance);
    b.onclick = () => abrirAbonos(p.id);
    li.append(b);
    return li;
  }));
}

const buscarPrestamo = () => datos.prestamos.find(p => p.id === abierto);
const cambiarAbonos = (id, cambio) => aplicar({ ...datos,
  prestamos: datos.prestamos.map(p => p.id === id ? { ...p, abonos: cambio(p.abonos) } : p) });

function pintarAbonos() {
  const p = buscarPrestamo();
  if (!p) return $('dlgAbonos').close();
  const falta = L.pendiente(p);
  $('abonoTitulo').textContent = p.persona;
  $('abonoResumen').textContent =
    `Prestado ${L.formatCOP(p.monto)} el ${nombreDia(p.fecha)}. ${falta > 0 ? `Falta ${L.formatCOP(falta)}.` : 'Ya te pagó todo.'}`;
  $('bloqueAbono').hidden = $('guardarAbono').hidden = falta <= 0;
  $('listaAbonos').replaceChildren(...p.abonos.map(a => {
    const li = el('li', 'abono');
    const quitar = el('button', 'borrar', 'Quitar');
    quitar.type = 'button';
    quitar.onclick = () => {
      if (!confirm('¿Quitar este abono?')) return;
      if (cambiarAbonos(p.id, l => l.filter(x => x.id !== a.id))) pintarAbonos();
    };
    li.append(el('span', '', `${nombreDia(a.fecha)} · ${L.formatCOP(a.monto)}`), quitar);
    return li;
  }));
}

function abrirAbonos(id) {
  abierto = id;
  $('formAbono').reset();
  $('abonoFecha').value = L.fechaLocal();
  $('errorAbono').textContent = '';
  pintarAbonos();
  $('dlgAbonos').showModal();
}

$('nuevoPrestamo').onclick = () => {
  $('formPrestamo').reset();
  $('prestamoFecha').value = L.fechaLocal();
  $('errorPrestamo').textContent = '';
  $('dlgPrestamo').showModal();
};

$('formPrestamo').addEventListener('submit', e => {
  e.preventDefault();
  const persona = $('persona').value.trim();
  const monto = L.parseMonto($('prestamoMonto').value);
  if (!persona || !monto) return void ($('errorPrestamo').textContent = 'Escribe el nombre y el monto.');
  const prestamo = { id: nuevoId(), creado: Date.now(), persona, monto,
    fecha: $('prestamoFecha').value, deAhorros: $('prestamoDeAhorros').checked, abonos: [] };
  if (aplicar({ ...datos, prestamos: [...datos.prestamos, prestamo] })) $('dlgPrestamo').close();
});

$('formAbono').addEventListener('submit', e => {
  e.preventDefault();
  const p = buscarPrestamo();
  const monto = L.parseMonto($('abonoMonto').value);
  const fecha = $('abonoFecha').value;
  if (!monto || !fecha) return void ($('errorAbono').textContent = 'Escribe el monto y la fecha.');
  if (monto > L.pendiente(p)) return void ($('errorAbono').textContent = `Solo falta ${L.formatCOP(L.pendiente(p))}.`);
  if (cambiarAbonos(p.id, l => [...l, { id: nuevoId(), creado: Date.now(), monto, fecha }])) {
    $('dlgAbonos').close();
    avisar(`Abono de ${L.formatCOP(monto)} guardado`);
  }
});

$('borrarPrestamo').onclick = () => {
  const borrado = buscarPrestamo();
  if (!aplicar({ ...datos, prestamos: datos.prestamos.filter(p => p.id !== borrado.id) })) return;
  $('dlgAbonos').close();
  avisar('Préstamo borrado', () => aplicar({ ...datos, prestamos: [...datos.prestamos, borrado] }));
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
window.addEventListener('storage', () => { datos = cargar(); pintar(); });

navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
pintar();
