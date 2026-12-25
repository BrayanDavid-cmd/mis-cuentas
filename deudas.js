// Préstamos y cuentas con la pareja.
import * as L from './logic.js';
import { $, el, estado, vistas, nuevoId, nombreDia, aplicar, avisar, fila, barra, formulario, marcarError } from './ui.js';

let abierto = null; // id del préstamo que se está viendo

function pintarDeudas() {
  const { datos } = estado;
  const deben = L.totalPorCobrar(datos.prestamos);
  $('listaPrestamos').hidden = !datos.prestamos.length;
  $('porCobrar').textContent = datos.prestamos.length
    ? `Te deben ${L.formatCOP(deben)}`
    : 'Anota aquí la plata que prestaste y lo que te van consignando.';
  const orden = [...datos.prestamos].sort((a, b) => L.pendiente(b) - L.pendiente(a));
  $('listaPrestamos').replaceChildren(...orden.map(p => {
    const li = fila({
      titulo: p.persona,
      pie: `Abonado ${L.formatCOP(L.total(p.abonos))} de ${L.formatCOP(p.monto)}`,
      valor: L.pendiente(p) > 0 ? L.formatCOP(L.pendiente(p)) : 'Pagado',
      alTocar: () => abrirAbonos(p.id),
    });
    li.firstChild.append(barra(L.total(p.abonos) / p.monto));
    return li;
  }));

  const saldo = L.saldoPareja(datos);
  const nombre = datos.pareja.nombre;
  $('saldoPareja').textContent = saldo > 0 ? `${nombre} te debe ${L.formatCOP(saldo)}`
    : saldo < 0 ? `Le debes ${L.formatCOP(-saldo)} a ${nombre}`
    : 'Están a paz y salvo.';
  $('listaPagos').replaceChildren(...[...datos.pagosPareja].reverse().slice(0, 5).map(p => {
    const li = el('li', 'abono');
    const quitar = el('button', 'borrar', 'Quitar');
    quitar.type = 'button';
    quitar.setAttribute('aria-label', `Quitar pago de ${L.formatCOP(Math.abs(p.monto))}, ${nombreDia(p.fecha)}`);
    quitar.onclick = () => {
      aplicar({ pagosPareja: estado.datos.pagosPareja.filter(x => x.id !== p.id) });
      avisar('Pago quitado', () => aplicar({ pagosPareja: [...estado.datos.pagosPareja, p] }));
    };
    li.append(el('span', '', `${nombreDia(p.fecha)}: ${p.monto > 0 ? 'te dio' : 'le diste'} ${L.formatCOP(Math.abs(p.monto))}`), quitar);
    return li;
  }));
}
vistas.push(pintarDeudas);

$('pagoPareja').onclick = () => {
  const saldo = L.saldoPareja(estado.datos);
  formulario({
    titulo: 'Registrar un pago',
    campos: [
      { id: 'sentido', etiqueta: '¿Quién pagó a quién?', tipo: 'opciones',
        opciones: [['1', 'Mi pareja me dio'], ['-1', 'Yo le di']], valor: saldo < 0 ? '-1' : '1' },
      { id: 'monto', etiqueta: 'Valor', tipo: 'monto', valor: Math.abs(saldo) || '' },
      { id: 'fecha', etiqueta: 'Fecha', tipo: 'fecha', valor: L.fechaLocal() },
    ],
    guardar: v => {
      if (!v.monto) return ['monto', 'Escribe el valor.'];
      if (!v.fecha) return ['fecha', 'Elige la fecha.'];
      aplicar({ pagosPareja: [...estado.datos.pagosPareja,
        { id: nuevoId(), creado: Date.now(), monto: v.monto * Number(v.sentido), fecha: v.fecha }] });
    },
  });
};

const buscar = () => estado.datos.prestamos.find(p => p.id === abierto);
const cambiarAbonos = (id, cambio) => aplicar({
  prestamos: estado.datos.prestamos.map(p => p.id === id ? { ...p, abonos: cambio(p.abonos) } : p) });

function pintarAbonos() {
  const p = buscar();
  if (!p) return $('dlgAbonos').close();
  const falta = L.pendiente(p);
  $('abonoTitulo').textContent = p.persona;
  $('abonoResumen').textContent =
    `Prestado ${L.formatCOP(p.monto)} (${nombreDia(p.fecha)}). ${falta > 0 ? `Falta ${L.formatCOP(falta)}.` : 'Ya te pagó todo.'}`;
  $('bloqueAbono').hidden = $('guardarAbono').hidden = falta <= 0;
  $('listaAbonos').replaceChildren(...p.abonos.map(a => {
    const li = el('li', 'abono');
    const quitar = el('button', 'borrar', 'Quitar');
    quitar.type = 'button';
    quitar.setAttribute('aria-label', `Quitar abono de ${L.formatCOP(a.monto)}, ${nombreDia(a.fecha)}`);
    quitar.onclick = () => {
      if (!confirm('¿Quitar este abono?')) return;
      if (cambiarAbonos(p.id, l => l.filter(x => x.id !== a.id))) pintarAbonos();
    };
    li.append(el('span', '', `${nombreDia(a.fecha)}: ${L.formatCOP(a.monto)}`), quitar);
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

for (const input of [$('prestamoMonto'), $('abonoMonto')]) {
  input.addEventListener('input', () => {
    const n = L.parseMonto(input.value);
    input.value = n ? L.formatCOP(n).slice(1) : '';
  });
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
  if (!persona) return marcarError($('persona'), $('errorPrestamo'), 'Escribe el nombre.');
  if (!monto) return marcarError($('prestamoMonto'), $('errorPrestamo'), 'Escribe cuánto te debe.');
  if (!$('prestamoFecha').value) return marcarError($('prestamoFecha'), $('errorPrestamo'), 'Elige la fecha.');
  const prestamo = { id: nuevoId(), creado: Date.now(), persona, monto,
    fecha: $('prestamoFecha').value, deAhorros: $('prestamoDeAhorros').checked, abonos: [] };
  if (aplicar({ prestamos: [...estado.datos.prestamos, prestamo] })) $('dlgPrestamo').close();
});

$('formAbono').addEventListener('submit', e => {
  e.preventDefault();
  const p = buscar();
  const monto = L.parseMonto($('abonoMonto').value);
  const fecha = $('abonoFecha').value;
  if (!monto) return marcarError($('abonoMonto'), $('errorAbono'), 'Escribe el monto.');
  if (!fecha) return marcarError($('abonoFecha'), $('errorAbono'), 'Elige la fecha.');
  if (monto > L.pendiente(p)) return marcarError($('abonoMonto'), $('errorAbono'), `Solo falta ${L.formatCOP(L.pendiente(p))}.`);
  if (cambiarAbonos(p.id, l => [...l, { id: nuevoId(), creado: Date.now(), monto, fecha }])) {
    $('dlgAbonos').close();
    avisar(`Abono de ${L.formatCOP(monto)} guardado`);
  }
});

$('borrarPrestamo').onclick = () => {
  const borrado = buscar();
  if (!aplicar({ prestamos: estado.datos.prestamos.filter(p => p.id !== borrado.id) })) return;
  $('dlgAbonos').close();
  avisar('Préstamo borrado', () => aplicar({ prestamos: [...estado.datos.prestamos, borrado] }));
};
