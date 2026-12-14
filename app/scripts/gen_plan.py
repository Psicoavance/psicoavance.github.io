import json,sys,unicodedata,re
CBC=[("cbc-ipc","Introducción al Pensamiento Científico","Pensamiento Científico"),("cbc-ice","Introducción al Conocimiento de la Sociedad y el Estado","Sociedad y Estado"),("cbc-psi","Psicología (CBC)","Psicología (CBC)"),("cbc-bio","Biología","Biología"),("cbc-sem","Semiología","Semiología"),("cbc-mat","Matemática","Matemática")]
M=[]
def add(id,nombre,ciclo,tipo,corr,anual=False,area=None,alias=None,simul=None,corrFinal=None,variantes=None,fuente="Código UBA, Libro XIV, Tít. 3", nota=None, abrev=None):
    d=dict(id=id,nombre=nombre,abrev=abrev or nombre,ciclo=ciclo,tipo=tipo,anual=anual,cargaHoraria=None,correlativas=[{"id":c} for c in corr])
    if area: d["area"]=area
    if alias: d["alias"]=alias
    if simul: d["simultaneas"]=simul
    if corrFinal is not None: d["correlativasFinal"]=corrFinal
    if variantes: d["variantes"]=variantes
    if nota: d["nota"]=nota
    d["fuente"]=fuente
    M.append(d)
for i,n,a in CBC: add(i,n,"CBC","obligatoria",[],abrev=a,fuente="Código UBA (CBC: 6 materias, 448 hs)")
C="@CBC"
add("ppb","Procesos Psicológicos Básicos","CFG","obligatoria",[C],abrev="Procesos Psic. Básicos")
add("est","Estadística","CFG","obligatoria",[C])
add("soc","Psicología Social","CFG","obligatoria",[C])
add("apr","Psicología del Aprendizaje","CFG","obligatoria",[C],abrev="Psic. del Aprendizaje")
add("freud","Psicoanálisis: Freud","CFG","obligatoria",[C],anual=True,alias=["psicoanalisis freud"])
add("neuro","Neurofisiología","CFG","obligatoria",[C])
add("hist","Historia de la Psicología","CFG","obligatoria",["ppb"],abrev="Historia de la Psic.")
add("metod","Metodología de la Investigación","CFG","obligatoria",["ppb","est"],abrev="Metodología de la Inv.")
add("spsm","Salud Pública y Salud Mental","CFG","obligatoria",["soc","metod"],abrev="Salud Pública y SM")
add("grupos","Teoría y Técnica de Grupos","CFG","obligatoria",["soc","freud"],abrev="TyT de Grupos")
add("ninez","Psicología del Desarrollo: Niñez","CFG","obligatoria",["apr","freud"],abrev="Desarrollo: Niñez",alias=["psicologia evolutiva ninez"])
add("adol","Psicología del Desarrollo: Adolescencia","CFG","obligatoria",["apr","freud"],abrev="Desarrollo: Adolescencia",alias=["psicologia evolutiva adolescencia"])
add("psicopato","Psicopatología","CFG","obligatoria",["neuro","adol"],anual=True)
for k,r in (("1","I"),("2","II")):
    add("tyt"+k,"Teoría y Técnica de Exploración y Diagnóstico Psicológico, Módulo "+r,"CFG","obligatoria",["psicopato","metod"],abrev="TyT Exploración "+r,simul=["psicopato"],
        alias=["psicometricas" if k=="1" else "proyectivas","teoria y tecnica de exploracion y diagnostico psicologico modulo "+r.lower()],
        corrFinal=[{"id":"psicopato","cond":"final"},{"id":"metod","cond":"final"}],
        nota="Se puede cursar simultáneamente con Psicopatología (plan 1985, nota al pie). Para rendir el final hay que tener aprobado el final de Psicopatología (guía estudiantil)."+(" Ya no exige el Módulo I." if k=="2" else ""))
