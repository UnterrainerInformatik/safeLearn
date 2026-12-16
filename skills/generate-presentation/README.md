# generate-presentation - Definitionen

- `presentation.md` - die SafeLearn-Spezifikation: Markdown + Obsidian + Reveal.js,
  verpflichtender Slide-Flow, Markup (`##fragment`, `##side-by-side-*`), Icon-Set,
  Shiki-Sprachen. **Quelle der Wahrheit**, Gerald pflegt sie.
- `names-and-links.md` - der Standardname einer Seite und was mit bestehenden Links passiert,
  wenn ein Dateiname schon vergeben ist. Gilt für alle Skills, die Unterlagen schreiben.
- `assets/Pasted image 20240424074417.png` - das Bild der `Questions ?`-Slide. Im
  Ziel-Vault liegt es im dortigen Assets-Ordner; jedes Deck bindet es als
  `![[Pasted image 20240424074417.png]]` ein.

Decks entstehen dort, wo die Konventionen der Instanz es sagen (`get_conventions`), ohne
Konventionen in `<working folder>/generate-presentation/` (Standard) - nie hier. Der Name ist dann
`(<Position>) <Titel> (PRES).md`, z. B. `(04) Quarkus REST (PRES).md`.

Der Struktur-Check liegt bei der Skill:
`python3 <this skill's folder>/scripts/check_slides.py "<deck.md>"`
