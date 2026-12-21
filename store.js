// Único archivo que sabe dónde se guardan los datos.
// Para pasar a la nube más adelante, se cambia solo este.
import { leerRespaldo } from './logic.js';

const CLAVE = 'finanzas.v1';
const vacio = () => ({ version: 1, gastos: [], saldo: null, prestamos: [] });

export function cargar() {
  const texto = localStorage.getItem(CLAVE);
  if (!texto) return vacio();
  try {
    return leerRespaldo(texto);
  } catch (e) {
    // No pisar datos dañados: se apartan para poder recuperarlos.
    localStorage.setItem(`${CLAVE}.dañado.${Date.now()}`, texto);
    return vacio();
  }
}

export function guardar(datos) {
  localStorage.setItem(CLAVE, JSON.stringify(datos));
}
