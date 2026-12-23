/**
 * Bundles the style guides in sample-style-guides/ and sample-style-guides-multilingual/
 * into src/data/styleGuides.ts, which ships with the app as the built-in guide library.
 *
 * The .md files are the source of truth: edit them, then run `npm run build:guides`.
 */
import fs from "node:fs";
import path from "node:path";

type Language = "English" | "Spanish" | "French" | "German";

interface GuideMeta {
  id: string;
  file: string; // relative to the project root
  title: string; // also the "source" name shown next to retrieved excerpts, so keep it unique
  description: string;
  language: Language;
  category: string;
}

const GUIDES: GuideMeta[] = [
  { id: "company-writing", file: "sample-style-guides/1-company-writing-style.md", title: "Company writing style", description: "Active voice, short sentences, banned jargon, Oxford comma.", language: "English", category: "Business" },
  { id: "technical-docs", file: "sample-style-guides/2-technical-documentation-guide.md", title: "Technical documentation", description: "Sign in not login, writing procedures, error messages, release notes.", language: "English", category: "Technical" },
  { id: "numbers-dates-units", file: "sample-style-guides/3-numbers-dates-and-units.md", title: "Numbers, dates and units", description: "When to spell out numbers, date and time formats, money, units.", language: "English", category: "Core writing" },
  { id: "inclusive-language", file: "sample-style-guides/4-inclusive-language-guide.md", title: "Inclusive language", description: "Gender-neutral wording, allowlist/blocklist, avoiding ableist metaphors.", language: "English", category: "Core writing" },
  { id: "customer-support", file: "sample-style-guides/5-customer-email-and-support-guide.md", title: "Customer email and support", description: "Openings, apologies, saying no, setting expectations.", language: "English", category: "Business" },
  { id: "academic", file: "sample-style-guides/6-academic-writing.md", title: "Academic writing", description: "Hedging, citations, tense, structure for essays and papers.", language: "English", category: "Academic" },
  { id: "marketing", file: "sample-style-guides/7-marketing-and-web-copy.md", title: "Marketing and web copy", description: "Headlines, calls to action, claims and proof, page structure.", language: "English", category: "Business" },
  { id: "legal-plain", file: "sample-style-guides/8-plain-language-legal.md", title: "Plain-language legal", description: "Must not shall, replacing legalese, defined terms, clause structure.", language: "English", category: "Professional" },
  { id: "journalism", file: "sample-style-guides/9-news-and-journalism.md", title: "News and journalism", description: "The lead, attribution, quotes, neutral tone, headlines.", language: "English", category: "Media" },
  { id: "social-media", file: "sample-style-guides/10-social-media.md", title: "Social media", description: "Post length, hashtags, emoji, replies, alt text.", language: "English", category: "Media" },
  { id: "patient-comms", file: "sample-style-guides/11-patient-communication.md", title: "Patient communication", description: "Plain medical language, person-first wording, doses and instructions.", language: "English", category: "Professional" },
  { id: "resume", file: "sample-style-guides/12-resume-and-cover-letters.md", title: "Résumé and cover letters", description: "Action verbs, quantified results, layout, cover letter structure.", language: "English", category: "Career" },
  { id: "ux-microcopy", file: "sample-style-guides/13-ux-microcopy.md", title: "UX microcopy", description: "Buttons, labels, error messages, empty states, confirmations.", language: "English", category: "Technical" },
  { id: "status-reports", file: "sample-style-guides/14-status-reports.md", title: "Status reports", description: "Green/Amber/Red, decisions needed, dates, risks, numbers.", language: "English", category: "Business" },
  { id: "grammar-essentials", file: "sample-style-guides/15-grammar-essentials.md", title: "Grammar essentials", description: "Affect/effect, its/it's, fewer/less, who/whom, agreement.", language: "English", category: "Core writing" },
  { id: "punctuation-essentials", file: "sample-style-guides/16-punctuation-essentials.md", title: "Punctuation essentials", description: "Comma splices, semicolons, dashes, apostrophes, quotation marks.", language: "English", category: "Core writing" }
];

// One entry per topic, in this order, for every non-English language. Keeping the languages as
// parallel tables means each language gets the same number of guides by construction.
const TOPICS = [
  { key: "general", category: "Core writing" },
  { key: "technical", category: "Technical" },
  { key: "numbers", category: "Core writing" },
  { key: "inclusive", category: "Core writing" },
  { key: "support", category: "Business" },
  { key: "academic", category: "Academic" },
  { key: "marketing", category: "Business" },
  { key: "legal", category: "Professional" },
  { key: "journalism", category: "Media" },
  { key: "social", category: "Media" },
  { key: "patient", category: "Professional" },
  { key: "resume", category: "Career" },
  { key: "ux", category: "Technical" },
  { key: "status", category: "Business" },
  { key: "grammar", category: "Core writing" },
  { key: "punctuation", category: "Core writing" }
] as const;

type Row = [title: string, description: string, file: string];
const D = "sample-style-guides-multilingual/";

