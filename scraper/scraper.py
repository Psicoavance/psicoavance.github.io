#!/usr/bin/env python3
"""Prototipo: extrae los horarios públicos de cursada de academica.psi.uba.ar.

Páginas públicas (sin login):
  - /Psi/Ope154_.php            listado de cátedras del período publicado
  - /Psi/Ver154_.php?catedra=N  horarios (teóricos, seminarios, comisiones)

Uso:
  python scraper.py                  # baja todo y escribe horarios_<periodo>.json
  python scraper.py --limit 3        # prueba con 3 cátedras

Notas:
  - El sitio sirve HTML en windows-1252.
  - El servidor no acepta año/cuatrimestre: siempre muestra el período vigente,
    así que hay que guardar una copia por período.
  - robots.txt pide no rastrear /Psi/. Usar con moderación (pausa entre pedidos,
    pocas corridas por período) o, mejor, pedir autorización a la facultad.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
from dataclasses import asdict, dataclass, field

import requests
from bs4 import BeautifulSoup

BASE = "http://academica.psi.uba.ar/Psi/"
UA = "AppPsico-horarios/0.1 (prototipo; consultas de baja frecuencia)"
CARRERAS = {"PS": "Licenciatura en Psicología", "PR": "Profesorado en Psicología",
            "LM": "Licenciatura en Musicoterapia", "TE": "Terapia Ocupacional"}
DIAS = {"lunes", "martes", "miercoles", "miércoles", "jueves", "viernes", "sabado", "sábado", "domingo"}


def clean(s: str) -> str:
    return re.sub(r"\s+", " ", s.replace("\xa0", " ")).strip()


@dataclass
class Clase:
    tipo_bloque: str      # Teóricos / Seminarios / Comisiones
    grupo: str            # I, A, 1, 2...
    dia: str
    inicio: str
    fin: str
    tipo: str             # Teo / Sem / Prac
    profesor: str
    vacantes: str
    obligatorios: str     # p.ej. "I - A": teórico/seminario asociados a la comisión
    aula: str
    observaciones: str


@dataclass
class Catedra:
    id: int
    materia: str
    catedra: str
    carrera: str | None = None
    ciclo: str | None = None
    periodo: str | None = None
    clases: list[Clase] = field(default_factory=list)


def fetch(session: requests.Session, path: str) -> str:
    r = session.get(BASE + path, timeout=30)
    r.raise_for_status()
    return r.content.decode("windows-1252", errors="replace")


def parse_listado(html: str) -> tuple[str | None, list[Catedra]]:
    soup = BeautifulSoup(html, "html.parser")
    m = re.search(r"Horarios a cursos\s*(\d{4})\s*/\s*(\d)", soup.get_text(" "))
    periodo = f"{m.group(1)}/{m.group(2)}" if m else None
    out: dict[int, Catedra] = {}
    for code, carrera in CARRERAS.items():
        div = soup.find("div", id=code)
        if not div:
            continue
        ciclo = None
        for tr in div.find_all("tr"):
            tds = tr.find_all("td")
            if len(tds) == 1:
                ciclo = clean(tds[0].get_text())
                continue
            a = tr.find("a", href=re.compile(r"catedra=\d+"))
            if not a or len(tds) < 3:
                continue
            cid = int(re.search(r"catedra=(\d+)", a["href"]).group(1))
            out.setdefault(cid, Catedra(
                id=cid, materia=clean(tds[1].get_text()), catedra=clean(tds[2].get_text()),
                carrera=carrera, ciclo=ciclo, periodo=periodo))
    return periodo, list(out.values())


def parse_horarios(html: str) -> tuple[str | None, list[Clase]]:
    soup = BeautifulSoup(html, "html.parser")
    head = soup.find("td", class_="option1")
    m = re.search(r"(\d{4}/\d)", head.get_text()) if head else None
    periodo = m.group(1) if m else None
    clases: list[Clase] = []
    for table in soup.find_all("table", class_="table_tabs"):
        ths = [clean(th.get_text()) for th in table.find_all("th")]
        if len(ths) < 10 or ths[1] != "Dia":
            continue
        bloque, grupo = ths[0], ""
        for tr in table.find_all("tr"):
            cells = [clean(td.get_text()) for td in tr.find_all("td")]
            if len(cells) < 10 or cells[1].lower() not in DIAS:
                continue
            grupo = cells[0] or grupo   # filas de continuación vienen con grupo vacío
            clases.append(Clase(bloque, grupo, cells[1].lower(), cells[2], cells[3], cells[4],
                                cells[5], cells[6], cells[7], cells[8], cells[9]))
    return periodo, clases


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--pausa", type=float, default=2.0, help="segundos entre pedidos")
    ap.add_argument("--salida", default="", help="archivo de salida (por defecto horarios_<periodo>.json)")
    args = ap.parse_args()

    s = requests.Session()
    s.headers["User-Agent"] = UA
    periodo, catedras = parse_listado(fetch(s, "Ope154_.php"))
    if args.limit:
        catedras = catedras[: args.limit]
    print(f"Período {periodo}: {len(catedras)} cátedras", file=sys.stderr)
    for c in catedras:
        time.sleep(args.pausa)
        _, c.clases = parse_horarios(fetch(s, f"Ver154_.php?catedra={c.id}"))
        print(f"  {c.id} {c.materia}: {len(c.clases)} clases", file=sys.stderr)

    nombre = args.salida or f"horarios_{(periodo or 'desconocido').replace('/', '-')}.json"
    with open(nombre, "w", encoding="utf-8") as f:
        json.dump({"periodo": periodo, "fuente": BASE + "Ope154_.php",
                   "obtenido": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
                   "catedras": [asdict(c) for c in catedras]}, f, ensure_ascii=False, indent=2)
    print(f"Guardado en {nombre}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
