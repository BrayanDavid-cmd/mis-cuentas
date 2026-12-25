// Gastos fijos, presupuesto y reparto con la pareja.
import * as L from './logic.js';
import { $, estado, vistas, nuevoId, nombreDia, aplicar, avisar, fila, formulario } from './ui.js';

export const CLAVE_RESPALDO = 'finanzas.ultimoRespaldo';

function pintarAjustes() {
  const { datos } = estado;
  $('listaFijosAjustes').hidden = !datos.fijos.length;
  $('listaFijosAjustes').replaceChildren(...datos.fijos.map(f => fila({
    titulo: f.nombre,
    pie: [f.categoria, f.dia ? `día ${f.dia}` : '', f.compartido ? 'compartido' : ''].filter(Boolean).join(', '),
    valor: L.formatCOP(f.monto),
    dibujo: f.categoria,
    alTocar: () => editarFijo(f),
  })));
  $('configParejaPie').textContent = `${datos.pareja.nombre}: tú pones el ${datos.pareja.parte} %`;
  const ultimo = localStorage.getItem(CLAVE_RESPALDO);
  $('ultimoRespaldo').textContent = ultimo
    ? `Último respaldo: ${nombreDia(ultimo)}`
    : 'Los datos están solo en este celular. Guarda un respaldo de vez en cuando.';
}
vistas.push(pintarAjustes);

function editarFijo(f) {
  formulario({
    titulo: f ? 'Editar gasto fijo' : 'Nuevo gasto fijo',
    campos: [
      { id: 'nombre', etiqueta: 'Nombre', valor: f?.nombre },
      { id: 'monto', etiqueta: 'Valor (completo si es compartido)', tipo: 'monto', valor: f?.monto },
      { id: 'categoria', etiqueta: 'Categoría', tipo: 'opciones', opciones: L.CATEGORIAS, valor: f?.categoria },
      { id: 'negocio', etiqueta: '¿De cuál negocio?', tipo: 'opciones', valor: f?.negocio || '',
        opciones: [['', 'Ninguno en particular'], ...L.NEGOCIOS], visibleSi: ['categoria', ['Negocio']] },
      { id: 'dia', etiqueta: 'Día de pago (opcional)', tipo: 'numero', valor: f?.dia || '' },
      { id: 'compartido', etiqueta: 'Compartido con mi pareja', tipo: 'check', valor: f?.compartido },
    ],
    guardar: v => {
      if (!v.nombre) return ['nombre', 'Escribe el nombre.'];
      if (!v.monto) return ['monto', 'Escribe el valor.'];
      if (v.dia > 31) return ['dia', 'El día va de 1 a 31.'];
      const fijo = { ...f, id: f?.id || nuevoId(), ...v };
      const resto = estado.datos.fijos;
      aplicar({ fijos: f ? resto.map(x => x.id === f.id ? fijo : x) : [...resto, fijo] });
    },
    borrar: f && (() => {
      aplicar({ fijos: estado.datos.fijos.filter(x => x.id !== f.id) });
      avisar('Gasto fijo borrado', () => aplicar({ fijos: [...estado.datos.fijos, f] }));
    }),
  });
}
$('nuevoFijo').onclick = () => editarFijo();

$('presupuesto').onclick = () => formulario({
  titulo: 'Presupuesto mensual',
  ayuda: 'Deja en blanco las categorías sin límite.',
  campos: L.CATEGORIAS.map(c => ({ id: c, etiqueta: c, tipo: 'monto', valor: estado.datos.presupuestos[c] })),
  guardar: v => { aplicar({ presupuestos: v }); },
});

$('configPareja').onclick = () => formulario({
  titulo: 'Gastos compartidos',
  ayuda: 'El cambio aplica a los gastos nuevos.',
  campos: [
    { id: 'nombre', etiqueta: 'Nombre de tu pareja', valor: estado.datos.pareja.nombre },
    { id: 'parte', etiqueta: 'Qué porcentaje pones tú', tipo: 'numero', valor: estado.datos.pareja.parte },
  ],
  guardar: v => {
    if (v.parte > 100) return ['parte', 'El porcentaje va de 0 a 100.'];
    aplicar({ pareja: { nombre: v.nombre || 'Mi pareja', parte: v.parte } });
  },
});
