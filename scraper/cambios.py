#!/usr/bin/env python3
"""Compara dos versiones de horarios (JSON de scraper.py) y lista los cambios.

Uso:
  python cambios.py anterior.json nuevo.json            # imprime cambios en texto
  python cambios.py anterior.json nuevo.json --json     # salida para la app / notificaciones

Cada cambio queda asociado a (cátedra, bloque, grupo) para poder avisar solo a
quienes siguen esa materia o esa comisión.
"""
from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict, dataclass

CAMPOS = ("dia", "inicio", "fin", "tipo", "profesor", "aula", "observaciones", "obligatorios")
ETIQUETA = {"Teóricos": "Teórico", "Seminarios": "Seminario", "Comisiones": "Comisión"}


@dataclass
class Cambio:
    tipo: str            # catedra_nueva | catedra_eliminada | grupo_nuevo | grupo_eliminado | grupo_modificado
    catedra_id: int
    materia: str
    bloque: str | None = None
    grupo: str | None = None
    antes: list | None = None
    despues: list | None = None
    detalle: str = ""


def _grupos(cat: dict) -> dict[tuple[str, str], list[dict]]:
    """Agrupa las filas de clases por (bloque, grupo), ordenadas para comparar."""
    out: dict[tuple[str, str], list[dict]] = {}
    for c in cat.get("clases", []):
        out.setdefault((c["tipo_bloque"], c["grupo"]), []).append({k: c.get(k, "") for k in CAMPOS})
    for filas in out.values():
        filas.sort(key=lambda f: (f["dia"], f["inicio"], f["tipo"]))
    return out


def _fmt(filas: list[dict]) -> str:
    partes = []
    for f in filas:
        s = f"{f['dia']} {f['inicio']}-{f['fin']}"
        if f["aula"]:
            s += f" (aula {f['aula']})"
        partes.append(s)
    return ", ".join(partes)


def _detalle(antes: list[dict], despues: list[dict]) -> str:
    """Describe el cambio día por día (p. ej. 'miercoles: 18:00-19:30 → 19:45-21:15')."""
    def por_dia(filas):
        d: dict[tuple[str, str], dict] = {}
        for f in filas:
            d.setdefault((f["dia"], f["tipo"]), f)
        return d

    a, n = por_dia(antes), por_dia(despues)
    partes = []
    for key in sorted(a.keys() | n.keys()):
        dia = key[0]
        fa, fn = a.get(key), n.get(key)
        if fa is None:
            partes.append(f"se agrega {_fmt([fn])}")
        elif fn is None:
            partes.append(f"se quita {_fmt([fa])}")
        elif fa != fn:
            cambios = []
            if (fa["inicio"], fa["fin"]) != (fn["inicio"], fn["fin"]):
                cambios.append(f"{fa['inicio']}-{fa['fin']} → {fn['inicio']}-{fn['fin']}")
            for campo in ("aula", "profesor", "observaciones", "obligatorios"):
                if fa[campo] != fn[campo]:
                    cambios.append(f"{campo} {fa[campo] or '—'} → {fn[campo] or '—'}")
            partes.append(f"{dia}: " + ", ".join(cambios))
    return "; ".join(partes)


def comparar(anterior: dict, nuevo: dict) -> list[Cambio]:
    if anterior.get("periodo") != nuevo.get("periodo"):
        # Período nuevo: no es "un cambio", es otra oferta. La app lo trata aparte.
        return []
    viejas = {c["id"]: c for c in anterior["catedras"]}
    nuevas = {c["id"]: c for c in nuevo["catedras"]}
    res: list[Cambio] = []
    for cid in sorted(nuevas.keys() - viejas.keys()):
        res.append(Cambio("catedra_nueva", cid, nuevas[cid]["materia"], detalle=nuevas[cid]["catedra"]))
    for cid in sorted(viejas.keys() - nuevas.keys()):
        res.append(Cambio("catedra_eliminada", cid, viejas[cid]["materia"], detalle=viejas[cid]["catedra"]))
    for cid in sorted(viejas.keys() & nuevas.keys()):
        ga, gn = _grupos(viejas[cid]), _grupos(nuevas[cid])
        materia = nuevas[cid]["materia"]
        for key in sorted(gn.keys() | ga.keys()):
            a, n = ga.get(key), gn.get(key)
            if a == n:
                continue
            bloque, grupo = key
            if a is None:
                res.append(Cambio("grupo_nuevo", cid, materia, bloque, grupo, None, n, _fmt(n)))
            elif n is None:
                res.append(Cambio("grupo_eliminado", cid, materia, bloque, grupo, a, None, _fmt(a)))
            else:
                res.append(Cambio("grupo_modificado", cid, materia, bloque, grupo, a, n, _detalle(a, n)))
    return res


def mensaje(c: Cambio) -> str:
    """Texto corto para una notificación push."""
    quien = f"{ETIQUETA.get(c.bloque or '', c.bloque or '')} {c.grupo}".strip()
    if c.tipo == "grupo_modificado":
        return f"{c.materia} (cát. {c.catedra_id}) – {quien}: {c.detalle}"
    if c.tipo == "grupo_nuevo":
        return f"{c.materia} (cát. {c.catedra_id}) – nuevo {quien}: {c.detalle}"
    if c.tipo == "grupo_eliminado":
        return f"{c.materia} (cát. {c.catedra_id}) – se eliminó {quien}"
    if c.tipo == "catedra_nueva":
        return f"Nueva cátedra con horarios: {c.materia} ({c.detalle})"
    return f"Ya no figura la cátedra {c.catedra_id} de {c.materia}"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("anterior")
    ap.add_argument("nuevo")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()
    with open(args.anterior, encoding="utf-8") as f:
        a = json.load(f)
    with open(args.nuevo, encoding="utf-8") as f:
        n = json.load(f)
    cambios = comparar(a, n)
    if args.json:
        json.dump([asdict(c) | {"mensaje": mensaje(c)} for c in cambios], sys.stdout, ensure_ascii=False, indent=2)
    else:
        for c in cambios:
            print("•", mensaje(c))
        if not cambios:
            print("Sin cambios.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
