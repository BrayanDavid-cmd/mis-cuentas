import * as L from './logic.js';
import { cargar, guardar } from './store.js';

const $ = id => document.getElementById(id);
const CLAVE_RESPALDO = 'finanzas.ultimoRespaldo';

let datos = cargar();
let mes = L.fechaLocal().slice(0, 7);
let editando = null;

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

  const ahorro = L.ahorroActual(datos.saldo, datos.gastos);
  $('ahorro').textContent = ahorro === null ? 'Anotar mis ahorros' : `Ahorros: ${L.formatCOP(ahorro)}`;

  $('categorias').replaceChildren(...L.porCategoria(gastos).map(([nombre, valor]) => {
    const fila = el('div', 'cat');
    const barra = el('div', 'barra');
    barra.append(el('i'));
    barra.firstChild.style.width = `${(valor / suma) * 100}%`;
    fila.append(el('span', '', nombre), el('b', '', L.formatCOP(valor)), barra);
    return fila;
  }));

  $('lista').replaceChildren(...gastos.map(g => {
    const li = el('li');
    const b = el('button', 'gasto');
    b.type = 'button';
    const izq = el('span', 'detalle');
    izq.append(
      el('strong', '', g.nota || g.categoria),
      el('small', '', `${nombreDia(g.fecha)} · ${g.categoria}${g.deAhorros ? ' · de ahorros' : ''}`));
    b.append(izq, el('b', '', L.formatCOP(g.monto)));
    b.onclick = () => abrirGasto(g);
    li.append(b);
    return li;
  }));
  $('vacio').hidden = gastos.length > 0;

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

for (const input of [$('monto'), $('saldoMonto')]) {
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
    id: editando?.id || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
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
  const actual = L.ahorroActual(datos.saldo, datos.gastos);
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

// Si hay otra pestaña abierta, no pisar sus cambios.
window.addEventListener('storage', () => { datos = cargar(); pintar(); });

navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
pintar();
