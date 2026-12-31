// Seeds a fresh exam database with synthetic mid-year data, beside the running
// instance, on a second connection (as the import does on a real deployment).
// Nothing here touches the repository.
import zlib from "node:zlib";

import path from "node:path";
const repo = path.resolve(import.meta.dirname, "../../..");
const { openDatabase } = await import(`${repo}/exam/db.js`);
const classes = await import(`${repo}/exam/classes.js`);
const { parsePeriods } = await import(`${repo}/exam/client/periods.js`);
const gradebook = await import(`${repo}/exam/gradebook.js`);
const tests = await import(`${repo}/exam/tests.js`);
const attempts = await import(`${repo}/exam/attempts.js`);
const seating = await import(`${repo}/exam/seating.js`);
const projects = await import(`${repo}/exam/projects.js`);
const poolImport = await import(`${repo}/exam/pool-import.js`);
const poolEdit = await import(`${repo}/exam/pool-edit.js`);
const { enterTeacher } = await import(`${repo}/test/exam-fixtures.js`);

/** The school's periods the instance runs with, so the sitting forms offer lessons. */
export const schoolPeriods =
  "0=07:05-07:55,1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45,5=11:50-12:40,6=12:45-13:35,7=13:40-14:30," +
  "8=14:35-15:25,9=15:30-16:20,10=16:25-17:15,11=17:20-18:05,12=18:05-18:50,13=19:00-19:45,14=19:45-20:30,15=20:40-21:25,16=21:25-22:10";

// ------------------------------------------------------------------ helpers

