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

## Betrieb im Familiennetz

Das Deployment setzt FIT_MODE=family. Andy und Josi nutzen dauerhaft getrennte Profile ohne Anmeldung. Jeder mit Netzwerkzugriff kann beide Profile lesen und bearbeiten. Ausschließlich im vertrauenswürdigen Heimnetz verwenden. Kein öffentlicher Zugriff vorgesehen. Die Daten liegen auf dem Volume gesundheit-profiles in /var/www/data/fit.sqlite. Das Volume nicht löschen. Der aktuelle Modus überträgt Daten im Klartext.

FIT_RECIPE_URL verweist im Cluster auf http://rezeptbuch-service/food_plan.php. Das Rezeptbuch liefert Rezepte und Wochenplan, die Gesundheits-App schreibt keine Änderungen ins Rezeptbuch zurück. Pro Portion werden kcal, Eiweiß, Kohlenhydrate und Fett übernommen. Beim Bestätigen speichert das Tagebuch einen eigenen Stand, sodass spätere Rezeptänderungen keine alten Einträge umrechnen.

Die Tagesbilanz vergleicht verzehrte Energie mit der eingetragenen Ruheenergie für einen ganzen Tag plus bisher gemeldeter aktiver Energie. Ohne beide Angaben bleibt der Bedarf offen. Ein unvollständiges Ernährungstagebuch bildet nur erfasste Mahlzeiten ab. Die Vorschau nimmt je offener Mahlzeit eine Portion an.

## Apple Watch über das iPhone

Auf jedem iPhone im Profilmenü „Apple Watch verbinden“ öffnen. Die dort angezeigte Adresse gehört zum jeweiligen Profil. Die App hat keinen direkten Zugriff auf Apple Health.

1. In Kurzbefehle die Health-Messwerte für aktive Energie ab Tagesbeginn bis jetzt abrufen. Auf die eigene Watch als Datenquelle beschränken, alle Werte in kcal summieren. Bei fehlenden Messwerten den Kurzbefehl beenden.
2. Aktuelles lokales Datum mit dem eigenen Format yyyy-MM-dd formatieren.
3. „Inhalte von URL abrufen“ mit der Profiladresse einrichten. POST, Header X-Fit mit Wert 1, JSON-Felder day als formatiertes Datum und active als Zahl in kcal.
4. Zugriff auf Health und das lokale Netzwerk erlauben. Im Heim-WLAN testen und den Tageswert mit dem Bewegungsring vergleichen. Optional als persönliche Automation ausführen. Wiederholte Anfragen ersetzen den aktiven Tageswert. Es werden keine Trainingskalorien zusätzlich addiert.

[Apple zu Kurzbefehlen und Gesundheitsdaten](https://support.apple.com/de-de/guide/shortcuts/apd5c2bd430f/ios) · [HTTP-Anfragen in Kurzbefehlen](https://support.apple.com/de-de/guide/shortcuts/apd58d46713f/ios)
