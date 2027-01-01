import json
B="Anlage 1.5, BGBl. II Nr. 262/2015 (konsolidierte Fassung vom 01.01.2027)"
hwe={"0":["Grundgesetze der Elektrotechnik und Gleichstromnetzwerke","Kombinatorische Logik und einfache Digitalschaltungen","Funktionsweise und Eigenschaften elektronischer Bauelemente","Werkstoffe der Elektronik und ihre Eigenschaften","Normgerechte Darstellung mechanischer Komponenten"],
"1":["Stationäres Magnetfeld","Grundelemente der sequentiellen Logik","Verhalten aktiver Bauelemente","Grundschaltungen der kombinatorischen und sequentiellen Logik (3. Semester)","Grenz- und Kennwerte aus Datenblättern im Schaltungsdesign","Analyse von Gleichstromnetzwerken mit Software-Tools","Funktionale Simulation digitaler Grundelemente","PCB-Layout mit Standard-Bibliotheken"],
"2":["Anwendung der Grundgesetze der Elektrotechnik auf einfache Schaltungen","Grundgesetze der Digitaltechnik an einfachen Schaltungen","Kenngrößen und Grenzwerte von Logikfamilien","Grundschaltungen der kombinatorischen und sequentiellen Logik (4. Semester)","OPV-Schaltungen und einfache Anwendungen (4. Semester)","Analyse von Wechselstromnetzwerken mit Software-Tools","Funktionale Simulation digitaler Grundschaltungen","PCB-Layout mit selbst erstellten Elementen","Fertigungstechnologien elektronischer Bauelemente"],
"3":["Transistoren und spezielle elektromechanische Bauelemente","Dimensionierung einfacher elektronischer Grundschaltungen","Auswahl von Bauelementen anhand von Datenblättern","Simulation analoger Grundschaltungen","PCB-Layout für selbst entwickelte Schaltungen"],
"4":["Grundlegende integrierte Bauelemente und ihre realen Eigenschaften","Zeit- und Frequenzverhalten von Grundschaltungen","OPV-Schaltungen und einfache Anwendungen (6. Semester)","Entwurf von Baugruppen aus Grundschaltungen","Simulation analoger Baugruppen","Planung und Realisierung von Layouts"],
"5":["Leistungselektronische Bauelemente","Schaltwandler und Leistungselektronik-Interfaces","Auswahl und Dimensionierung einer Schaltung für eine Anwendung","Zusammenführen leistungselektronischer Schaltungsmodule","Simulation und Bewertung von Schaltungsmodulen","Konstruktionsrichtlinien und Optimierung von Layouts","Methoden und Werkzeuge des Projektmanagements","Analyse und Darstellung von Projektaufgaben"],
"6":["Konfiguration anwendungsspezifischer integrierter Schaltungen","Oszillatoren","Wechselwirkung von Schaltungsmodulen","Spezifikationen von HF-Schaltungsmodulen","EMV-gerechte Layouts","Planung der Projektabwicklung und Projektorganisationsform"],
"7":["Entwicklung elektronischer Systeme nach Spezifikation (9. Semester)","Auswahl und Anwendung von Analysemethoden für elektronische Systeme","Organisation von Prozessen nach Qualitätsstandards (9. Semester)"],
"8":["Entwicklung elektronischer Systeme nach Spezifikation (10. Semester)","Analysemethoden für elektronische Systeme und Bewertung der Ergebnisse","Organisation von Prozessen nach Qualitätsstandards (10. Semester)"]}
mtrs={"0":["Sensoren und ihre Ansteuerprinzipien","Messverfahren für elektrische Größen"],
"1":["Messverfahren und Messschaltungen (4. Semester)","Signalkennwerte und Funktionseinheiten einer Messkette"],
"2":["Auswahl geeigneter Aktoren","Messverfahren für Zeit und Frequenz"],
"3":["Messverfahren und Messschaltungen (6. Semester)","Konverter, Messverstärker und Signalverarbeitungsketten"],
"4":["Aktoren und ihre Ansteuerprinzipien","Signaldarstellung und -aufbereitung","Schnittstellenstandards und Feldbussysteme"],
"5":["Filter für Signalverarbeitungsketten","Modellierung von Regelstrecken"],
"6":["Simulationswerkzeuge zur Analyse von Regelkreisen","Dimensionierung von Analog- und Digitalreglern"],
"7":["Computergestützte Messsysteme"]}
for k,full,d in (("HWE","Hardwareentwicklung",hwe),("MTRS","Messtechnik und Regelungssysteme",mtrs)):
    json.dump({k:{"full":full,"base":B,"mods":{i:{"n":n} for i,n in d.items()}}},open(f"hel_names_{k}.json","w"),ensure_ascii=False,indent=1)
# HWE: the Lehrstoff heading "Schaltungsanalyse und –simulation" has an en dash, the bullet heading a hyphen:
# gen's match by area fails there, so give the same mapping by area explicitly with the dash normalised.
P=json.load(open('parsed_hel.json'))['HWE']
N=json.load(open('hel_names_HWE.json'))
nz=lambda a:a.replace('–','-')
for i,m in enumerate(P):
    mp=[]
    for b in m['bullets']:
        ls=[x for x,l in enumerate(m['lehrstoff']) if nz(l['area'])==nz(b['area'])]
        assert len(ls)==1,(i,b['area'])
        mp.append(ls)
    assert set(x for a in mp for x in a)==set(range(len(m['lehrstoff'])))
    if any(l['area']!=nz(l['area']) for l in m['lehrstoff']): N['HWE']['mods'][str(i)]['map']=mp
json.dump(N,open('hel_names_HWE.json','w'),ensure_ascii=False,indent=1)