reqIdi=[{"id":"ppb","cond":"final"},{"id":"freud","cond":"final"}]
M.append(dict(id="idioma1",nombre="Requisito Idioma, Módulo I (Inglés o Francés)",abrev="Idioma I",ciclo="CFG",tipo="requisito",anual=False,cargaHoraria=60,correlativas=reqIdi,nota="Para inscribirse hay que tener aprobadas Procesos Psicológicos Básicos y Psicoanálisis: Freud (Res. CD 17/99 y 340/91). No es condición para el Ciclo Profesional (Res. CD 1225/06). Aplica a ingresantes al CBC desde 1997.",fuente="Plan 1985, nota al pie; Código UBA"))
M.append(dict(id="idioma2",nombre="Requisito Idioma, Módulo II (Inglés o Francés)",abrev="Idioma II",ciclo="CFG",tipo="requisito",anual=False,cargaHoraria=60,correlativas=[{"id":"idioma1","cond":"final"}],fuente="Código UBA"))
EL_CFG=[("e-ccp","Construcción de los Conceptos Psicoanalíticos",["freud"]),("e-fen","Psicología Fenomenológica y Existencial",["hist","freud"]),("e-pij","Psicopatología Infanto-Juvenil",["psicopato"]),("e-amc","Análisis y Modificación de la Conducta",["tyt2"]),("e-pei","Psicoanálisis: Escuela Inglesa, Escuela Francesa y Psicología del Yo",["freud"]),("e-vej","Psicología de la Tercera Edad y Vejez",["psicopato"]),("e-ror","Psicodiagnóstico: Rorschach",["tyt2"]),("e-psa","Problemas Sociológicos, Antropológicos, Filosóficos y Biología del Comportamiento",[C]),("e-lac","Psicoanálisis: Orientación Lacaniana",["freud"]),("e-pol","Psicología Política",["soc"]),("e-per","Psicología de la Personalidad",["ppb","soc"]),("e-amb","Psicología Ambiental",["ppb","soc"])]
for i,n,c in EL_CFG: add(i,n,"CFG","electiva",c)
add("etica","Ética, Deontología y Derechos Humanos","CFP","obligatoria",["hist","soc"],abrev="Ética, Deont. y DDHH",alias=["etica y derechos humanos"])
add("org","Psicología Organizacional e Institucional","CFP","obligatoria",["grupos","spsm"],abrev="Psic. Organizacional",alias=["psicologia institucional"])
add("educ","Psicología Educacional","CFP","obligatoria",["adol","grupos","spsm"],abrev="Psic. Educacional")
add("trab","Psicología del Trabajo","CFP","obligatoria",["tyt2","grupos","spsm"],abrev="Psic. del Trabajo")
add("clin1","Psicología Clínica y Psicoterapias I","CFP","obligatoria",["psicopato","tyt1","tyt2"],abrev="Clínica y Psicoter. I",alias=["clinica psicologica y psicoterapias i"],nota="Clínica I y II no son correlativas entre sí (plan 1985, nota al pie).")
add("jur","Psicología Jurídica","CFP","obligatoria",["psicopato","tyt1","tyt2"],abrev="Psic. Jurídica")
add("clin2","Psicología Clínica y Psicoterapias II","CFP","obligatoria",["psicopato","tyt1","tyt2"],abrev="Clínica y Psicoter. II",alias=["clinica psicologica y psicoterapias ii"],nota="Clínica I y II no son correlativas entre sí (plan 1985, nota al pie).")
VAR=[{"id":"clinica","nombre":"Área Clínica","correlativas":[{"id":x} for x in ["psicopato","tyt1","tyt2","spsm"]]},
     {"id":"social","nombre":"Área Social-Comunitaria","correlativas":[{"id":x} for x in ["grupos","spsm"]]},
     {"id":"educacional","nombre":"Área Educacional","correlativas":[{"id":x} for x in ["adol","spsm"]]},
     {"id":"justicia","nombre":"Área Justicia","correlativas":[{"id":"jur"}]},
     {"id":"trabajo","nombre":"Área Trabajo","correlativas":[{"id":"trab"}]},
     {"id":"investigacion","nombre":"Práctica de Investigación","correlativas":[{"id":"spsm"}]}]