const LOCALES: Record<Exclude<Language, "English">, { prefix: string; rows: Row[] }> = {
  Spanish: {
    prefix: "es",
    rows: [
      ["Estilo general", "Terminología, voz activa, números, fechas y correos a clientes.", "es-guia-de-estilo.md"],
      ["Documentación técnica", "Iniciar sesión, procedimientos, mensajes de error, notas de versión.", "es-02-documentacion-tecnica.md"],
      ["Números, fechas y unidades", "Cuándo escribir con letra, separadores, fechas, horas y dinero.", "es-03-numeros-fechas-y-unidades.md"],
      ["Lenguaje inclusivo", "Genéricos y formas neutras, cargos, discapacidad, ejemplos.", "es-04-lenguaje-inclusivo.md"],
      ["Correo y atención al cliente", "Inicio y cierre, disculpas, decir que no, plazos.", "es-05-correo-y-atencion-al-cliente.md"],
      ["Redacción académica", "Cautela, citas, tiempos verbales y estructura.", "es-06-redaccion-academica.md"],
      ["Marketing y textos web", "Titulares, llamadas a la acción, afirmaciones y pruebas.", "es-07-marketing-y-textos-web.md"],
      ["Lenguaje jurídico claro", "Obligaciones, palabras que sustituir, términos definidos.", "es-08-lenguaje-juridico-claro.md"],
      ["Noticias y periodismo", "Entradilla, atribución, citas, tono neutral, titulares.", "es-09-noticias-y-periodismo.md"],
      ["Redes sociales", "Longitud, etiquetas, emoticonos, respuestas, texto alternativo.", "es-10-redes-sociales.md"],
      ["Comunicación con pacientes", "Lenguaje sencillo, centrado en la persona, dosis e instrucciones.", "es-11-comunicacion-con-pacientes.md"],
      ["Currículum y carta de presentación", "Verbos de acción, resultados con cifras, formato de la carta.", "es-12-curriculum-y-carta-de-presentacion.md"],
      ["Microtextos de interfaz", "Botones, etiquetas, errores, pantallas vacías, confirmaciones.", "es-13-microtextos-de-interfaz.md"],
      ["Informes de estado", "Verde/Ámbar/Rojo, decisiones necesarias, fechas, riesgos.", "es-14-informes-de-estado.md"],
      ["Gramática esencial", "Haber/a ver, porque/por qué, sino/si no, tildes, dequeísmo.", "es-15-gramatica-esencial.md"],
      ["Puntuación esencial", "¿?¡!, coma, punto y coma, raya, comillas angulares.", "es-16-puntuacion-esencial.md"]
    ]
  },
  French: {
    prefix: "fr",
    rows: [
      ["Style général", "Terminologie, voix active, nombres, dates et e-mails aux clients.", "fr-guide-de-style.md"],
      ["Documentation technique", "Se connecter, procédures, messages d'erreur, notes de version.", "fr-02-documentation-technique.md"],
      ["Nombres, dates et unités", "Chiffres ou lettres, séparateurs, dates, heures, argent.", "fr-03-nombres-dates-et-unites.md"],
      ["Langage inclusif", "Formulations neutres, métiers, handicap, exemples.", "fr-04-langage-inclusif.md"],
      ["Courriel et service client", "Début et fin, excuses, dire non, délais.", "fr-05-courriel-et-service-client.md"],
      ["Rédaction académique", "Prudence, citations, temps verbaux, structure.", "fr-06-redaction-academique.md"],
      ["Marketing et contenus web", "Titres, appels à l'action, promesses et preuves.", "fr-07-marketing-et-contenus-web.md"],
      ["Langage juridique clair", "Obligations, mots à remplacer, termes définis.", "fr-08-langage-juridique-clair.md"],
      ["Actualité et journalisme", "L'attaque, attribution, citations, ton neutre, titres.", "fr-09-actualite-et-journalisme.md"],
      ["Réseaux sociaux", "Longueur, mots-dièses, émojis, réponses, texte alternatif.", "fr-10-reseaux-sociaux.md"],
      ["Communication avec les patients", "Langage simple, centré sur la personne, doses et consignes.", "fr-11-communication-avec-les-patients.md"],
      ["CV et lettre de motivation", "Verbes d'action, résultats chiffrés, structure de la lettre.", "fr-12-cv-et-lettre-de-motivation.md"],
      ["Microtextes d'interface", "Boutons, libellés, erreurs, écrans vides, confirmations.", "fr-13-microtextes-d-interface.md"],
      ["Rapports d'avancement", "Vert/Orange/Rouge, décisions, dates, risques, chiffres.", "fr-14-rapports-d-avancement.md"],
      ["Grammaire essentielle", "A/à, ou/où, ce/se, participe passé, quelque/quel que.", "fr-15-grammaire-essentielle.md"],
      ["Ponctuation essentielle", "Espaces avant : ; ? !, virgule, guillemets, tirets.", "fr-16-ponctuation-essentielle.md"]
    ]
  },
  German: {
    prefix: "de",
    rows: [
      ["Allgemeiner Stil", "Begriffe, Aktiv, Zahlen, Datum und E-Mails an Kunden.", "de-stilrichtlinie.md"],
      ["Technische Dokumentation", "Anmelden, Anleitungen, Fehlermeldungen, Versionshinweise.", "de-02-technische-dokumentation.md"],
      ["Zahlen, Datum und Einheiten", "Ziffern oder Wörter, Trennzeichen, Datum, Uhrzeit, Geld.", "de-03-zahlen-datum-und-einheiten.md"],
      ["Inklusive Sprache", "Neutrale Formulierungen, Berufsbezeichnungen, Behinderung.", "de-04-inklusive-sprache.md"],
      ["E-Mail und Kundenservice", "Anfang und Schluss, Entschuldigungen, Nein sagen, Fristen.", "de-05-e-mail-und-kundenservice.md"],
      ["Wissenschaftliches Schreiben", "Vorsicht, Zitieren, Zeitformen, Aufbau.", "de-06-wissenschaftliches-schreiben.md"],
      ["Marketing und Webtexte", "Überschriften, Handlungsaufforderungen, Versprechen und Belege.", "de-07-marketing-und-webtexte.md"],
      ["Verständliche Rechtssprache", "Pflichten, Wörter ersetzen, Nominalstil, definierte Begriffe.", "de-08-verstaendliche-rechtssprache.md"],
      ["Nachrichten und Journalismus", "Einstieg, Zuordnung, Zitate, Konjunktiv I, Überschriften.", "de-09-nachrichten-und-journalismus.md"],
      ["Soziale Medien", "Länge, Hashtags, Emojis, Antworten, Alternativtext.", "de-10-soziale-medien.md"],
      ["Kommunikation mit Patienten", "Einfache Sprache, personenorientiert, Dosierung, Anweisungen.", "de-11-kommunikation-mit-patienten.md"],
      ["Lebenslauf und Anschreiben", "Starke Handlungen, Zahlen, Layout, Aufbau des Anschreibens.", "de-12-lebenslauf-und-anschreiben.md"],
      ["Benutzeroberflächen-Texte", "Schaltflächen, Beschriftungen, Fehler, leere Ansichten.", "de-13-benutzeroberflaechen-texte.md"],
      ["Statusberichte", "Grün/Gelb/Rot, Entscheidungen, Termine, Risiken, Zahlen.", "de-14-statusberichte.md"],
      ["Grammatik-Grundlagen", "Das/dass, seid/seit, wieder/wider, Kommas, ß und ss.", "de-15-grammatik-grundlagen.md"],
      ["Zeichensetzung-Grundlagen", "Komma bei Nebensätzen, Doppelpunkt, Anführungszeichen, Apostroph.", "de-16-zeichensetzung-grundlagen.md"]
    ]
  }
};

