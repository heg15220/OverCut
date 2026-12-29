"""Livery identity tests. Run with `python -B -m unittest identity.brands_test`
from tools/assets. The full audit also reads the optional Studio painting trace
produced by studio_inventory.py. SRS §7.2 RF-3D-01/02/04/05/06 RNF-02/03/04.
"""
import json
from pathlib import Path
import unittest

from .brands import DATA, _INDEX, _KEEP, _PROTECTED, _key, alias


class Wordmarks(unittest.TestCase):
    def test_major_partners(self):
        for original, inscription in {
            'Marlboro': 'Mallford', 'Vodafone': 'Voxaline',
            'SHELL HELIX': 'SOLEN HELIO', 'WEST': 'WREN',
            'Red Bull': 'Red Lynx', 'oracle': 'orbyte', 'Santander': 'Solvander',
            'PETRONAS PRIMAX': 'PETROVEN PRIXEL', 'FIAT': 'FIOR',
            'JOHN PLAYER SPECIAL': 'JADE ROWLEY SPECIAL',
            'BENSON & HEDGES': 'BARTON & NORLEY', 'Korean Air': 'Koreva Air',
            'ROKiT': 'ROViR', 'Camel': 'Dunes', 'Lucky Strike': 'Lucky Sprint',
            'MERCEDES-BENZ': 'MERIDIAN-BERG', 'MARTINI': 'MARCATO',
        }.items():
            with self.subTest(original=original):
                self.assertEqual(alias(original), inscription)
                self.assertEqual(alias(inscription), inscription)

    def test_compound_labels_and_tracking(self):
        for original, inscription in {
            ' I N F I N I T I ': ' I N F I V O R A ',
            'L E Y T O N   H O U S E': 'L A Y T O N   H A L L',
            'B M W': 'B M V',
            'POWERED   BY  FORD': 'POWERED   BY  FARO',
            ' PETRONAS  •  SAUBER   PETRONAS ': ' PETROVEN  •  SANDER   PETROVEN ',
            'Shell / Mobil 1': 'Solen / Motiv 1',
            "Beck's": "Berg's", 'BECK’S': 'BERG’S',
        }.items():
            self.assertEqual(alias(original), inscription)
        self.assertEqual(alias('GOOD') + alias('YEAR'), alias('GOODYEAR'))
        self.assertEqual('P' + alias('IRELLI'), alias('PIRELLI'))
        self.assertEqual('B' + alias('RIDGESTONE'), alias('BRIDGESTONE'))
        self.assertEqual('K' + alias('INGFISHE') + 'R', alias('KINGFISHER'))
        self.assertEqual(alias('Gram'), alias('MoneyGram')[5:])
        self.assertEqual(alias('Telef') + alias('ónica'), alias('Telefónica'))
        self.assertEqual('Q' + alias('NET QNET'), alias('QNET'))
        self.assertEqual(alias('T QNET'), alias('QNET')[-1])
        self.assertEqual(alias('BR PETROBRAS'), 'PV')
        self.assertEqual(alias('BR'), 'BR')

    def test_drivers_telemetry_and_unlisted_labels(self):
        for original in [
            '', '   ', 'N', '77', '#JB17', 'V10', 'SPEED 320', 'LAP 01', '3.2',
            'P ZERO SOFT', 'C3   HARD', 'MEDIUM', 'WET', 'INTERMEDIATE', 'TYRE',
            'SUPER SOFT', 'F1', 'GP 250', 'BRAKES', 'FERRARIAN', 'MOBILITY',
            'Niki Lauda', 'A. PROST', 'P.L. MARTINI', 'J. JONES', 'PIT',
            'MOTORSPORT   2003', 'ON BOARD', 'POWERED BY', '2018–2026', *_PROTECTED,
        ]:
            with self.subTest(original=original):
                self.assertEqual(alias(original), original)

    def test_every_registered_wordmark(self):
        self.assertFalse(_INDEX.keys() & _KEEP)
        for group in DATA['groups'].values():
            for text in group:
                with self.subTest(text=text):
                    inscription = alias(text)
                    if text not in _PROTECTED:
                        self.assertNotEqual(inscription.casefold(), text.casefold())
                    self.assertEqual(alias(inscription), inscription)
                    self.assertEqual(alias(alias(text.upper())), alias(text.upper()))

    def test_recorded_studio_inventory(self):
        root = Path(__file__).resolve().parents[1] / '.cache/identity'
        sources = root / 'studio_calls.json'
        words = root / 'words.json'
        if not (sources.exists() and words.exists()):
            self.skipTest('Generate the local Studio painting trace to audit all cars')
        calls = json.loads(sources.read_text('utf-8'))
        candidates = json.loads(words.read_text('utf-8'))
        self.assertGreaterEqual(len(calls), 708)
        self.assertGreaterEqual(len(candidates), 1911)
        for text in candidates:
            result = alias(text)
            if _key(text) in _KEEP:
                self.assertEqual(result, text)
            else:
                self.assertNotEqual(result, text, f'Missing wordmark {text!r}')
            self.assertEqual(alias(result), result)
        for car_id, rows in calls.items():
            for text, panel, _ in rows:
                if text not in candidates:
                    self.assertEqual(alias(text), text, (car_id, panel, text))


if __name__ == '__main__':
    unittest.main()
