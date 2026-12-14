import copy
import pathlib
import sys

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
from cambios import comparar, mensaje  # noqa: E402


def clase(bloque, grupo, dia, ini, fin, aula="", prof="X"):
    return {"tipo_bloque": bloque, "grupo": grupo, "dia": dia, "inicio": ini, "fin": fin,
            "tipo": "Prac", "profesor": prof, "vacantes": "35", "obligatorios": "I - A",
            "aula": aula, "observaciones": ""}


BASE = {"periodo": "2027/1", "catedras": [{
    "id": 34, "materia": "Historia de la Psicología", "catedra": "II - Prof. Ibarra",
    "clases": [clase("Comisiones", "1", "lunes", "18:00", "19:30"),
               clase("Comisiones", "1", "miercoles", "18:00", "19:30"),
               clase("Comisiones", "2", "lunes", "18:00", "19:30")]}]}


def test_sin_cambios():
    assert comparar(BASE, copy.deepcopy(BASE)) == []


def test_vacantes_no_cuentan():
    n = copy.deepcopy(BASE)
    n["catedras"][0]["clases"][0]["vacantes"] = "10"
    assert comparar(BASE, n) == []


def test_cambio_de_horario_y_aula():
    n = copy.deepcopy(BASE)
    n["catedras"][0]["clases"][1]["inicio"] = "19:45"
    n["catedras"][0]["clases"][1]["fin"] = "21:15"
    n["catedras"][0]["clases"][0]["aula"] = "203"
    (c,) = comparar(BASE, n)
    assert c.tipo == "grupo_modificado" and c.grupo == "1"
    assert c.detalle == "lunes: aula — → 203; miercoles: 18:00-19:30 → 19:45-21:15"
    assert mensaje(c).startswith("Historia de la Psicología (cát. 34) – Comisión 1:")


def test_comision_nueva_y_eliminada():
    n = copy.deepcopy(BASE)
    n["catedras"][0]["clases"] = [x for x in n["catedras"][0]["clases"] if x["grupo"] != "2"]
    n["catedras"][0]["clases"].append(clase("Comisiones", "3", "jueves", "10:00", "11:30"))
    tipos = {(c.tipo, c.grupo) for c in comparar(BASE, n)}
    assert tipos == {("grupo_eliminado", "2"), ("grupo_nuevo", "3")}


def test_catedra_nueva():
    n = copy.deepcopy(BASE)
    n["catedras"].append({"id": 35, "materia": "Psicología Social", "catedra": "I", "clases": []})
    (c,) = comparar(BASE, n)
    assert c.tipo == "catedra_nueva" and c.catedra_id == 35


def test_periodo_distinto_no_es_cambio():
    n = copy.deepcopy(BASE)
    n["periodo"] = "2027/2"
    assert comparar(BASE, n) == []
