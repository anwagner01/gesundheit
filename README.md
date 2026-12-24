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

## Tagesbedarf

Für Erwachsene mit Profilangaben nutzt die App die [Mifflin-St.-Jeor-Formel](https://pubmed.ncbi.nlm.nih.gov/2305711/) mit dem jüngsten Gewicht bis zum jeweiligen Tag. Das Alter ist in Jahren gespeichert und kann im Tagesbedarf aktualisiert werden. Ohne Aktivitätsdaten schätzt die App den Erhaltungsbedarf mit einem [Aktivitätsfaktor](https://www.dge.de/gesunde-ernaehrung/faq/energiezufuhr/). Bei vorliegendem Tageswert gilt Ruheenergie für 24 Stunden plus bisherige aktive Energie. Die Schätzung ist kein Abnehmziel.

## Apple Watch über das iPhone

Auf jedem iPhone „Apple Watch verbinden“ öffnen, die signierte Datei des eigenen Profils laden und öffnen. Beim ersten Start im Heim-WLAN die benötigten Zugriffe erlauben. Für Folgeläufe auf jedem Gerät eine persönliche Automation einrichten, beispielsweise beim Öffnen von Fitness. Diese persönliche Automation gehört nicht zur signierten Datei.

V4 verwendet „Health-Messungen suchen“ mit „Startdatum ist heute“, „Gruppieren nach Tag“ und ohne Auffüllen fehlender Werte. Bei überlappenden Quellen mit dem Bewegungsring vergleichen. Der Kurzbefehl überträgt den Tageswert als Text mit dem Präfix `kcal=` sowie die Anzahl der Tagesgruppen. Nur bei genau einer Gruppe verarbeitet der Server den Wert und rundet auf ganze kcal. Der Server verwirft ungültige Werte. Die Mitteilung zeigt die Antwort des Servers. Bei einem Update den vorhandenen Kurzbefehl auf dem iPhone ersetzen. Der Server ordnet den Wert dem aktuellen Tag in Europe/Berlin zu. Wiederholte Anfragen ersetzen den aktiven Tageswert. Kein direkter HealthKit-Zugriff über die Webseite.

### Wartung

Mit `python3 scripts/shortcuts.py /tmp/fit-unsigned` die Arbeitsdateien erzeugen. Beide auf macOS mit `shortcuts sign --mode anyone --input … --output …` signieren. Die signierten Dateien gehören als Andy-v4.shortcut und Josi-v4.shortcut auf das persistente Volume /var/www/data, außerhalb des öffentlichen Repositorys. Der Download erfolgt über shortcut.php mit dem Parameter profile. Das Volume samt SQLite-Datenbank vor einem Serverumzug sichern.
