import json
src=open('../ris/a105.md',encoding='utf-8').read().split('\n')
i=next(k for k,l in enumerate(src) if l.startswith('6. LABORATORIUM'))
j=next(k for k in range(i,len(src)) if src[k].startswith('V. Jahrgang'))
assert src[j+2]=='Bildungs- und Lehraufgabe:' and src[j+4]=='Lehrstoff:',src[j:j+6]
d=json.load(open('hel_out_LABgen.json'))
base=d[0]['source'].split(', Laboratorium')[0]
d.append({"name":"Fächerübergreifende Aufgabenstellungen mit komplexen Anforderungen","description":src[j+3].strip(),"subjectMatter":src[j+5].strip(),"source":base+", Laboratorium, V. Jahrgang - Kompetenzmodul 9, 9. und 10. Semester","grade":5,"semester":"year"})
assert d[-1]['description'].startswith('Die Schülerinnen und Schüler können ') and d[-1]['description'].endswith('.')
json.dump(d,open('hel_out_LAB.json','w'),ensure_ascii=False)
