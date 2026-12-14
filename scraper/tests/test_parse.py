import pathlib
import sys

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
from scraper import parse_horarios, parse_listado  # noqa: E402


def read(name):
    return (HERE / name).read_text(encoding="utf-8")


def test_listado():
    periodo, cats = parse_listado(read("fixture_ope154.html"))
    assert periodo == "2027/3"
    ids = {c.id: c for c in cats}
    assert set(ids) == {34, 35, 40, 321}
    assert ids[34].materia == "Historia de la Psicología"
    assert ids[34].catedra == "II - Prof. Ibarra, Maria Florencia"
    assert ids[34].ciclo == "Ciclo de Formación General"
    assert ids[40].ciclo == "Ciclo de Formación Profesional"
    assert ids[321].carrera == "Licenciatura en Musicoterapia"


def test_horarios():
    periodo, clases = parse_horarios(read("fixture_ver154_34.html"))
    assert periodo == "2027/3"
    assert len(clases) == 6
    teo = clases[0]
    assert (teo.tipo_bloque, teo.grupo, teo.dia, teo.inicio, teo.fin, teo.tipo) == \
        ("Teóricos", "I", "lunes", "14:30", "16:00", "Teo")
    com = [c for c in clases if c.tipo_bloque == "Comisiones"]
    assert [c.grupo for c in com] == ["1", "1", "2"]       # continuación hereda grupo
    assert com[1].dia == "miercoles" and com[1].profesor == "Fernandez, Veronica Analia"
    assert com[0].vacantes == "35" and com[0].obligatorios == "I - A"
