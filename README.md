# Malen nach Zahlen 🖌️

Mal-App für Kinder bis 10 Jahre. Läuft im Browser und lässt sich am Handy auf den Startbildschirm legen.

**Funktionen**
- Zufallsbilder in fünf Kategorien: Tiere, Essen, Trinken, Berge, Meer (dazu „Überraschung“)
- Jedes Bild wird neu gewürfelt: Motiv, Farben, Hintergrund und Anordnung ändern sich
- Felder antippen, Farbe unten in der Farbleiste wählen; falsche Farbe → freundlicher Hinweis
- 💡 Hilfe: Felder der gewählten Farbe leuchten leicht auf
- Zoomen mit zwei Fingern oder mit den Tasten ＋ / －
- Fortschritt wird automatisch gespeichert, „Weitermalen“ auf der Startseite
- Galerie mit allen angefangenen und fertigen Bildern (**nur lokal im Browser**, keine Konten, keine Server)
- Fertiges Bild per WhatsApp schicken (über das Teilen-Menü des Handys; am PC wird das Bild heruntergeladen)
- Funktioniert nach dem ersten Laden auch offline

## Aufbau

| Datei | Inhalt |
|---|---|
| `docs/motifs.js` | Bildgenerator: Formen-Bausteine und alle Motive je Kategorie |
| `docs/app.js` | Bildschirme, Malen, Zahlen-Positionen, Speichern (IndexedDB), Galerie, Teilen |
| `docs/style.css` | Gestaltung |
| `docs/sw.js` | Offline-Cache – bei jeder Änderung `VERSION` erhöhen |
| `dev/dev-server.ps1` | lokaler Testserver |

Neue Motive: in `motifs.js` eine Funktion `xyzScene(S)` schreiben und in `CATEGORIES` eintragen.

## Lokal testen

```powershell
powershell -ExecutionPolicy Bypass -File dev\dev-server.ps1
```
Danach `http://localhost:8788` öffnen. Beenden mit Strg+C.

## Veröffentlichen

GitHub Pages: Repository → Settings → Pages → Branch `main`, Ordner `/docs`.