add("pp","Práctica Profesional y de Investigación","CFP","practica",[],variantes=VAR,abrev="Práctica Profesional",nota="Obligatoria. Sus correlativas dependen del área elegida. Promoción con 7 en parciales, trabajo final y coloquio (Res. CD 410/93 y 775/00).")
add("pp-extra","Segunda Práctica Profesional (como electiva)","CFP","electiva",[],variantes=VAR,abrev="2ª Práctica (electiva)",nota="Dentro de las 3 electivas del Ciclo Profesional se puede hacer otra Práctica Profesional y de Investigación (plan 1985, nota al pie).")
G3=["adol","grupos","spsm"]; X2=["tyt2"]
EL_CFP=[("clinica",[("Teoría y Técnica de la Clínica Sistémica",X2),("Clínica Psicoanalítica",X2),("Clínica y Psicoterapias de Grupos",G3),("Teoría y Técnica de la Clínica Cognitivo-Comportamental",X2),("Psicofarmacología",X2),("Diagnóstico y Abordaje de las Crisis Infanto-Juveniles",X2),("Metodología Psicoanalítica",X2),("Clínica de Niños y Adolescentes",X2),("Fisiopatología y Enfermedades Psicosomáticas",X2),("Neuropsicología",["neuro"]),("Clínica de las Toxicomanías y el Alcoholismo",X2),("Síntomas Actuales de lo Femenino",X2),("Clínica de la Discapacidad y Problemas en el Desarrollo Infantil",X2),("Usos del Síntoma",X2),("Diversidad Sexual, Género y Psicoanálisis",X2),("Clínica del Autismo y la Psicosis en la Infancia",X2),("Clínica de las Anorexias, las Bulimias y la Obesidad",X2)]),
("educacional",[("Orientación Vocacional y Ocupacional",G3),("Psicología de la Discapacidad",G3),("Psicopedagogía Clínica",G3),("Informática, Educación y Sociedad",G3),("Contextos, Educación e Identidad",["educ"])]),
("justicia",[("Psicología del Delito y del Delincuente",X2),("Intervenciones Psicológico-Forenses en Disfunciones y Patologías Familiares",X2),("Técnicas Psicológicas en el Ámbito Jurídico",X2),("Niños y Adolescentes en Conflicto con la Ley Penal",X2),("Victimología",X2),("Criminología",X2),("Psicodiagnóstico Rorschach en el Ámbito Judicial",["jur"])]),
("social",[("Estrategias de Intervención Comunitaria",G3),("Epidemiología",G3),("Psicología Aplicada al Deporte",G3),("Técnicas Grupales en Psicología Comunitaria",G3),("Psicología Preventiva",G3),("Introducción a los Estudios de Género",G3),("El Rol del Psicólogo en el Equipo Interdisciplinario de Salud",G3)]),
("trabajo",[("Capacitación y Desarrollo en las Organizaciones",["trab"]),("Selección e Incorporación de Personal",["trab","tyt2"]),("Psicología Aplicada a las Organizaciones",["trab","tyt2"]),("Introducción a la Administración de Personal",["trab"]),("Estrategias de Investigación de Mercado",["trab"])])]
def slug(s):
    s=unicodedata.normalize("NFD",s).encode("ascii","ignore").decode().lower()
    w=[x for x in re.findall(r"[a-z]+",s) if x not in ("de","la","las","el","los","y","en","a","al","del","e","teoria","tecnica","psicologia","clinica")]
    return "ep-"+"-".join(w[:3])
for area,lst in EL_CFP:
    for n,c in lst:
        add(slug(n),n,"CFP","electiva",c,area=area)
M.append(dict(id="tesis",nombre="Tesis de Licenciatura",abrev="Tesis",ciclo="CFP",tipo="tesis",anual=False,cargaHoraria=None,correlativas=[],requiereTodo=True,nota="Solo para ingresantes al CBC desde 2011 (Res. CS 6768/13). Requiere todas las materias aprobadas; se presenta hasta 2 años después del último examen.",fuente="Plan 1985, nota al pie; Res. CS 6001/12 y 6768/13"))
ids=[m["id"] for m in M]; dup=[i for i in ids if ids.count(i)>1]; assert not dup, dup
allids=set(ids)|{"@CBC"}
for m in M:
    for r in m["correlativas"]+m.get("correlativasFinal",[])+[x for v in m.get("variantes",[]) for x in v["correlativas"]]:
        assert r["id"] in allids,(m["id"],r)
plan=dict(id="psi-lic-1985",nombre="Licenciatura en Psicología – Plan 1985",facultad="Facultad de Psicología, UBA",
 fuentes=[{"nombre":"Plan de Estudios 1985 (imagen con flechas de correlatividad)","url":"https://edipsicouba.net.ar/wp-content/uploads/2022/03/Plan-de-Estudios-PNG.png"},
  {"nombre":"Código UBA – Libro XIV, Título 3 (Licenciatura en Psicología)","url":"https://codigo.rec.uba.ar/libro-xiv-facultad-de-psicologia-titulo-3-licenciatura-en-psicologia/"},
  {"nombre":"Guía estudiantil (EDI Psico UBA)","url":"https://edipsicouba.net.ar/info-util/guia-estudiantil/"},
  {"nombre":"Preguntas frecuentes – Facultad de Psicología","url":"https://www.psi.uba.ar/psicologia/preguntas_frecuentes.pdf"}],
 grupos={"@CBC":{"nombre":"CBC completo","ids":[i for i,_,_ in CBC]}},
 ciclos={"CBC":{"nombre":"Ciclo Básico Común"},"CFG":{"nombre":"Ciclo de Formación General"},
   "CFP":{"nombre":"Ciclo de Formación Profesional","requisitosIngreso":[{"id":"ppb","cond":"final"},{"id":"freud","cond":"final"}],"notaIngreso":"Para cursar el Ciclo Profesional rigen los finales de Procesos Psicológicos Básicos y Psicoanálisis: Freud, no el Requisito Idioma (guía estudiantil; Res. CD 1225/06)."}},
 areas={"clinica":"Clínica","educacional":"Educacional","justicia":"Justicia","social":"Social-Comunitaria","trabajo":"Trabajo","investigacion":"Investigación"},
 materias=M)
json.dump(plan,open(sys.argv[1],"w"),ensure_ascii=False,indent=1)
print(len(M), sum(1 for m in M if m["tipo"]=="electiva"))
