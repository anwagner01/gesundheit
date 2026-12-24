# Gemeinsam fit

Erster interaktiver Prototyp für den Familienhub. Die Tagesansicht zeigt Gewicht, Schritte und Sportminuten. Im Profilmenü lassen sich Ziele ändern. Unter „Familie“ werden gemeinsame Ausflüge erfasst. Jede Woche ab Montag ist das Ziel drei Ausflüge.

![Desktopansicht mit Beispieldaten](docs/dashboard.png)

[Mobile Ansicht](docs/mobil.png) · [Konzept mit weiteren Ideen](PROTOTYP.md)

## Lokal ausprobieren

PHP ab 8.2 im Projektverzeichnis starten.

```sh
php -S 127.0.0.1:8126 -t public
```

[Demo öffnen](http://127.0.0.1:8126). Andy und Josi wechseln über das Profilmenü. Die Demo speichert Änderungen ungeschützt im Browser. Nur mit fiktiven Daten verwenden. „Demo zurücksetzen“ entfernt die lokalen Änderungen beider Profile.

## Passwortmodus für Tests

- Mit PHP und PDO SQLite ein beschreibbares Verzeichnis data neben public anlegen. Nur public als Webroot freigeben.
- FIT_MODE auf private setzen. FIT_ANDY und FIT_JOSI über separate, lange zufällige Umgebungsgeheimnisse bereitstellen. Ohne Passwort ist das jeweilige Profil gesperrt.
- Der Server speichert die Messwerte und Ziele pro Profil in data/fit.sqlite. Ausflüge sind gemeinsam sichtbar und bearbeitbar. Demo-Einträge werden nicht übernommen.
- Im Docker-Image das Volume /var/www/data dauerhaft und für www-data beschreibbar einbinden. Der Container lauscht auf Port 80.
- Vor Nutzung mit echten Daten HTTPS einrichten, FIT_HTTPS auf 1 setzen, Anmeldeversuche am Reverse Proxy begrenzen und Zugriff sowie Backups absichern. Die SQLite-Datei ist nicht verschlüsselt. Der Prototyp ist für lokale Tests gedacht.

## Rezeptbuch

Im Passwortmodus optional RECIPE_DSN als PDO-MySQL-DSN, RECIPE_USER und RECIPE_PASSWORD setzen. Der Benutzer braucht nur SELECT auf weekly_meals und recipes. Der Wochenplan liest die vorhandenen Mahlzeiten. Rezepte, Planbearbeitung und Einkauf öffnen das bestehende Rezeptbuch im Heimnetz. Die Demo zeigt fiktive Mahlzeiten.

Apple Health, Kinderprofile, eigene Trainingsplanung und Deployment sind noch offen.
