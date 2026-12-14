import json,random,sys,copy
random.seed(7)
plan=json.load(open(sys.argv[1]))
out=sys.argv[2]
mats=[m for m in plan["materias"] if m["ciclo"]!="CBC" and m["tipo"] in("obligatoria","practica")]
mats+= [m for m in plan["materias"] if m["id"] in ("e-lac","e-pol","e-per","e-ccp","ep-psicofarmacologia","ep-orientacion-vocacional-ocupacional","ep-criminologia","ep-epidemiologia")]
DIAS=["lunes","martes","miercoles","jueves","viernes","sabado"]
SLOTS=[("07:00","08:30"),("08:30","10:00"),("10:00","11:30"),("11:30","13:00"),("13:00","14:30"),("14:30","16:00"),("16:15","17:45"),("18:00","19:30"),("19:45","21:15"),("21:15","22:45")]
ROM=["I","II","III","IV"]
cats=[]; cid=100
def clase(b,g,d,s,tipo,prof,vac="",obl="",aula=""):
    return dict(tipo_bloque=b,grupo=g,dia=d,inicio=s[0],fin=s[1],tipo=tipo,profesor=prof,vacantes=vac,obligatorios=obl,aula=aula,observaciones="")
for m in mats:
    n=1 if m["tipo"]=="electiva" else random.choice([2,2,3])
    for k in range(n):
        cid+=1
        if m["id"]=="hist" and k==1: cid_use=34
        else: cid_use=cid
        prof=f"Docente {chr(65+ (cid_use%26))}{cid_use}"
        clases=[]
        d1,d2=random.sample(DIAS[:5],2); s=random.choice(SLOTS)
        clases.append(clase("Teóricos","I",d1,s,"Teo",f"Titular cát. {ROM[k]}"))
        if m["anual"] or random.random()<0.5: clases.append(clase("Teóricos","I",d2,s,"Teo",f"Titular cát. {ROM[k]}"))
        sem=random.random()<0.5
        if sem: clases.append(clase("Seminarios","A",random.choice(DIAS[:5]),random.choice(SLOTS),"Sem",f"JTP {ROM[k]}"))
        for c in range(1,random.choice([3,4,5])):
            d=random.choice(DIAS); s=random.choice(SLOTS)
            obl="I - A" if sem else "I"
            clases.append(clase("Comisiones",str(c),d,s,"Prac",f"Ayudante {c}",str(random.choice([25,30,35,40])),obl,random.choice(["","Independencia 3065 – Aula 2","Hipólito Yrigoyen 3242 – Aula 7","San Isidro – Aula 1"])))
            if random.random()<0.6:
                d2=random.choice([x for x in DIAS if x!=d]); clases.append(clase("Comisiones","",d2,s,"Prac",f"Ayudante {c}","",obl,""))
        # herencia de grupo vacío como scraper
        g=""
        for x in clases:
            if x["tipo_bloque"]=="Comisiones":
                g=x["grupo"] or g; x["grupo"]=g
        nombre=m["nombre"].replace(", Módulo"," Módulo") if m["id"].startswith("tyt") else m["nombre"]
        cats.append(dict(id=cid_use,materia=nombre,catedra=f"{ROM[k]} – Cátedra de ejemplo",carrera="Licenciatura en Psicología",ciclo=plan["ciclos"][m["ciclo"]]["nombre"],periodo="2027/1",clases=clases))
# make Historia cat 34 comision 1 miércoles 18:00 to match README example
h=[c for c in cats if c["id"]==34][0]
h["clases"]=[x for x in h["clases"] if x["tipo_bloque"]!="Comisiones"]+[clase("Comisiones","1","lunes",("18:00","19:30"),"Prac","Ayudante 1","35","I"),clase("Comisiones","1","miercoles",("18:00","19:30"),"Prac","Ayudante 1","","I"),clase("Comisiones","2","martes",("10:00","11:30"),"Prac","Ayudante 2","35","I")]
for x in h["clases"]:
    if x["tipo_bloque"]!="Comisiones": x["obligatorios"]=""
v1=dict(version=1,periodo="2027/1",fuente="Datos de ejemplo (no son horarios reales)",obtenido="2027-02-20T10:00:00-03:00",catedras=cats)
v2=copy.deepcopy(v1); v2["version"]=2; v2["obtenido"]="2027-03-02T10:00:00-03:00"
h2=[c for c in v2["catedras"] if c["id"]==34][0]
for x in h2["clases"]:
    if x["tipo_bloque"]=="Comisiones" and x["grupo"]=="1" and x["dia"]=="miercoles": x["inicio"],x["fin"]="19:45","21:15"
    if x["tipo_bloque"]=="Comisiones" and x["grupo"]=="2": x["aula"]="Independencia 3065 – Aula 4"
pp=[c for c in v2["catedras"] if c["materia"]=="Psicopatología"][0]
pp["clases"].append(clase("Comisiones","9","sabado",("10:00","11:30"),"Prac","Ayudante 9","30","I"))
json.dump(v1,open(out+"/horarios-ejemplo-v1.json","w"),ensure_ascii=False)
json.dump(v2,open(out+"/horarios-ejemplo.json","w"),ensure_ascii=False)
print(len(cats))
