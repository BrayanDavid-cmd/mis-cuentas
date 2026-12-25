// Gráfica, comparación mensual, metas 2027 y cuadres.
import * as L from './logic.js';
import { $, el, estado, vistas, nombreMes, nombreDia, aplicar, barra, formulario } from './ui.js';

function meta(titulo, valor, fraccion) {
  const div = el('div', 'cat');
  div.append(el('span', '', titulo), el('b', '', valor), barra(fraccion));
  return div;
}

let gananciaDelAno = false;

function pintarGanancia(datos, hoy) {
  const cuentas = L.porNegocio(datos.ingresos, datos.gastos, gananciaDelAno ? hoy.slice(0, 4) : hoy);
  const renglon = (celdas, cabecera) => {
    const tr = el('tr');
    tr.append(...celdas.map((texto, n) => {
      const c = el(cabecera || n === 0 ? 'th' : 'td', '', texto);
      if (cabecera) c.scope = 'col';
      else if (n === 0) c.scope = 'row';
      return c;
    }));
    return tr;
  };
  const suma = campo => L.NEGOCIOS.reduce((s, n) => s + cuentas[n][campo], 0);
  const cifras = c => [L.formatCOP(c.entro), L.formatCOP(c.costos), L.formatCOP(c.quedo)];
  $('tablaNegocios').replaceChildren(renglon(['Negocio', 'Entró', 'Costos', 'Te quedó'], true),
    ...L.NEGOCIOS.map(n => renglon([n, ...cifras(cuentas[n])])),
    renglon(['Total', ...cifras({ entro: suma('entro'), costos: suma('costos'), quedo: suma('quedo') })]));
}

for (const [id, delAno] of [['gananciaMes', false], ['gananciaAno', true]]) {
  $(id).onclick = () => {
    gananciaDelAno = delAno;
    $('gananciaMes').setAttribute('aria-pressed', String(!delAno));
    $('gananciaAno').setAttribute('aria-pressed', String(delAno));
    pintarGanancia(estado.datos, L.fechaLocal().slice(0, 7));
  };
}

