import unittest
from datetime import date, datetime

from recordar import espera, mensajes

CONFIG = {"pagos": [
    {"nombre": "Arriendo", "dia": 5},
    {"nombre": "Gimnasio", "dia": 31},
    {"nombre": "Claude", "dia": None},
]}


class Mensajes(unittest.TestCase):
    def test_noche_siempre_recuerda_anotar(self):
        self.assertEqual(len(mensajes("diario", date(2027, 1, 5), CONFIG)), 1)

    def test_pago_del_dia(self):
        self.assertIn("Arriendo", mensajes("pagos", date(2027, 1, 5), CONFIG)[0][1])

    def test_dia_sin_pagos(self):
        self.assertEqual(mensajes("pagos", date(2027, 1, 6), CONFIG), [])

    def test_dia_31_en_febrero_avisa_el_ultimo(self):
        self.assertIn("Gimnasio", mensajes("pagos", date(2027, 2, 28), CONFIG)[0][1])

    def test_prueba(self):
        self.assertEqual(len(mensajes("prueba", date(2027, 1, 1), CONFIG)), 1)

    def test_nunca_de_madrugada(self):
        self.assertIsNone(espera("diario", datetime(2027, 1, 5, 2, 20)))

    def test_si_github_llega_temprano_espera(self):
        self.assertEqual(espera("diario", datetime(2027, 1, 5, 14, 7)), 4 * 3600 + 53 * 60)
        self.assertEqual(espera("pagos", datetime(2027, 1, 5, 1, 37)), 5 * 3600 + 23 * 60)

    def test_dentro_del_horario_envia_ya(self):
        self.assertEqual(espera("diario", datetime(2027, 1, 5, 20, 30)), 0)
        self.assertEqual(espera("pagos", datetime(2027, 1, 5, 9, 0)), 0)

    def test_fuera_de_horario_no_envia(self):
        self.assertIsNone(espera("diario", datetime(2027, 1, 5, 22, 0)))
        self.assertIsNone(espera("pagos", datetime(2027, 1, 5, 12, 30)))

    def test_la_prueba_sale_a_cualquier_hora(self):
        self.assertEqual(espera("prueba", datetime(2027, 1, 5, 3, 0)), 0)


if __name__ == "__main__":
    unittest.main()
