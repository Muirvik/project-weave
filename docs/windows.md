# Taltho op Windows 11 / Taltho on Windows 11

[English below](#english)

## Nederlands

1. Download `TalthoSetup-0.3.0.exe` bij [Releases](https://github.com/Muirvik/taltho/releases). Staat daar nog niets, bouw hem dan zelf (zie onderaan).
2. Open het bestand. Windows kan waarschuwen dat de maker onbekend is, want het programma is niet ondertekend. Controleer eerst of het SHA-256-getal klopt met `SHA256SUMS` van dezelfde release en kies dan **Meer informatie > Toch uitvoeren**. Je hebt geen beheerdersrechten nodig.
3. Kies in het startscherm:
   - **Draai Taltho op deze computer**: alles draait op je pc, met volledige rechten. Vink *Ook voor andere apparaten in mijn thuisnetwerk* aan als je ook je telefoon of laptop wilt koppelen. Vraagt Windows Firewall om toestemming, kies dan alleen privénetwerken.
   - **Verbind met een bestaande Taltho**: plak de koppellink van je server of andere computer.
4. Maak de eigenaar aan, koppel een AI en maak je eerste agent. Het startscherm zegt welke AI-programma's nog ontbreken en hoe je ze installeert.

Zet *In het systeemvak blijven* en *Starten bij aanmelden* aan als Taltho altijd bereikbaar moet zijn. De pc moet dan wel aan staan.

**Bijwerken:** open de nieuwe installer over de oude heen. Je gegevens blijven staan. Heb je de app nog onder een vorige naam (tot versie 0.3.0)? Dan vervangt deze installer die en neemt Taltho je gegevens mee.
**Verwijderen:** via Instellingen > Apps. Je kiest zelf of je gesprekken blijven staan.

**Wat nog niet kan:** afgeschermd draaien (elke agent in een eigen Docker-computer) is op Windows niet getest en staat daarom uit. Getest op Windows 11.

## English

1. Download `TalthoSetup-0.3.0.exe` from [Releases](https://github.com/Muirvik/taltho/releases). If nothing is there yet, build it yourself (see below).
2. Open the file. Windows may warn about an unknown publisher, because the program is not signed. First check that its SHA-256 matches `SHA256SUMS` of the same release, then choose **More info > Run anyway**. You need no administrator rights.
3. On the start screen choose:
   - **Run Taltho on this computer**: everything runs on your PC, with full rights. Tick *Also for other devices in my home network* to pair your phone or laptop too. If Windows Firewall asks for permission, choose private networks only.
   - **Connect to an existing Taltho**: paste the pairing link of your server or other computer.
4. Create the owner, connect an AI and make your first agent. The start screen tells you which AI programs are missing and how to install them.

Turn on *Stay in the system tray* and *Start when I sign in* if Taltho should always be reachable. The PC has to be on.

**Update:** open the new installer over the old one. Your data stays. Do you still have the app under an earlier name (until version 0.3.0)? This installer replaces it and Taltho takes your data along.
**Remove:** through Settings > Apps. You choose whether your chats stay.

**Not possible yet:** shielded mode (each agent in its own Docker computer) has not been tested on Windows, so it is off. Tested on Windows 11.

## Build the installer

On Linux with Docker, after building the web app (`web/build.sh`):

```bash
TALTHO_WIN_OUT=/tmp/taltho-windows packaging/windows/build.sh
```
