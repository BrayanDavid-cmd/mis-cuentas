// Estado de la app y piezas comunes a todas las pantallas.
import * as L from './logic.js';
import { cargar, guardar } from './store.js';

export const $ = id => document.getElementById(id);
export const estado = { datos: cargar(), mes: L.fechaLocal().slice(0, 7) };
export const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export const vistas = [];

export function el(tag, clase, texto) {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

export function nombreMes(m, corto) {
  const [a, n] = m.split('-').map(Number);
  return new Date(a, n - 1, 1).toLocaleDateString('es-CO', corto ? { month: 'short' } : { month: 'long', year: 'numeric' });
}

export function nombreDia(f) {
  if (f === L.fechaLocal()) return 'Hoy';
  const [a, m, d] = f.split('-').map(Number);
  return new Date(a, m - 1, d).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function pintar() {
  for (const v of vistas) v();
}

export function recargar() {
  estado.datos = cargar();
  pintar();
}

// Guarda primero; si falla, la pantalla no finge que quedó guardado.
export function aplicar(cambios) {
  const nuevos = { ...estado.datos, ...cambios };
  try {
    guardar(nuevos);
  } catch {
    avisar('No se pudo guardar. Revisa el espacio del celular.');
    return false;
  }
  estado.datos = nuevos;
  pintar();
  return true;
}

let temporizador;
export function avisar(texto, deshacer) {
  clearTimeout(temporizador);
  $('avisoTexto').textContent = texto;
  $('deshacer').hidden = !deshacer;
  $('deshacer').onclick = () => { $('aviso').hidden = true; deshacer(); };
  $('aviso').hidden = false;
  temporizador = setTimeout(() => { $('aviso').hidden = true; }, 6000);
}

export function fila({ titulo, pie, valor, clase, alTocar }) {
  const li = el('li');
  const b = el('button', 'gasto');
  b.type = 'button';
  const izq = el('span', 'detalle');
  izq.append(el('strong', '', titulo));
  if (pie) izq.append(el('small', '', pie));
  b.append(izq, el('b', clase, valor));
  b.onclick = alTocar;
  li.append(b);
  return li;
}

export function barra(fraccion, clase = '') {
  const b = el('span', `barra ${clase}`);
  b.append(el('i'));
  b.firstChild.style.width = `${Math.min(Math.max(fraccion, 0), 1) * 100}%`;
  return b;
}

// Abre un diálogo con un formulario armado a partir de una lista de campos.
export function formulario({ titulo, ayuda, campos, guardar: alGuardar, borrar }) {
  const dlg = $('dlgForm');
  const form = el('form');
  form.noValidate = true;
  form.append(el('h2', '', titulo));
  if (ayuda) form.append(el('p', '', ayuda));
  const controles = {};
  for (const c of campos) {
    const label = el('label', c.tipo === 'check' ? 'check' : '');
    let input;
    if (c.tipo === 'opciones') {
      input = el('select');
      input.append(...c.opciones.map(o => {
        const [valor, texto] = Array.isArray(o) ? o : [o, o];
        const op = el('option', '', texto);
        op.value = valor;
        return op;
      }));
      input.value = c.valor ?? input.options[0].value;
    } else {
      input = el('input', c.tipo === 'monto' ? 'monto' : '');
      input.type = { check: 'checkbox', fecha: 'date' }[c.tipo] || 'text';
      if (c.tipo === 'monto' || c.tipo === 'numero') input.inputMode = 'numeric';
      input.autocomplete = 'off';
      if (c.tipo === 'check') input.checked = !!c.valor;
      else input.value = c.tipo === 'monto' && c.valor ? L.formatCOP(c.valor).slice(1) : c.valor ?? '';
      if (c.tipo === 'monto') {
        input.placeholder = '0';
        input.addEventListener('input', () => {
          const n = L.parseMonto(input.value);
          input.value = n ? L.formatCOP(n).slice(1) : '';
        });
      }
    }
    controles[c.id] = input;
    label.append(...(c.tipo === 'check' ? [input, c.etiqueta] : [c.etiqueta, input]));
    form.append(label);
  }
  const error = el('p', 'error');
  error.setAttribute('role', 'alert');
  const acciones = el('div', 'acciones');
  const cancelar = el('button', '', 'Cancelar');
  cancelar.type = 'button';
  cancelar.onclick = () => dlg.close();
  const ok = el('button', 'principal', 'Guardar');
  if (borrar) {
    const b = el('button', 'borrar', 'Borrar');
    b.type = 'button';
    b.onclick = () => { dlg.close(); borrar(); };
    acciones.append(b);
  }
  acciones.append(cancelar, ok);
  form.append(error, acciones);
  form.onsubmit = e => {
    e.preventDefault();
    const valores = {};
    for (const c of campos) {
      const i = controles[c.id];
      valores[c.id] = c.tipo === 'check' ? i.checked
        : c.tipo === 'monto' || c.tipo === 'numero' ? L.parseMonto(i.value) : i.value.trim();
    }
    const problema = alGuardar(valores);
    if (problema) error.textContent = problema;
    else dlg.close();
  };
  dlg.replaceChildren(form);
  dlg.showModal();
}