/** A deterministic random, so two runs look the same. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const random = rng(20261216);
const pick = (items) => items[Math.floor(random() * items.length)];

/** An RGB PNG, drawn by `pixel(x, y) -> [r, g, b]`. */
function png(width, height, pixel) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buffer) => {
    let c = 0xffffffff;
    for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const start = y * (width * 3 + 1);
    rows[start] = 0;
    for (let x = 0; x < width; x++) rows.set(pixel(x, y), start + 1 + x * 3);
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

/** A diagram-like picture: a client box, a server box and two arrows. */
function diagram() {
  const box = (x, y, x0, y0, x1, y1) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  return png(420, 160, (x, y) => {
    if (box(x, y, 20, 40, 140, 120)) return x < 23 || x > 137 || y < 43 || y > 117 ? [30, 60, 110] : [200, 220, 245];
    if (box(x, y, 280, 40, 400, 120)) return x < 283 || x > 397 || y < 43 || y > 117 ? [20, 100, 60] : [205, 240, 215];
    if (box(x, y, 140, 62, 280, 66)) return [30, 60, 110];
    if (box(x, y, 140, 94, 280, 98)) return [20, 100, 60];
    if (box(x, y, 262, 54, 280, 74) && Math.abs(y - 64) <= (280 - x) / 2) return [30, 60, 110];
    if (box(x, y, 140, 86, 158, 106) && Math.abs(y - 96) <= (x - 140) / 2) return [20, 100, 60];
    return [250, 250, 250];
  });
}

/** A portrait placeholder: a coloured field with a head and shoulders. */
function portrait(hue) {
  const colour = [
    [96, 125, 180],
    [180, 110, 96],
    [100, 160, 120],
    [170, 140, 90],
    [140, 110, 170],
    [90, 150, 165],
  ][hue % 6];
  return png(120, 150, (x, y) => {
    const head = (x - 60) ** 2 + (y - 58) ** 2 < 28 ** 2;
    const body = (x - 60) ** 2 / 46 ** 2 + (y - 150) ** 2 / 52 ** 2 < 1;
    return head || body ? [235, 225, 210] : colour;
  });
}

// --------------------------------------------------------------- the people

const names4a = [
  ["anna.berger", "Anna", "Berger"],
  ["lukas.aigner", "Lukas", "Aigner"],
  ["sophie.bauer", "Sophie", "Bauer"],
  ["maximilian.eder", "Maximilian", "Eder"],
  ["lena.fischer", "Lena", "Fischer"],
  ["david.gruber", "David", "Gruber"],
  ["marie.haas", "Marie", "Haas"],
  ["tobias.hofer", "Tobias", "Hofer"],
  ["emma.huber", "Emma", "Huber"],
  ["jonas.kainz", "Jonas", "Kainz"],
  ["laura.lechner", "Laura", "Lechner"],
  ["felix.leitner", "Felix", "Leitner"],
  ["hannah.mayr", "Hannah", "Mayr"],
  ["paul.moser", "Paul", "Moser"],
  ["julia.pichler", "Julia", "Pichler"],
  ["simon.reiter", "Simon", "Reiter"],
  ["katharina.schwarz", "Katharina", "Schwarz"],
  ["elias.steiner", "Elias", "Steiner"],
  ["nina.wagner", "Nina", "Wagner"],
  ["alexander.wimmer-hohenauer", "Alexander", "Wimmer-Hohenauer"],
  ["mia.winkler", "Mia", "Winkler"],
];
const names3b = [
  ["ben.auer", "Ben", "Auer"],
  ["clara.brunner", "Clara", "Brunner"],
  ["fabian.egger", "Fabian", "Egger"],
  ["johanna.koller", "Johanna", "Koller"],
  ["moritz.lang", "Moritz", "Lang"],
  ["sarah.maier", "Sarah", "Maier"],
  ["valentin.pirker", "Valentin", "Pirker"],
  ["zoe.wolf", "Zoe", "Wolf"],
];
const person = ([username, givenName, familyName]) => ({ username, givenName, familyName });

// ---------------------------------------------------------------- the pool

const questions = [
  // [category path, type, [name de, name en], [text de, text en], answers [[de, en, correct]], image?]
  ["WMC/HTTP/Grundlagen", "multichoice", ["Request-Response-Zyklus", "Request-response cycle"], ["Welche Komponente beginnt im abgebildeten Ablauf die Kommunikation?", "Which component starts the communication in the flow shown?"], [["Der Client", "The client", 1], ["Der Server", "The server", 0], ["Der DNS-Resolver", "The DNS resolver", 0], ["Der Load Balancer", "The load balancer", 0]], true],
  ["WMC/HTTP/Grundlagen", "multichoice", ["Idempotente Methode", "Idempotent method"], ["Welche HTTP-Methode ist laut Spezifikation <strong>nicht</strong> idempotent?", "Which HTTP method is <strong>not</strong> idempotent according to the specification?"], [["POST", "POST", 1], ["PUT", "PUT", 0], ["DELETE", "DELETE", 0], ["GET", "GET", 0]]],
  ["WMC/HTTP/Grundlagen", "truefalse", ["HTTP ist zustandslos", "HTTP is stateless"], ["HTTP ist ein zustandsloses Protokoll.", "HTTP is a stateless protocol."], [["Wahr", "True", 1], ["Falsch", "False", 0]]],
  ["WMC/HTTP/Grundlagen", "multichoiceset", ["Sichere Methoden", "Safe methods"], ["Welche der folgenden Methoden gelten als <em>sicher</em> (safe)?", "Which of the following methods are considered <em>safe</em>?"], [["GET", "GET", 1], ["HEAD", "HEAD", 1], ["OPTIONS", "OPTIONS", 1], ["PATCH", "PATCH", 0], ["DELETE", "DELETE", 0]]],
  ["WMC/HTTP/Grundlagen", "multichoice", ["Content-Type Header", "Content-Type header"], ["Welcher Header teilt dem Empfänger das Format des Bodys mit?", "Which header tells the recipient the format of the body?"], [["Content-Type", "Content-Type", 1], ["Accept", "Accept", 0], ["Host", "Host", 0], ["Authorization", "Authorization", 0]]],
  ["WMC/HTTP/Statuscodes", "multichoice", ["Status 201", "Status 201"], ["Welcher Statuscode ist nach einem erfolgreichen <code>POST /orders</code> am passendsten?", "Which status code fits best after a successful <code>POST /orders</code>?"], [["201 Created", "201 Created", 1], ["200 OK", "200 OK", 0], ["204 No Content", "204 No Content", 0], ["302 Found", "302 Found", 0]]],
  ["WMC/HTTP/Statuscodes", "multichoice", ["401 oder 403", "401 or 403"], ["Ein angemeldeter Benutzer ruft eine Ressource auf, für die ihm die Rolle fehlt. Welcher Statuscode?", "A signed-in user requests a resource their role does not allow. Which status code?"], [["403 Forbidden", "403 Forbidden", 1], ["401 Unauthorized", "401 Unauthorized", 0], ["404 Not Found", "404 Not Found", 0], ["400 Bad Request", "400 Bad Request", 0]]],
  ["WMC/HTTP/Statuscodes", "truefalse", ["5xx sind Client-Fehler", "5xx are client errors"], ["Statuscodes der Klasse 5xx zeigen einen Fehler des Clients an.", "Status codes of the 5xx class indicate a client error."], [["Wahr", "True", 0], ["Falsch", "False", 1]]],
  ["WMC/HTTP/Statuscodes", "multichoiceset", ["Umleitungen", "Redirects"], ["Welche Statuscodes sind Umleitungen?", "Which status codes are redirects?"], [["301", "301", 1], ["302", "302", 1], ["307", "307", 1], ["204", "204", 0], ["410", "410", 0]]],
  ["WMC/JavaScript/Async", "multichoice", ["Promise-Zustände", "Promise states"], ["In welchem Zustand befindet sich ein Promise unmittelbar nach <code>new Promise(() =&gt; {})</code>?", "Which state is a promise in right after <code>new Promise(() =&gt; {})</code>?"], [["pending", "pending", 1], ["fulfilled", "fulfilled", 0], ["rejected", "rejected", 0], ["settled", "settled", 0]]],
  ["WMC/JavaScript/Async", "multichoice", ["await ohne async", "await without async"], ["Was passiert bei <code>await</code> in einer normalen Funktion eines klassischen Skripts?", "What happens with <code>await</code> inside a normal function of a classic script?"], [["SyntaxError", "SyntaxError", 1], ["Der Wert ist undefined", "The value is undefined", 0], ["Die Funktion blockiert", "The function blocks", 0], ["TypeError zur Laufzeit", "TypeError at runtime", 0]]],
  ["WMC/JavaScript/Async", "multichoiceset", ["Promise-Kombinatoren", "Promise combinators"], ["Welche Kombinatoren lehnen sofort ab, sobald <em>ein</em> Promise ablehnt?", "Which combinators reject as soon as <em>one</em> promise rejects?"], [["Promise.all", "Promise.all", 1], ["Promise.race", "Promise.race", 1], ["Promise.allSettled", "Promise.allSettled", 0], ["Promise.any", "Promise.any", 0]]],
  ["WMC/JavaScript/Async", "truefalse", ["Microtasks vor Macrotasks", "Microtasks before macrotasks"], ["Microtasks werden vor dem nächsten Macrotask abgearbeitet.", "Microtasks run before the next macrotask."], [["Wahr", "True", 1], ["Falsch", "False", 0]]],
  ["WMC/JavaScript/Async", "multichoice", ["fetch und Fehlerstatus", "fetch and error status"], ["Wie verhält sich <code>fetch()</code> bei einer Antwort mit Status 404?", "How does <code>fetch()</code> behave on a response with status 404?"], [["Das Promise erfüllt sich, response.ok ist false", "The promise fulfils, response.ok is false", 1], ["Das Promise wird abgelehnt", "The promise rejects", 0], ["Es wird eine Exception synchron geworfen", "An exception is thrown synchronously", 0], ["Es wird automatisch wiederholt", "It retries automatically", 0]]],
  ["WMC/JavaScript/DOM", "multichoice", ["Event Delegation", "Event delegation"], ["Worauf beruht Event Delegation?", "What does event delegation rely on?"], [["Event Bubbling", "Event bubbling", 1], ["Event Capturing allein", "Event capturing alone", 0], ["preventDefault()", "preventDefault()", 0], ["MutationObserver", "MutationObserver", 0]]],
  ["WMC/JavaScript/DOM", "multichoice", ["querySelectorAll Rückgabe", "querySelectorAll return value"], ["Was liefert <code>document.querySelectorAll(\"li\")</code>?", "What does <code>document.querySelectorAll(\"li\")</code> return?"], [["Eine statische NodeList", "A static NodeList", 1], ["Eine live HTMLCollection", "A live HTMLCollection", 0], ["Ein Array", "An array", 0], ["Das erste Element", "The first element", 0]]],
  ["WMC/JavaScript/DOM", "truefalse", ["innerHTML und XSS", "innerHTML and XSS"], ["Das Setzen von <code>textContent</code> führt eingebettetes HTML nicht aus.", "Setting <code>textContent</code> does not execute embedded HTML."], [["Wahr", "True", 1], ["Falsch", "False", 0]]],
  ["POS/Java/Collections", "multichoice", ["HashMap Reihenfolge", "HashMap order"], ["Welche Aussage über die Iterationsreihenfolge einer <code>HashMap</code> stimmt?", "Which statement about the iteration order of a <code>HashMap</code> is true?"], [["Sie ist nicht garantiert", "It is not guaranteed", 1], ["Einfügereihenfolge", "Insertion order", 0], ["Natürliche Ordnung der Schlüssel", "Natural order of the keys", 0], ["Zugriffsreihenfolge", "Access order", 0]]],
  ["POS/Java/Collections", "multichoiceset", ["List-Implementierungen", "List implementations"], ["Welche Klassen implementieren <code>java.util.List</code>?", "Which classes implement <code>java.util.List</code>?"], [["ArrayList", "ArrayList", 1], ["LinkedList", "LinkedList", 1], ["HashSet", "HashSet", 0], ["TreeMap", "TreeMap", 0]]],
  ["POS/Java/Collections", "truefalse", ["Set erlaubt Duplikate", "Set allows duplicates"], ["Ein <code>Set</code> kann dasselbe Element mehrfach enthalten.", "A <code>Set</code> can hold the same element more than once."], [["Wahr", "True", 0], ["Falsch", "False", 1]]],
  ["POS/Java/Streams", "multichoice", ["Terminale Operation", "Terminal operation"], ["Welche Stream-Operation ist terminal?", "Which stream operation is terminal?"], [["collect", "collect", 1], ["map", "map", 0], ["filter", "filter", 0], ["peek", "peek", 0]]],
  ["POS/Java/Streams", "multichoice", ["Lazy Evaluation", "Lazy evaluation"], ["Wann werden die Zwischenoperationen eines Streams ausgeführt?", "When are a stream's intermediate operations executed?"], [["Erst mit der terminalen Operation", "Only with the terminal operation", 1], ["Sofort beim Aufruf", "Immediately when called", 0], ["Beim Erzeugen des Streams", "When the stream is created", 0], ["Nie", "Never", 0]]],
];

function poolXml(lang, image) {
  const i = lang === "de" ? 0 : 1;
  const enPath = { Grundlagen: "Basics", Statuscodes: "Status codes" };
  let category = null;
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<quiz>\n`;
  for (const [path, type, name, text, answers, hasImage] of questions) {
    if (path !== category) {
      category = path;
      const shown = lang === "de" ? path : path.split("/").map((segment) => enPath[segment] ?? segment).join("/");
      xml += `<question type="category"><category><text>$course$/top/${shown}</text></category></question>\n`;
    }
    const picture = hasImage ? `<p><img src="@@PLUGINFILE@@/ablauf.png" alt="" width="420" height="160"></p>` : "";
    const file = hasImage ? `<file name="ablauf.png" path="/" encoding="base64">${image}</file>` : "";
    xml += `<question type="${type}"><name><text>${name[i]}</text></name>\n`;
    xml += `  <questiontext format="html"><text><![CDATA[${picture}<p>${text[i]}</p>]]></text>${file}</questiontext>\n`;
    for (const answer of answers) {
      if (type === "truefalse") xml += `  <answer fraction="${answer[2] ? 100 : 0}" format="moodle_auto_format"><text>${answer === answers[0] ? "true" : "false"}</text></answer>\n`;
      else xml += `  <answer fraction="${answer[2] ? 100 : 0}" format="html"><text><![CDATA[<p>${answer[i]}</p>]]></text></answer>\n`;
    }
    xml += `</question>\n`;
  }
  return `${xml}</quiz>`;
}

// ------------------------------------------------------------------ the seed

/** Tries `work`, noting what could not be seeded instead of stopping. */
function attempt(notes, label, work) {
  try {
    return work();
  } catch (error) {
    notes.push(`${label}: ${error?.message ?? error}`);
    return null;
  }
}

export function seed({ databasePath, teacher, student }) {
  const { db } = openDatabase(databasePath);
  const notes = [];
  const out = { notes };
  try {
    // School years: last year's (so the bar's year picker has two), and the current one.
    const year = classes.createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    attempt(notes, "previous year", () => classes.createYear(db, { name: "2025/26", startsOn: "2025-09-08", summerStartsOn: "2026-02-16", endsOn: "2026-07-03" }));
    classes.setCurrentYear(db, year.id);
    out.year = year;

    const roster4a = [...names4a.map(person), { username: student, givenName: "Stefan", familyName: "Student" }];
    const k4a = classes.createClass(db, year.id, { name: "4AHIF", students: roster4a });
    const k3b = classes.createClass(db, year.id, { name: "3BHIF", students: names3b.map(person) });
    // A class the teacher is not entered in: only the admin's home lists it.
    const k5c = classes.createClass(db, year.id, { name: "5CHIF", students: [{ username: "theo.zach", givenName: "Theo", familyName: "Zach" }] });
    enterTeacher(db, k4a.id, teacher);
    enterTeacher(db, k3b.id, teacher);
    out.classes = { k4a: k4a.id, k3b: k3b.id, k5c: k5c.id };
    const students = roster4a.map((entry) => entry.username.toLowerCase());

    const wmc = classes.createCourse(db, k4a.id, {
      subject: "WMC",
      language: "de",
      weights: { onlineTests: 20, manualTests: 30, shortTests: 10, presentations: 10, projects: 10, participation: 10, homework: 10 },
    });
    const pos = classes.createCourse(db, k4a.id, { subject: "POS", language: "de" });
    const wmc3 = classes.createCourse(db, k3b.id, { subject: "WMC", language: "en" });
    out.courses = { wmc: wmc.id, pos: pos.id, wmc3: wmc3.id };
    // The timetable: the teacher's lessons of WMC, one under another name, and a colleague's beside them.
    enterTeacher(db, k4a.id, "max.huber");
    // One call per course: it replaces all of a course's lessons, each with its teachers (course-lesson-teachers).
    const lessons = (course, ...entries) =>
      classes.setCourseLessons(db, course.id, entries.map(([weekday, period, teachers, label]) => ({ weekday, period, teachers, label })), parsePeriods(schoolPeriods), { caller: teacher });
    lessons(wmc, [1, 2, [teacher, "max.huber"]], [1, 3, [teacher]], [4, 5, [teacher], "1POSEVS"], [2, 6, ["max.huber"]]);
    lessons(pos, [1, 4, ["max.huber"]], [4, 6, ["max.huber"]]);

    // The pool.
    poolImport.importPool(db, poolXml("de", diagram().toString("base64")), poolXml("en", diagram().toString("base64")));
    const q = (name) => db.prepare("SELECT id FROM question WHERE name_de = ?").get(name).id;
    const inCategory = (prefix) => questions.filter((entry) => entry[0].startsWith(prefix)).map((entry) => q(entry[2][0]));
    out.questions = { withImage: q("Request-Response-Zyklus"), plain: q("Status 201"), multi: q("Promise-Kombinatoren") };
    // One question retired, one created by hand and not reviewed, if the pool takes them so.

    // -------------------------------------------------- gradebook: 4AHIF WMC
    const column = (courseId, input) => gradebook.createColumn(db, courseId, input);
    const set = (columnId, username, input) => attempt(notes, `result ${columnId}/${username}`, () => gradebook.setResult(db, columnId, username, input));
    const strength = new Map(students.map((username) => [username, 0.45 + random() * 0.5]));
    strength.set("tobias.hofer", 0.32);
    strength.set("nina.wagner", 0.38);
    strength.set("anna.berger", 0.95);
    const share = (username, spread = 0.18) => Math.max(0, Math.min(1, strength.get(username) + (random() - 0.5) * spread * 2));
    const fill = (col, { skip = [], points = null, percent = false, grade = false, marks = false } = {}) => {
      for (const username of students) {
        if (skip.includes(username)) continue;
        const s = share(username);
        if (points !== null) set(col.id, username, { points: Math.round(s * points * 2) / 2 });
        else if (percent) set(col.id, username, { percent: Math.round(s * 100) });
        else if (marks) set(col.id, username, { mark: s > 0.7 ? "+" : s > 0.45 ? "o" : "-" });
        else if (grade) set(col.id, username, { grade: s > 0.88 ? 1 : s > 0.75 ? 2 : s > 0.62 ? 3 : s > 0.5 ? 4 : 5 });
      }
    };

    const hw1 = column(wmc.id, { kind: "homework", name: "HÜ 1 Fetch-API", date: "2026-09-30", maxPoints: 10 });
    fill(hw1, { points: 10, skip: ["tobias.hofer"] });
    const part1 = column(wmc.id, { kind: "plusminus", name: "Mitarbeit Okt", date: "2026-10-09" });
    fill(part1, { marks: true });
    const test1 = column(wmc.id, { kind: "test", name: "1. Test HTTP", date: "2026-10-14", maxPoints: 48 });
    fill(test1, { points: 48, skip: ["marie.haas", "jonas.kainz"] });
    const hw2 = column(wmc.id, { kind: "homework", name: "HÜ 2 Express-Router", date: "2026-10-21" });
    fill(hw2, { percent: true, skip: ["tobias.hofer", "elias.steiner"] });
    const short1 = column(wmc.id, { kind: "shorttest", name: "LZK REST", date: "2026-11-04", maxPoints: 12 });
    fill(short1, { points: 12, skip: ["laura.lechner"] });
    const pres = column(wmc.id, { kind: "presentation", name: "Referat Web-APIs", date: "2026-11-11" });
    fill(pres, { grade: true, skip: students.slice(12) });
    const part2 = column(wmc.id, { kind: "plusminus", name: "Mitarbeit Nov", date: "2026-11-20" });
    fill(part2, { marks: true, skip: ["marie.haas"] });
    const hw3 = column(wmc.id, { kind: "homework", name: "HÜ 3 Async/Await", date: "2026-11-25", maxPoints: 10 });
    fill(hw3, { points: 10, skip: ["tobias.hofer", "nina.wagner", "paul.moser"] });
    const project = column(wmc.id, { kind: "project", name: "Projekt Mini-Shop", date: "2026-12-01" });
    fill(project, { grade: true, skip: students.slice(8) });
    const projectMark = attempt(notes, "project mark column", () => column(wmc.id, { kind: "projectmark", name: "Meilenstein 1", date: "2026-12-09", projectId: project.id }));
    if (projectMark) for (const username of students.slice(0, 15)) set(projectMark.id, username, { mark: share(username) > 0.45 ? "+" : "-" });
    const short2 = column(wmc.id, { kind: "shorttest", name: "LZK Promises", date: "2026-12-02", maxPoints: 10 });
    fill(short2, { points: 10, skip: students.slice(9) });
    for (const released of [hw1, test1, hw2, short1]) attempt(notes, `release ${released.name}`, () => gradebook.setColumnRelease(db, released.id, true));
    out.columns = { hw1: hw1.id, hw3: hw3.id, hw2: hw2.id, short1: short1.id, part2: part2.id, test1: test1.id, short2: short2.id, project: project.id, part1: part1.id, pres: pres.id };

    const note = (col, username, text) => attempt(notes, `note ${col}/${username}`, () => gradebook.setNote(db, wmc.id, String(col), username, text));
    note(test1.id, "marie.haas", "Krank, ärztliche Bestätigung liegt vor. Nachtest am 13.1.");
    note(test1.id, "tobias.hofer", "Aufgabe 3 gar nicht bearbeitet, Gespräch geführt.");
    note(hw2.id, "elias.steiner", "Abgabe zu spät, nicht gewertet.");
    note(pres.id, "anna.berger", "Sehr gute Live-Demo, frei gesprochen.");
    note(short1.id, "laura.lechner", "Entschuldigt gefehlt.");
    attempt(notes, "semester override", () => gradebook.setSemesterGrade(db, wmc.id, "nina.wagner", "ws", { override: 4, privateNote: "Steigert sich seit November deutlich.", feedback: "Bleib dran - die letzten beiden Abgaben waren deutlich besser." }));
    attempt(notes, "semester note", () => gradebook.setSemesterGrade(db, wmc.id, "tobias.hofer", "ws", { privateNote: "Frühwarnung am 2.12. verschickt.", feedback: "Bitte die fehlenden Hausübungen bis 20.12. nachreichen." }));

    // -------------------------------------------------- gradebook: 4AHIF POS
    const posTest = column(pos.id, { kind: "test", name: "1. Test Collections", date: "2026-10-28", maxPoints: 40 });
    fill(posTest, { points: 40, skip: ["mia.winkler"] });
    const posHw = column(pos.id, { kind: "homework", name: "HÜ Streams", date: "2026-11-18", maxPoints: 8 });
    fill(posHw, { points: 8, skip: ["tobias.hofer"] });
    const posPart = column(pos.id, { kind: "plusminus", name: "Mitarbeit", date: "2026-11-27" });
    fill(posPart, { marks: true });
    const posShort = column(pos.id, { kind: "shorttest", name: "LZK Generics", date: "2026-12-10", maxPoints: 15 });
    out.columns.posShort = posShort.id;

    // 3BHIF WMC: a course at its very start - one column, no results.
    column(wmc3.id, { kind: "homework", name: "Homework 1 HTML forms", date: "2026-12-11", maxPoints: 10 });

    // ------------------------------------------------------------- the tests
    const iso = (ms) => new Date(ms).toISOString();
    const nowMs = Date.now();
    const minute = 60000;
    const answer = (attemptId, correctShare) => {
      const asked = db.prepare("SELECT aq.position, q.id, q.type FROM attempt_question aq JOIN test_question q ON q.id = aq.test_question_id WHERE aq.attempt_id = ? ORDER BY aq.position").all(attemptId);
      return (upTo, at) => {
        const row = db.prepare("SELECT * FROM attempt WHERE id = ?").get(attemptId);
        for (const question of asked.slice(0, upTo)) {
          const tokens = db.prepare("SELECT t.token, a.correct FROM attempt_token t JOIN test_answer a ON a.id = t.test_answer_id WHERE t.attempt_id = ? AND a.test_question_id = ? ORDER BY t.position").all(attemptId, question.id);
          const right = random() < correctShare;
          let chosen;
          if (question.type === "multichoiceset") chosen = right ? tokens.filter((t) => t.correct === 1) : tokens.filter(() => random() < 0.5);
          else chosen = [right ? tokens.find((t) => t.correct === 1) : pick(tokens.filter((t) => t.correct === 0))];
          // An attempt that is asked question by question refuses an answer out of turn: left unanswered here.
          try {
            attempts.saveAnswer(db, db.prepare("SELECT * FROM attempt WHERE id = ?").get(attemptId), question.position + 1, chosen.filter(Boolean).map((t) => t.token), at);
          } catch {
            break;
          }
        }
      };
    };

    // 1. Finished and evaluated: written on 18 November by all but two.
    const finished = tests.createTest(db, wmc.id, { name: "Online-Test HTTP Grundlagen", questionIds: inCategory("WMC/HTTP") });
    const finishedSitting = tests.createSitting(db, finished.id, { opensAt: iso(nowMs + 60 * minute), closesAt: iso(nowMs + 120 * minute), durationMinutes: 25 });
    const heldAt = Date.parse("2026-11-18T08:05:00.000Z");
    db.prepare("UPDATE sitting SET opens_at = ?, closes_at = ? WHERE id = ?").run(iso(heldAt), iso(heldAt + 15 * minute), finishedSitting.id);
    for (const username of students) {
      if (["jonas.kainz", "mia.winkler"].includes(username)) continue;
      const startedAt = iso(heldAt + Math.round(random() * 4 * minute));
      const started = attempt(notes, `finished attempt of ${username}`, () => attempts.startAttempt(db, username, finished.id, startedAt, { userAgent: "Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101 Firefox/133.0" }));
      if (!started) continue;
      answer(started.attemptId, strength.get(username))(99, iso(Date.parse(startedAt) + 6 * minute));
      const row = db.prepare("SELECT * FROM attempt WHERE id = ?").get(started.attemptId);
      attempts.submitAttempt(db, row, iso(Date.parse(startedAt) + (12 + Math.round(random() * 10)) * minute));
    }
    db.prepare("UPDATE attempt SET focus_count = 3, focus_ms = 41000 WHERE test_id = ? AND username = ?").run(finished.id, "tobias.hofer");
    note(`test-${finished.id}`, "tobias.hofer", "Dreimal das Fenster verlassen (41 s).");
    out.tests = { finished: finished.id };
    out.reviewAttempt = db.prepare("SELECT id FROM attempt WHERE test_id = ? AND username = ?").get(finished.id, "tobias.hofer")?.id ?? null;
    out.sittings = { finished: finishedSitting.id };

    // 2. Open right now: started 12 minutes ago, 45 minutes of writing time.
    const open = tests.createTest(db, wmc.id, { name: "Online-Test JavaScript Async & DOM", questionIds: inCategory("WMC/JavaScript") });
    const openSitting = tests.createSitting(db, open.id, { opensAt: iso(nowMs + 60 * minute), closesAt: iso(nowMs + 120 * minute), durationMinutes: 90 });
    db.prepare("UPDATE sitting SET opens_at = ?, closes_at = ? WHERE id = ?").run(iso(nowMs - 12 * minute), iso(nowMs + 110 * minute), openSitting.id);
    const others = students.filter((username) => username !== student.toLowerCase());
    others.slice(0, 5).forEach((username, index) => {
      const startedAt = iso(nowMs - (11 - index * 0.3) * minute);
      const started = attempt(notes, `open attempt of ${username}`, () => attempts.startAttempt(db, username, open.id, startedAt, { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36" }));
      if (!started) return;
      answer(started.attemptId, strength.get(username))(99, iso(nowMs - 5 * minute));
      attempts.submitAttempt(db, db.prepare("SELECT * FROM attempt WHERE id = ?").get(started.attemptId), iso(nowMs - (3 - index * 0.4) * minute));
    });
    others.slice(5, 15).forEach((username, index) => {
      const startedAt = iso(nowMs - (10 - index * 0.5) * minute);
      const started = attempt(notes, `running attempt of ${username}`, () =>
        attempts.startAttempt(db, username, open.id, startedAt, { userAgent: index === 3 ? "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) Safari/605.1.15" : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36", fullscreen: index !== 3 })
      );
      if (!started) return;
      answer(started.attemptId, strength.get(username))(1 + (index % 6), iso(nowMs - 2 * minute));
    });
    // Two of the writers left the page: one is back, one is still away.
    db.prepare("UPDATE attempt SET focus_count = 2, focus_ms = 18000 WHERE test_id = ? AND username = ?").run(open.id, others[7]);
    db.prepare("UPDATE attempt SET focus_count = 1, away_since = ? WHERE test_id = ? AND username = ?").run(iso(nowMs - 50000), open.id, others[9]);
    out.tests.open = open.id;
    out.sittings.open = openSitting.id;

    // 3. Planned: a sitting next Monday.
    const planned = tests.createTest(db, wmc.id, { name: "Online-Test REST & Statuscodes", questionIds: inCategory("WMC/HTTP/Statuscodes").concat(inCategory("WMC/HTTP/Grundlagen").slice(1, 3)) });
    const plannedSitting = tests.createSitting(db, planned.id, { opensAt: "2027-01-11T08:00:00.000Z", closesAt: "2027-01-11T08:15:00.000Z", durationMinutes: 20 });
    out.tests.planned = planned.id;
    out.sittings.planned = plannedSitting.id;

    // 4. A draft: questions chosen, nothing scheduled.
    const draft = tests.createTest(db, wmc.id, { name: "DOM-Quiz (Entwurf)", questionIds: inCategory("WMC/JavaScript/DOM") });
    out.tests.draft = draft.id;
    // 5. An offline test on paper from the pool, with a sitting that is running: the attendance view.
    const paper = attempt(notes, "paper test", () => tests.createOfflineTest(db, wmc.id, { name: "2. Test JavaScript (Papier)", durationMinutes: 50, gradebookKind: "test", questionIds: inCategory("WMC/JavaScript").slice(0, 6) }));
    if (paper) {
      out.tests.paper = paper.id;
      const sitting = attempt(notes, "paper sitting", () => tests.createSitting(db, paper.id, { opensAt: iso(nowMs + 30 * minute) }));
      if (sitting) {
        out.sittings.paper = sitting.id;
        attempt(notes, "start paper sitting", () => tests.startSitting(db, sitting.id));
        for (const username of students.slice(0, 18)) attempt(notes, `attendance ${username}`, () => tests.setAttendance(db, sitting.id, username, { present: true }));
      }
    }
    // ----------------------------------------------------------- the project
    // A second project that has not started: the page before the start.
    const project2 = attempt(notes, "second project", () => column(wmc.id, { kind: "project", name: "Projekt REST-API (geplant)", date: "2027-01-20" }));
    if (project2) out.columns.project2 = project2.id;
    attempt(notes, "retire a question", () => poolEdit.retireQuestion(db, q("Lazy Evaluation")));

    // -------------------------------------------------------------- seating
    attempt(notes, "seating plan", () => {
      seating.createSeatingPlan(db, k4a.id);
      const existing = seating.seatingPlan(db, k4a.id);
      out.seatingBefore = { benches: existing?.benches?.length ?? null, keys: Object.keys(existing ?? {}) };
    });

    out.students = students;
    out.portrait = portrait;
    return out;
  } finally {
    db.close();
  }
}

/** The second half of the seed: what needs to look at the seating plan's shape first. */
export function seedSeating({ databasePath, classId, students }) {
  const { db } = openDatabase(databasePath);
  const notes = [];
  try {
    let plan = seating.seatingPlan(db, classId);
    // Three rows of four double benches, unless the new plan came with benches.
    if ((plan.benches ?? []).length === 0) {
      for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) attempt(notes, `bench ${row}/${col}`, () => seating.addBench(db, classId, { x: 1 + col * 3, y: 1 + row * 2 }));
      plan = seating.seatingPlan(db, classId);
    }
    const benches = plan.benches ?? [];
    students.slice(0, 19).forEach((username, index) => {
      const bench = benches[Math.floor(index / 2) % Math.max(1, benches.length)];
      if (bench) attempt(notes, `seat ${username}`, () => seating.placeStudent(db, classId, username, { benchId: bench.id, side: index % 2 }));
    });
    return { notes, benches: benches.length, shape: benches[0] ?? null, keys: Object.keys(plan) };
  } finally {
    db.close();
  }
}

/** Synthetic portraits for part of the class, so a session that may see photos has some. */
export async function seedPhotos({ databasePath, students, by }) {
  const photos = await import(`${repo}/exam/photos.js`);
  const { db } = openDatabase(databasePath);
  const notes = [];
  try {
    students.slice(0, 16).forEach((username, index) => attempt(notes, `photo ${username}`, () => photos.storePhoto(db, username, portrait(index), by)));
    return { notes };
  } finally {
    db.close();
  }
}

/**
 * What only the running instance can do, because it resolves handouts against
 * its corpus: the project's handouts, groups and start, and an offline test
 * with two handouts. `api(method, path, body)` asks as the teacher.
 */
export async function seedThroughApi({ api, ids, students }) {
  const notes = [];
  const ask = async (label, method, path, body) => {
    const answer = await api(method, path, body);
    if (answer.status !== 200) notes.push(`${label}: ${answer.status} ${JSON.stringify(answer.json).slice(0, 200)}`);
    return answer.json;
  };
  const project = ids.columns.project;
  for (const handout of ["test-exam-project-handout.md", "test-exam-project-handout-2.md", "test-exam-project-handout-3.md"]) {
    await ask(`project handout ${handout}`, "POST", `/exam/api/projects/${project}/handouts`, { path: handout });
  }
  const groups = { 1: [], 2: [], 3: [] };
  // Two students stay without a group.
  students.slice(0, 20).forEach((username, index) => groups[(index % 3) + 1].push(username));
  await ask("project groups", "PUT", `/exam/api/projects/${project}/groups`, { groups });
  await ask("project variables", "PUT", `/exam/api/projects/${project}/variables`, { values: { REPO_LINK: "https://github.com/htl-demo/4ahif-mini-shop" } });
  await ask("project planned start", "PUT", `/exam/api/projects/${project}/planned-start`, { date: "2026-12-01" });
  await ask("project start", "POST", `/exam/api/projects/${project}/start`);
  // The second project: one handout, nothing else, not started.
  if (ids.columns.project2) await ask("second project handout", "POST", `/exam/api/projects/${ids.columns.project2}/handouts`, { path: "test-exam-project-handout.md" });

  const offline = await ask("offline POS test", "POST", `/exam/api/courses/${ids.courses.pos}/offline-tests`, {
    name: "2. Test Streams (Angabe A/B)",
    durationMinutes: 100,
    gradebookKind: "test",
    handoutA: "test-exam-variables-handout.md",
    handoutB: "test-exam-handout-b.md",
  });
  let sitting = null;
  if (offline?.id) sitting = await ask("offline POS sitting", "POST", `/exam/api/tests/${offline.id}/sittings`, { opensAt: "2027-01-13T09:00:00.000Z" });
  // A homework with a handout, for the column dialog's handout part.
  await ask("homework handout", "PUT", `/exam/api/columns/${ids.columns.hw3}/handout`, { path: "test-exam-homework-handout.md" });
  return { notes, posOffline: offline?.id ?? null, posOfflineSitting: sitting?.id ?? null };
}
