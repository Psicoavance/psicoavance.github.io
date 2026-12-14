#!/usr/bin/env python3
"""Publica una versión nueva de horarios para la app.

Toma el JSON que genera scraper.py y el último publicado. Si cambió algo que importa
(día, hora, aula, docente, observaciones, obligatorios, comisiones o cátedras; NO vacantes),
escribe el archivo publicado con `version` + 1 y la lista `cambios` respecto del anterior.
La app compara `version` con la que tiene instalada y muestra el aviso Instalar / Ahora no.

Uso:
  python scraper.py                                   # genera horarios_2027-1.json
  python publicar.py horarios_2027-1.json publicado/horarios.json

Subí `publicado/horarios.json` a un servidor que permita CORS (GitHub Pages, Netlify,
un bucket, etc.) y poné esa URL en la app (Horarios › Fuente).
"""
from __future__ import annotations

import json
import os
import sys
from dataclasses import asdict

from cambios import comparar, mensaje


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    nuevo_path, pub_path = sys.argv[1], sys.argv[2]
    with open(nuevo_path, encoding="utf-8") as f:
        nuevo = json.load(f)
    anterior = None
    if os.path.exists(pub_path):
        with open(pub_path, encoding="utf-8") as f:
            anterior = json.load(f)

    if anterior is None:
        nuevo["version"] = 1
        nuevo["cambios"] = []
    elif anterior.get("periodo") != nuevo.get("periodo"):
        nuevo["version"] = int(anterior.get("version", 0)) + 1
        nuevo["cambios"] = []  # período nuevo: la app muestra un aviso general
    else:
        cambios = comparar(anterior, nuevo)
        if not cambios:
            print("Sin cambios: no se publica una versión nueva.")
            return 0
        nuevo["version"] = int(anterior.get("version", 0)) + 1
        nuevo["cambios"] = [asdict(c) | {"mensaje": mensaje(c)} for c in cambios]

    os.makedirs(os.path.dirname(pub_path) or ".", exist_ok=True)
    with open(pub_path, "w", encoding="utf-8") as f:
        json.dump(nuevo, f, ensure_ascii=False)
    print(f"Publicada versión {nuevo['version']} ({len(nuevo['cambios'])} cambios) en {pub_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