function pintarResumen() {
  const { datos } = estado;
  const hoy = L.fechaLocal().slice(0, 7);
  const meses = L.serie(datos, hoy, 6);
  const tope = Math.max(1, ...meses.flatMap(m => [m.ingresos, m.gastos]));
  const detalle = m => `${nombreMes(m.mes)}: entró ${L.formatCOP(m.ingresos)}, gastaste ${L.formatCOP(m.gastos)}`;

  $('grafica').replaceChildren(...meses.map(m => {
    const b = el('button');
    b.type = 'button';
    b.setAttribute('aria-label', detalle(m));
    const columnas = el('span', 'columnas');
    for (const [clase, v] of [['ing', m.ingresos], ['gas', m.gastos]]) {
      const i = el('i', clase);
      i.style.height = `${(v / tope) * 100}%`;
      columnas.append(i);
    }
    b.append(columnas, nombreMes(m.mes, true));
    b.onclick = () => { $('detalleGrafica').textContent = detalle(m); };
    return b;
  }));
  $('detalleGrafica').textContent = detalle(meses.at(-1));

  const renglon = (tag, celdas) => {
    const tr = el('tr');
    tr.append(...celdas.map(c => {
      const celda = el(tag, '', c);
      if (tag === 'th') celda.scope = 'col';
      return celda;
    }));
    return tr;
  };
  $('tabla').replaceChildren(renglon('th', ['Mes', 'Entró', 'Gastaste']),
    ...meses.map(m => renglon('td', [nombreMes(m.mes, true), L.formatCOP(m.ingresos), L.formatCOP(m.gastos)])));

  pintarGanancia(datos, hoy);
  const ano = hoy.slice(0, 4);
  const esteMes = L.porFuente(datos.ingresos, hoy);
  const esteAno = L.porFuente(datos.ingresos, ano);
  const celda = (tag, texto, alcance) => {
    const c = el(tag, '', texto);
    if (alcance) c.scope = alcance;
    return c;
  };
  const filaFuente = (nombre, pie, mes, anual) => {
    const tr = el('tr');
    const th = celda('th', nombre, 'row');
    if (pie) th.append(el('small', '', pie));
    tr.append(th, celda('td', L.formatCOP(mes)), celda('td', L.formatCOP(anual)));
    return tr;
  };
  const cabecera = el('tr');
  cabecera.append(...['Fuente', 'Este mes', `En ${ano}`].map(x => celda('th', x, 'col')));
  const suma = grupo => Object.values(grupo).reduce((s, f) => s + f.total, 0);
  $('tablaFuentes').replaceChildren(cabecera,
    ...L.FUENTES.map(f => filaFuente(f,
      esteAno[f].veces ? `${esteAno[f].veces} ${esteAno[f].veces === 1 ? 'ingreso' : 'ingresos'}` : '',
      esteMes[f].total, esteAno[f].total)),
    filaFuente('Total', '', suma(esteMes), suma(esteAno)));

  const delMes = m => new Map(L.porCategoria(L.mios(L.delMes(datos.gastos, m))));
  const ahora = delMes(hoy);
  const antes = delMes(L.moverMes(hoy, -1));
  const categorias = L.CATEGORIAS.filter(c => ahora.has(c) || antes.has(c));
  $('comparacion').replaceChildren(...(categorias.length ? categorias.map(c => {
    const dif = (ahora.get(c) || 0) - (antes.get(c) || 0);
    const p = el('p', 'abono');
    p.append(el('span', '', c), el('b', '', !antes.size ? L.formatCOP(ahora.get(c) || 0)
      : dif === 0 ? 'Igual' : `${L.formatCOP(Math.abs(dif))} ${dif > 0 ? 'más' : 'menos'}`));
    return p;
  }) : [el('p', '', 'Anota gastos para comparar.')]));

  // Fondo de emergencia: 3 meses del gasto promedio de los meses con anotaciones.
  const conGasto = meses.slice(-3).filter(m => m.gastos > 0);
  const fondo = conGasto.length ? 3 * conGasto.reduce((s, m) => s + m.gastos, 0) / conGasto.length : 0;
  const tengo = L.disponible(datos) ?? 0;
  const servicios = L.delMes(datos.ingresos, hoy).filter(i => i.fuente === 'ConfíaTec').length;
  const { sueldo, extras } = L.extrasYSueldo(datos.ingresos, hoy, datos.gastos);
  const seguidos = L.mesesSeguidos(datos.ingresos, hoy, datos.gastos);
  $('metas').replaceChildren(
    meta('Clientes con mensualidad', `${datos.metas.clientes} de 8`, datos.metas.clientes / 8),
    meta('Servicios ConfíaTec este mes', `${servicios} de 4`, servicios / 4),
    meta('Reseñas en Facebook', `${datos.metas.resenas} de 15`, datos.metas.resenas / 15),
    meta('Fondo de emergencia', fondo ? `${L.formatCOP(tengo)} de ${L.formatCOP(fondo)}` : 'Faltan gastos', fondo ? tengo / fondo : 0),
    meta('Ganancia extra frente al sueldo', sueldo ? `${L.formatCOP(extras)} de ${L.formatCOP(sueldo)}` : 'Anota tu sueldo', sueldo ? extras / sueldo : 0),
    meta('Meses seguidos igualando el sueldo', `${seguidos} de 3`, seguidos / 3));

  $('bloqueCuadres').hidden = !datos.cuadres.length;
  $('listaCuadres').replaceChildren(...[...datos.cuadres].reverse().slice(0, 6).map(c => {
    const dif = c.contado - c.esperado;
    const li = el('li', 'bloque abono');
    li.append(el('span', '', nombreDia(c.fecha)), el('b', '', dif === 0 ? 'Cuadró'
      : `${dif < 0 ? 'Faltaron' : 'Sobraron'} ${L.formatCOP(Math.abs(dif))}`));
    return li;
  }));
}
vistas.push(pintarResumen);

$('editarMetas').onclick = () => formulario({
  titulo: 'Mis metas',
  campos: [
    { id: 'clientes', etiqueta: 'Clientes con mensualidad', tipo: 'numero', valor: estado.datos.metas.clientes },
    { id: 'resenas', etiqueta: 'Reseñas en Facebook', tipo: 'numero', valor: estado.datos.metas.resenas },
  ],
  guardar: v => { aplicar({ metas: v }); },
});
