// Estado de la app y piezas comunes a todas las pantallas.
import * as L from './logic.js';
import { cargar, guardar } from './store.js';

export const $ = id => document.getElementById(id);
export const estado = { datos: cargar(), mes: L.fechaLocal().slice(0, 7) };
export const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export const vistas = [];

const TRAZOS = {
  Casa: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
  Comida: 'M5 3v5a2 2 0 004 0V3M7 3v18M17 3c-2 0-3 3-3 6s1 4 3 4zm0 10v8',
  Transporte: 'M5 17V6a2 2 0 012-2h10a2 2 0 012 2v11zM5 11h14M8 17v3M16 17v3M8 14h.01M16 14h.01',
  Personal: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c1-4 4-6 8-6s7 2 8 6',
  Negocio: 'M4 8h16v12H4zM9 8V5h6v3M4 13h16',
  Gustos: 'M12 20s-8-4.5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 9c0 6.5-8 11-8 11z',
  Otros: 'M4 12a1.3 1.3 0 102.6 0 1.3 1.3 0 10-2.6 0M10.700 12a1.3 1.3 0 102.6 0 1.3 1.3 0 10-2.6 0M17.400 12a1.3 1.3 0 102.6 0 1.3 1.3 0 10-2.6 0',
  Ingreso: 'M12 4v12M7 11l5 5 5-5M5 20h14',
};

// Solo dibuja los trazos fijos de arriba; es un adorno, el texto ya dice la categoría.
export function icono(nombre) {
  const caja = el('span', 'ico');
  caja.setAttribute('aria-hidden', 'true');
  caja.innerHTML = `<svg viewBox="0 0 24 24"><path d="${TRAZOS[nombre] || TRAZOS.Otros}"/></svg>`;
  return caja;
}

// Muestra el error, lo asocia al campo y lleva el foco allí.
export function marcarError(campo, parrafo, texto) {
  parrafo.textContent = texto;
  if (!campo) return;
  parrafo.id ||= `error-${nuevoId()}`;
  campo.setAttribute('aria-invalid', 'true');
  campo.setAttribute('aria-describedby', parrafo.id);
  campo.addEventListener('input', () => {
    campo.removeAttribute('aria-invalid');
    parrafo.textContent = '';
  }, { once: true });
  campo.focus();
}

// Con una ventana abierta, la página de atrás queda fija: si no, en el celular se desliza con el dedo.
let posicion = 0;
new MutationObserver(() => {
  const abierta = !!document.querySelector('dialog[open]');
  if (abierta === document.body.classList.contains('fijo')) return;
  if (abierta) {
    posicion = scrollY;
    document.body.style.top = `-${posicion}px`;
    document.body.classList.add('fijo');
  } else {
    document.body.classList.remove('fijo');
    document.body.style.top = '';
    scrollTo(0, posicion);
  }
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });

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
  $('anuncio').textContent = deshacer ? `${texto}. Puedes deshacerlo.` : texto;
  $('deshacer').hidden = !deshacer;
  $('deshacer').onclick = () => { $('aviso').hidden = true; deshacer(); };
  $('aviso').hidden = false;
  const cerrar = () => {
    // No quitar el botón mientras alguien está sobre él.
    if ($('aviso').contains(document.activeElement)) temporizador = setTimeout(cerrar, 3000);
    else $('aviso').hidden = true;
  };
  temporizador = setTimeout(cerrar, deshacer ? 10000 : 6000);
}

export function fila({ titulo, pie, valor, clase, alTocar, dibujo }) {
  const li = el('li');
  const b = el('button', 'gasto');
  b.type = 'button';
  const izq = el('span', 'detalle');
  izq.append(el('strong', '', titulo));
  if (pie) izq.append(el('small', '', pie));
  if (dibujo) b.append(icono(dibujo));
  b.append(izq, el('b', clase, valor));
  b.onclick = alTocar;
  li.append(b);
  return li;
}

export function barra(fraccion, clase = '') {
  const b = el('span', `barra ${clase}`);
  b.setAttribute('aria-hidden', 'true');
  b.append(el('i'));
  b.firstChild.style.width = `${Math.min(Math.max(fraccion, 0), 1) * 100}%`;
  return b;
}

// Abre un diálogo con un formulario armado a partir de una lista de campos.
export function formulario({ titulo, ayuda, campos, guardar: alGuardar, borrar }) {
  const dlg = $('dlgForm');
  const form = el('form');
  form.noValidate = true;
  const encabezado = el('h2', '', titulo);
  encabezado.id = 'formTitulo';
  form.append(encabezado);
  if (ayuda) form.append(el('p', '', ayuda));
  const controles = {};
  const condicionados = [];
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
    if (c.visibleSi) condicionados.push([label, c.visibleSi]);
    label.append(...(c.tipo === 'check' ? [input, c.etiqueta] : [c.etiqueta, input]));
    form.append(label);
  }
  for (const [label, [otro, valores]] of condicionados) {
    const revisar = () => { label.hidden = !valores.includes(controles[otro].value); };
    controles[otro].addEventListener('change', revisar);
    revisar();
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
    // guardar devuelve [campo, mensaje] cuando algo falta.
    const problema = alGuardar(valores);
    if (problema) marcarError(controles[problema[0]], error, problema[1]);
    else dlg.close();
  };
  dlg.replaceChildren(form);
  dlg.showModal();
}
