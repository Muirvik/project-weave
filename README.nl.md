# Project Weave

[English](README.md)

Met Weave beheer je je AI-agents op je eigen server. Je kunt chatten, taken plannen, bestanden delen en de browser van een agent overnemen. De webapp werkt op je computer en telefoon. De losse desktop- en iOS-apps zijn nog in ontwikkeling.

## Installeren

Je hebt Git, Docker en Docker Compose 2.24 of hoger nodig. Voer deze opdrachten uit op de computer waarop Weave gaat draaien.

```sh
git clone https://github.com/Muirvik/project-weave.git
cd project-weave
docker compose up -d --build --wait
docker compose ps
```

Wacht tot de diensten `weave` en `weave-web` allebei `healthy` zijn. Standaard is de webapp alleen bereikbaar op de computer waarop je haar installeert.

## Eerste start

1. Bekijk het serverlog in een privéterminal met `docker compose logs weave`. Zoek de regel die begint met `setup code:`. Houd de eenmalige code geheim. Wie de code gebruikt, wordt eigenaar.
2. Open [Weave op deze computer](http://127.0.0.1:8790) of het beveiligde webadres dat je voor de server hebt ingesteld.
3. Kies **NL** voor Nederlands. Plak bij **Eerste installatie** alleen de code, kies een gebruikersnaam en wachtwoord en maak je eigenaarsaccount aan.

Weave bewaart je gegevens in het Docker-volume `weave-data`. De logins en sessies van de breinen staan in `weave-home`. Met de standaardinstellingen kunnen alleen de agents van de eigenaar draaien. Voor agents van andere gebruikers heb je aparte, afgeschermde omgevingen nodig. Zie de [Engelse installatiehandleiding](README.md#quick-start-docker-compose).

## Je eerste agents

1. **Installeer een brein.** Open **Breinen & MCP**, kies **ACP-catalogus bekijken** en installeer Claude Agent of Codex.
2. **Log in.** Kies **Inloggen** op de kaart van het brein en open de pagina die verschijnt. Claude geeft je een code die je in Weave plakt. Bij Codex vul je de code uit Weave in op de pagina. Een API-sleutel kan ook.
3. **Maak je agents** met **+** bovenaan het menu. Geef elke agent een eigen rol en instructies.
4. **Zet ze samen** in een groepschat. Met `@Naam` vraag je één agent iets, met `@everyone` allemaal. Zonder `@` kiest Weave wie antwoordt.

Codex logt in met een apparaatcode. Weigert ChatGPT die, zet inloggen met een apparaatcode dan aan in de beveiligingsinstellingen van ChatGPT.

## Taal kiezen

Bij je eerste bezoek volgt Weave de taal van je browser. Met **EN** en **NL** op het inlogscherm of onderaan het menu wissel je direct van taal. Je browser onthoudt je keuze. Je eigen berichten, antwoorden van agents en meldingen van andere diensten blijven in de oorspronkelijke taal. Ontbreekt een vertaling van Weave, dan zie je de Engelse tekst.

## Achter een reverse proxy

Gebruik voor toegang op afstand HTTPS, bijvoorbeeld via Caddy. Draait Caddy op een andere computer, maak dan naast `compose.yaml` een lokaal bestand `.env`. Vervang de twee voorbeeldadressen door de adressen op je eigen besloten netwerk.

```dotenv
WEAVE_BIND=192.0.2.10
WEAVE_PORT=8790
WEAVE_PROXY=192.0.2.20
```

- `WEAVE_BIND` is het adres van de Weave-computer waarop Caddy verbinding maakt. Sta alleen verkeer van Caddy naar die poort toe.
- `WEAVE_PORT` is de poort waar Caddy de webapp bereikt.
- `WEAVE_PROXY` is het bronadres van Caddy zoals de webcontainer dat ziet. Gebruik bij voorkeur één vast IP-adres. Een CIDR-bereik kan ook als je alle adressen daarin vertrouwt. Alleen deze proxy mag het bezoekersadres en het HTTPS-schema doorgeven. Zonder deze instelling kunnen bezoekers achter dezelfde proxy elkaars inloglimiet opgebruiken.

Laat de proxy de oorspronkelijke `Host` en `Origin` doorgeven en zelf `X-Forwarded-For` en `X-Forwarded-Proto` instellen. Ondersteun WebSockets op `/ws` en sta uploads van 64 MiB (67.108.864 bytes) toe. Laat `WEAVE_TRUSTED_PROXIES` in Compose ongewijzigd. Die instelling regelt het verkeer tussen de webcontainer en de server.

Pas wijzigingen toe met `docker compose up -d --wait`. Houd `.env` en het optionele bestand `weave.env` buiten Git. Controleer ook de [standaarddiensten voor winkel, kaarten en pushmeldingen](README.md#upstream-defaults-safety) voordat je die gebruikt.

## Een back-up maken

Voer dit uit vanuit de projectmap. De diensten zijn tijdens het kopiëren kort offline. Het archief bevat ook privégegevens en sleutels. Bewaar het versleuteld buiten de projectmap en bewaar lokale configuratiebestanden apart.

```sh
(
  set -eu
  umask 077
  mkdir -p "$HOME/weave-backups"
  backup="$HOME/weave-backups/weave-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
  docker compose stop
  trap 'docker compose start' EXIT
  docker compose run --rm --no-deps -T --entrypoint tar weave -C /data -czf - . > "$backup"
  tar -tzf "$backup" >/dev/null
  printf 'Archief gecontroleerd: %s\n' "$backup"
)
docker compose ps
```

Controleer of beide diensten weer gezond zijn. Test regelmatig of je een kopie in een aparte omgeving kunt terugzetten. De logins van de breinen zitten niet in deze kopie. Na terugzetten op een andere server log je daar opnieuw in. Met `docker compose down -v` wis je beide volumes.

## Bijwerken

Maak eerst een back-up. Voer daarna vanuit dezelfde projectmap de volgende opdrachten uit.

```sh
git pull --ff-only
docker compose up -d --build --wait
docker compose ps
```

Controleer of je kunt inloggen en je gesprekken ziet. Automatische updates van loom staan in deze afsplitsing standaard uit.

## Herkomst

Project Weave is een onafhankelijke afsplitsing van [loom](https://github.com/aaen-studios/loom) van Aaen Studios. Lees de [MIT-licentie](LICENSE) en [bronvermelding](NOTICE). De oorspronkelijke website in `site/` heeft [eigen voorwaarden](site/LICENSE.md). Publiceer die niet als Project Weave.