for (const [language, { prefix, rows }] of Object.entries(LOCALES) as [Exclude<Language, "English">, { prefix: string; rows: Row[] }][]) {
  if (rows.length !== TOPICS.length) throw new Error(`${language} has ${rows.length} guides, expected ${TOPICS.length}`);
  rows.forEach(([title, description, file], i) => {
    GUIDES.push({
      id: `${prefix}-${TOPICS[i].key}`,
      file: D + file,
      title,
      description,
      language,
      category: TOPICS[i].category
    });
  });
}

const root = path.resolve(__dirname, "..");

// Template literals keep the guide text readable in the generated file; these three
// sequences are the only ones that could break out of one.
const toTemplateLiteral = (text: string) =>
  "`" + text.replace(/\\/g, "\\\\").replace(/`/g, "\\`").replace(/\$\{/g, "\\${") + "`";

const entries = GUIDES.map((g) => {
  const content = fs.readFileSync(path.join(root, g.file), "utf8").replace(/\r\n?/g, "\n").trim();
  return `  {
    id: ${JSON.stringify(g.id)},
    title: ${JSON.stringify(g.title)},
    description: ${JSON.stringify(g.description)},
    language: ${JSON.stringify(g.language)},
    category: ${JSON.stringify(g.category)},
    content: ${toTemplateLiteral(content)}
  }`;
});

const out = `// GENERATED by scripts/buildGuideLibrary.ts — do not edit by hand.
// Edit the .md files in sample-style-guides*/ and run \`npm run build:guides\`.

export interface StyleGuide {
  id: string;
  title: string; // unique; used as the "source" name when the guide is enabled
  description: string;
  language: "English" | "Spanish" | "French" | "German";
  category: string;
  content: string;
}

export const STYLE_GUIDES: StyleGuide[] = [
${entries.join(",\n")}
];
`;

fs.mkdirSync(path.join(root, "src", "data"), { recursive: true });
fs.writeFileSync(path.join(root, "src", "data", "styleGuides.ts"), out, "utf8");
console.log(`Wrote src/data/styleGuides.ts with ${GUIDES.length} guides (${(out.length / 1024).toFixed(1)} KB).`);
