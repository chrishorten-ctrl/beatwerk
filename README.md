# Beatwerk

Beatwerk ist ein Programm zum Bauen von Beats, Samples und Songs für Windows: Step-Sequencer, Playlist, Piano Roll, Mixer mit Effekten, Stem-Trennung, Mikrofonaufnahme mit Auto-Tune, Export als WAV, Stems und MIDI.

Dieses Repository ist die **Update-Quelle** der Desktop-App:

- `web/` enthält die App selbst. `web/manifest.json` hat eine Versionsnummer und SHA-256-Prüfsummen. Die installierte App vergleicht beim Start, lädt nur geänderte Dateien, prüft jede Prüfsumme und nutzt die neue Version erst, wenn alles stimmt.
- `desktop/` enthält den Quellcode der Windows-Hülle (Electron): Passwort-Sperre, Update-Prüfung und das eigene `app://`-Protokoll.

Hier liegen keine Songs, Samples oder Passwörter. Die bleiben nur auf dem eigenen PC.

## Windows-Version selbst bauen

```
cd desktop
npm install
# die Web-App muss in desktop/web liegen (oder ../beatwerk, siehe build.js)
node build.js win
```
