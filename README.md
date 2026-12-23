# Steuerlotse

Windows-Programm für die private Einkommensteuererklärung 2025 und 2026. Jeder Tipp wird mit den eigenen Zahlen
durchgerechnet: Steuerlotse berechnet die Steuer mit und ohne die Änderung und zeigt die Differenz in Euro.

## Benutzen

1. `Steuerlotse-win32-x64.zip` entpacken und `Steuerlotse.exe` starten. Windows warnt beim ersten Start,
   weil das Programm nicht signiert ist: „Weitere Informationen“ und dann „Trotzdem ausführen“.
2. Lohnsteuerbescheinigung und Belege eintragen. Die Tipps stehen rechts neben jeder Seite.
3. Unter „An ELSTER übertragen“ die Werte nach [Mein ELSTER](https://www.elster.de) übernehmen und dort absenden.

## Was es kann

Lohn (auch für Paare, mit Vergleich gemeinsam/getrennt), Arbeitsweg, Homeoffice, Dienstreisen, Zweitwohnung, Umzug,
Selbstständigkeit und Gewerbe (Überschussrechnung, Abschreibung, Investitionsabzugsbetrag, Gewerbesteuer),
Amazon Vine (Anlage SO oder G), steuerfreie Photovoltaik (gekauft oder gemietet), Wechsel zwischen Regelbesteuerung und Kleinunternehmerregelung in beide Richtungen,
Kinder samt Übertragung des Behinderten-Pauschbetrags, Versicherungen, Riester, Basisrente, Haushalt und Handwerker, energetische Sanierung, Krankheitskosten,
Behinderung, Pflege, Unterhalt, Geldanlage, Spenden, Soli und Kirchensteuer.

Import: liest das ELSTER-Übertragungsprotokoll einer Einkommensteuererklärung als PDF, auch wenn es nur aus Bildern besteht
(Texterkennung auf dem eigenen PC). Alle Werte werden vor der Übernahme angezeigt. Verschlüsselte Falldateien anderer Programme gehen nicht.

Arbeitsordner: liest aus einem selbst gewählten Ordner Vine-Tabellen (.xlsx), Protokolle der Umsatzsteuer-Voranmeldung und der
Einkommensteuer, Rechnungen als PDF, JPG oder PNG. Jeder Wert wird vor der Übernahme angezeigt. Exporte landen im Unterordner `Export`.

## Was es nicht kann

- **Direkt an das Finanzamt senden.** Dafür braucht es die ELSTER-Bibliothek ERiC und eine Hersteller-ID.
  Beides gibt es nur nach Registrierung im [ELSTER-Entwicklerbereich](https://www.elster.de/eportal/infoseite/entwickler).
- Umsatzsteuer: nur Quartalsmeldungen und Jahreserklärung mit inländischen Umsätzen zu 19 % (Vine, Photovoltaik, übrige). Keine 7 %, kein Ausland, keine Monatsmeldungen.
- Gewerbesteuererklärung.
- Renten, Pensionen, Vermietung, Auslandseinkünfte, Abfindungen, Kapitalverluste.
- Altersentlastungsbetrag, gekürzter Vorsorge-Höchstbetrag für Beamte, besonderes Kirchgeld, Kappung der Kirchensteuer.

Die Berechnung ist unverbindlich und ersetzt keine Steuerberatung.

## Datenschutz

Das Programm überträgt keine Daten. Alle Netzwerkzugriffe sind gesperrt, der Knopf „Mein ELSTER öffnen“ startet nur den
normalen Browser. Eingaben sind mit dem Windows-Konto verschlüsselt, Sicherungen mit einem eigenen Passwort (AES-256).

## Entwickeln

```
npm install
npm test
npm start
npm run dist    # Windows-Programm nach dist/
```

- `src/kern/parameter.js`: Steuerwerte je Jahr
- `src/kern/rechner.js`: Steuerberechnung
- `src/kern/betrieb.js`: Selbstständigkeit, Photovoltaik, Umsatzsteuer-Wechsel
- `src/kern/tipps.js`: Tipps
- `src/kern/elster.js`: Übertragungsliste
- `src/kern/felder.js`: Formulare
- `src/kern/umsatzsteuer.js`: Voranmeldungen und Umsatzsteuererklärung
- `src/kern/einlesen.js`, `src/ui/pdfleser.js`: PDF-Import
- `src/kern/belege.js`, `src/kern/xlsx.js`: Belege, Vine-Tabellen, Voranmeldungen
- `ordner.js`: Zugriff auf den Arbeitsordner
- `vendor.mjs`: kopiert pdf.js und Tesseract nach `src/vendor/`
- `src/ui/`: Oberfläche
