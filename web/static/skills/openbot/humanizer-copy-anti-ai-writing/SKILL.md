---
name: humanizer-copy-anti-ai-writing
description: "Remove robotic AI writing patterns, genre clichés, adverb-verb slop pairs, staged headlines, forced triads, and template UI microcopy so English and Dutch text reads like a real human author. Includes a local bilingual cliché audit script. Use when writing or editing website copy, UI labels, emails, social posts, articles, or technical docs."
---

# Humanizer Copy & Anti-AI Writing

Grounded in Wikipedia's "Signs of AI writing", the open-source Humanizer v4 framework, and phrase patterns published by Slop Sans (Context.dev). Its visible underlines use OpenType phrase rules, phrase mining, and a small Naive Bayes model. Its optional passage scorers are separate and distilled from EcoGPT DualDet-v3-9B. Treat both as review cues, never as evidence of authorship. Rewrite prose and UI copy so it sounds specific, direct, and authored by a real person while preserving every fact.

## 1. Core AI writing tells to catch and eliminate

- **Forced triads (rule of three):** Cut rhythmic three-part slogans like "Build worlds. Test claims. Document every side quest." State one concrete thing plainly.
- **Staging instead of stating:** Cut "Not X, but Y" / "It's not about X, it's about Y" contrasts, dramatic one-line closers ("Let that sink in."), empty aphorisms, and staged run-ups ("Here's the thing:", "Spoiler alert:", "The truth is:") before getting to the point.
- **Inflated vocabulary and fake lore:** Remove stock AI buzzwords ("delve", "tapestry", "realm", "unleash", "elevate", "seamless", "vibrant", "arcane digital workbench") unless the user specifically asked for that exact phrase or uses the word literally.
- **AI adverb-verb and adjective-noun pairs:** Watch for synthetic business/tech pairings where an empty intensifier props up a generic verb or noun:
  - English adverbs + verbs: `seamlessly / effortlessly / strategically / holistically / proactively` + `navigate / integrate / leverage / unlock / streamline / orchestrate / elevate / empower / harness`.
  - English adjectives + nouns: `holistic / comprehensive / robust / transformative / cutting-edge / groundbreaking / seamless / scalable / tailored / bespoke` + `framework / approach / ecosystem / solution / landscape / experience / synergy`.
  - Dutch equivalents: `naadloos / moeiteloos / strategisch / holistisch` + `integreren / navigeren / ontsluiten / stroomlijnen / naar een hoger niveau tillen`; `snel veranderende wereld`, `sterk veranderend landschap`, `een krachtig hulpmiddel`, `een solide basis voor`, `een unieke mix van`.
- **Template UI microcopy:** Never append `->` to every link, avoid ALL-CAPS kicker labels above every heading, and avoid cute roleplay labels that obscure what a button does ("Read notes" instead of "Inspect quest"; "Deploy" instead of "Unleash").
- **Dash and punctuation crutches:** Never use em dashes or en dashes as universal connectors; use commas, periods, colons, parentheses, or cleaner sentence structure.
- **Superficial participle tails:** Cut tacked-on "-ing" endings ("...creating a cohesive experience", "...highlighting the balance between...").
- **Bold-lead bullet soup:** Do not bold the first three words of every list item by reflex.

## 2. Genre-specific cliché watchlists

Check drafts against the clichés most common in their genre:

- **Email and outreach:** "I hope this email/message finds you well", "take a moment to", "reaching out to explore", "really resonated with me", "explore synergies", "don't hesitate to reach out", "require any further assistance", "apologize for any inconvenience this may have caused", "thrilled/delighted to announce", "at your earliest convenience", "looking forward to hearing from you soon". Dutch: "Ik hoop dat deze mail je goed bereikt", "aarzel niet om contact op te nemen", "wij staan klaar om je bij elke stap te ondersteunen".
- **Social and LinkedIn:** "Nobody talks about", "Let that sink in", "Here's the kicker", "Here's why that matters", "the secret sauce", "game changer", "supercharge your productivity", "Stop scrolling", "Unpopular opinion", "Hot take", "Let's be honest", "Small steps, big results", "Progress over perfection", "Trust the process", "What a journey".
- **Technical and docs:** "Let's dive into", "Under the hood", "Here's where the magic happens", "The beauty of this approach", "seamlessly integrates", "leverage the power of", "eliminates the need for", "It's worth noting that", "It is important to note that", "When it comes to", "At its core", "In a nutshell", "For the sake of simplicity", "With that out of the way", "the best of both worlds", "And there you have it". Dutch: "Het is belangrijk om op te merken dat", "Onder de motorkap", "In een notendop", "Als het gaat om", "Met dat uit de weg".
- **Articles and editorial:** "In today's fast-paced world", "In today's digital age", "ever-evolving landscape", "Nestled in the heart of", "rich tapestry", "hidden gem", "extends far beyond", "cannot be overstated", "play a pivotal/crucial role", "sheds light on", "pave the way for", "undergoing a profound transformation", "stay ahead of the curve", "navigate the complexities of", "a double-edged sword", "One thing is certain", "In conclusion". Dutch: "In de huidige digitale wereld", "speelt een cruciale rol", "maakt de weg vrij voor", "een tweesnijdend zwaard", "Concluderend".

## 3. Context-sensitivity guardrail (avoid false positives)

A flagged phrase is a **style cue, never proof of authorship** and never a blind word ban:
- Slop Sans can flag ordinary human writing and miss synthetic text. Its passage score can disagree with its underlines, and a threshold calibrated on one dataset may not hold for another.
- **Keep literal and technical uses intact:** "Let that sink into the sand", "robust regression model", "unpack the archive", "the tapestry hung in the hall", "we had the jacket tailored", and "the fuse box is under the hood" are concrete and literal. Leave them alone.
- **Cut only filler and cliché framing:** Remove the phrase when deleting or simplifying it leaves the exact same facts in fewer, clearer words (for example: `"It's worth noting that this command deletes your database."` -> `"This command deletes your database."`).

## 4. Human UI copywriting rules

- **Name actions plainly:** Buttons describe what happens when clicked ("Roll random post", "Open Lab Map", "Search services", "Read notes").
- **Vary sentence length naturally:** Mix crisp short lines with occasional longer explanations, never repeating the same rhythm across every card.
- **Ground copy in real specifics:** Mention actual subjects, tools, constraints, and numbers from the real data instead of abstract promises.
- **Respect existing factual copy:** When redesigning a real site, preserve the owner's actual titles, dates, excerpts, and voice rather than replacing them with synthetic marketing fluff.

## 5. Two-pass edit workflow and local audit script

1. Draft the UI labels, headings, emails, or prose clearly for the surface.
2. Run the bundled offline cliché audit script on the draft before finalizing:
   ```bash
   python3 -I scripts/audit_slop.py path/to/draft.md
   printf "It's worth noting that we seamlessly integrate cutting-edge solutions.\n" | python3 -I scripts/audit_slop.py -
   ```
   The script checks English and Dutch clichés, adverb-verb and adjective-noun slop pairs, staged contrasts, template UI arrows, and em/en dashes with word-boundary matching so literal extensions (like "let that sink into the sand") are not misflagged.
3. Inspect every hit in context, rewrite genuine filler into direct specifics, and run one final read-aloud pass over every visible string (brand tagline, hero headline, nav items, buttons, empty states, section headers, footer).
4. Optional visual check for English drafts: try only non-sensitive text in the [Slop Sans editor](https://slopsans.context.dev) to see inline red underlines via OpenType `calt`. The project says drafts stay in the browser, but that is not an independent privacy audit. For confidential copy, use the bundled local script. Slop Sans is English-only and is not meant as a production site font.
5. Do not install a browser extension automatically as part of copy review. Inspect its current manifest and scripts first. The reviewed Slop Sans extension was sideloaded and injected into all URLs and frames, so the browser warned that it could read and change data on all sites. No network calls were present in the reviewed entry scripts, but the access remains broad.

## 6. Notes from the 2026-12-24 re-check

- Slop Sans scoring, verified in `dist/index.html` and `DESIGN.md`: 45+ words, first 160 words only, 8000 character cap, `ss03` is the default document score, `ss01` and `ss02` are separate scorers, and MiniLM (`neural.js`, 44 MiB) loads only when selected. The live editor is slopsans.vercel.app. The repo has no browser extension; check the manifest of any extension separately before trusting a "no network calls" claim.
- Anti-pendulum: do not replace one cliché with another. Banning "delve" and writing "plunge into the depths" is the same tell with worse rhythm.


## Files of this skill

When a step names one of these files, write it to that path first, in a folder of your own.

### `scripts/audit_slop.py`

~~~~~python
#!/usr/bin/env python3
"""Offline bilingual (EN/NL) AI-slop and style-cue auditor.

Read-only CLI that scans a file or stdin for high-precision AI writing clichés,
adverb-verb and adjective-noun slop pairs, staged contrasts, template UI arrows,
and em/en dashes. Flags are editing cues, never proof of authorship.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import asdict, dataclass
from pathlib import Path


@dataclass
class Hit:
    line: int
    column: int
    category: str
    match: str
    context: str


def _wb(pattern: str) -> str:
    return rf"(?i)\b(?:{pattern})\b"


# Word-boundary patterns with negative lookaheads where literal continuations differ
# (for example, "let that sink in" vs "let that sink into the sand").
RULES: list[tuple[str, re.Pattern[str]]] = [
    (
        "dash_crutch",
        re.compile(r"[\u2014\u2013]"),
    ),
    (
        "ui_arrow_crutch",
        re.compile(r"(?:->|\u2192)\s*$"),
    ),
    (
        "email_cliche_en",
        re.compile(
            _wb(
                "|".join(
                    [
                        r"i hope this (?:email|message|note) finds you well",
                        r"i trust you(?:'re| are) doing well",
                        r"wanted to take a moment to",
                        r"reaching out to explore",
                        r"(?:really|deeply|truly) resonated with (?:me|us)",
                        r"explore (?:potential )?synergies",
                        r"embark on this journey",
                        r"unwavering commitment",
                        r"unlock the full potential",
                        r"take your (?:business|team|skills) to the next level",
                        r"streamline your workflow",
                        r"(?:please )?don't hesitate to reach out",
                        r"(?:require|need) any (?:further|additional) assistance",
                        r"apologize for any inconvenience this may have caused",
                        r"(?:continued support and trust|patience and understanding)",
                        r"(?:i'm|i am|we're|we are) (?:incredibly |beyond )?(?:thrilled|excited|delighted|pleased) to (?:announce|share)",
                        r"stands as a testament|a testament to",
                        r"(?:a valuable|an invaluable) asset to",
                        r"make a meaningful impact",
                        r"fostering a culture of",
                        r"ensure a smooth transition",
                        r"every step of the way",
                        r"at your earliest convenience",
                        r"prompt attention to this matter",
                        r"looking forward to hearing from you soon",
                    ]
                )
            )
        ),
    ),
    (
        "social_cliche_en",
        re.compile(
            r"(?i)\b(?:"
            + "|".join(
                [
                    r"let that sink in(?!to\b)",
                    r"here(?:'s| is) the thing(?:\s+about|\s*[:,])",
                    r"nobody talks about",
                    r"here(?:'s| is) the kicker",
                    r"here(?:'s| is) why that matters",
                    r"the secret sauce",
                    r"(?:an absolute )?game[- ]changer",
                    r"supercharge your (?:productivity|workflow|content)",
                    r"transform the way (?:you|we)",
                    r"level up your",
                    r"stop scrolling",
                    r"here(?:'s| is) what i learned",
                    r"the (?:hard )?truth is\b",
                    r"spoiler alert\b",
                    r"hot take[,:]",
                    r"unpopular opinion[,:]",
                    r"let(?:'s| us) be honest[,:]",
                    r"what if i told you",
                    r"the results speak for themselves",
                    r"words can(?:'t|not) express",
                    r"small steps,\s*big (?:results|changes|impact)",
                    r"progress over perfection",
                    r"trust the process",
                    r"what a journey",
                    r"drop a comment if",
                ]
            )
            + r")\b"
        ),
    ),
    (
        "technical_cliche_en",
        re.compile(
            _wb(
                "|".join(
                    [
                        r"let(?:'s| us) (?:dive|take a deep dive) into",
                        r"before we dive in",
                        r"without further ado",
                        r"let(?:'s| us) break (?:it|this) down",
                        r"under the hood,",
                        r"here(?:'s| is) where the magic happens",
                        r"the beauty of this approach",
                        r"leverage the power of",
                        r"empowers developers to",
                        r"eliminates the need for",
                        r"it(?:'s| is) (?:worth noting|important to note) that",
                        r"a few key (?:considerations|takeaways)",
                        r"when it comes to\b",
                        r"a daunting task",
                        r"a plethora of",
                        r"at its core,",
                        r"in a nutshell,",
                        r"to put it simply,",
                        r"for the sake of simplicity",
                        r"with that out of the way",
                        r"let(?:'s| us) take a closer look at",
                        r"the best of both worlds",
                        r"does the heavy lifting",
                        r"the possibilities are endless",
                        r"and there you have it",
                    ]
                )
            )
        ),
    ),
    (
        "editorial_cliche_en",
        re.compile(
            _wb(
                "|".join(
                    [
                        r"in today(?:'s)? (?:fast-paced|digital) (?:world|age|era|landscape)",
                        r"(?:ever|rapidly)[- ]evolving landscape",
                        r"in the realm of",
                        r"nestled in the heart of",
                        r"a unique blend of",
                        r"(?:rich|vibrant|intricate) tapestry",
                        r"a hidden gem",
                        r"breathtaking views",
                        r"something for everyone",
                        r"whether you(?:'re| are) a seasoned",
                        r"extends far beyond",
                        r"cannot be overstated",
                        r"play(?:s|ed|ing)? (?:a pivotal|a crucial|an integral|a vital) role",
                        r"underscore(?:s|d)? the importance of",
                        r"shed(?:s|ding)? light on",
                        r"pave(?:s|d|ing)? the way for",
                        r"marks a turning point in",
                        r"undergoing a profound transformation",
                        r"stay ahead of the curve",
                        r"navigate the complexities of",
                        r"a double-edged sword",
                        r"delve(?:s|d|ing)? (?:deeper )?into",
                        r"one thing is certain",
                        r"in conclusion,",
                    ]
                )
            )
        ),
    ),
    (
        "slop_pair_en",
        re.compile(
            _wb(
                r"(?:seamlessly|effortlessly|strategically|holistically|proactively)\s+"
                r"(?:navigate|integrate|integrates|leverage|unlock|streamline|orchestrate|elevate|empower|harness|optimize|transform)"
                r"|"
                r"(?:holistic|comprehensive|transformative|cutting-edge|groundbreaking|seamless|unparalleled|game-changing|multifaceted)\s+"
                r"(?:framework|approach|ecosystem|solution|solutions|landscape|experience|integration|innovation|platform|strategy)"
            )
        ),
    ),
    (
        "staged_contrast",
        re.compile(
            _wb(
                r"it(?:'s| is) not (?:just )?about [^.,;\n]{2,40},\s*it(?:'s| is) about"
                r"|"
                r"het gaat niet (?:alleen )?om [^.,;\n]{2,40},\s*maar om"
            )
        ),
    ),
    (
        "cliche_nl",
        re.compile(
            _wb(
                "|".join(
                    [
                        r"in de (?:huidige|snel veranderende) (?:digitale )?wereld",
                        r"(?:voortdurend|snel) veranderend(?:e)? landschap",
                        r"het is belangrijk om op te merken dat",
                        r"het is het vermelden waard dat",
                        r"speelt een (?:cruciale|sleutel|vitale) rol",
                        r"naar een hoger niveau tillen",
                        r"naadloos (?:integreren|integreert|aansluiten|aansluit)",
                        r"moeiteloos (?:integreren|stroomlijnen|navigeren|ontsluiten)",
                        r"het volledige potentieel (?:benutten|ontsluiten)",
                        r"een unieke mix van",
                        r"een rijke mix van",
                        r"een verborgen parel",
                        r"maakt de weg vrij voor",
                        r"een tweesnijdend zwaard",
                        r"in een notendop,",
                        r"onder de motorkap,",
                        r"een solide basis voor",
                        r"aarzel niet om contact op te nemen",
                        r"ik hoop dat deze (?:mail|e-mail|bericht) je goed bereikt",
                        r"bij elke stap ondersteunen",
                        r"een blijvende indruk achterlaten",
                        r"concluderend,",
                    ]
                )
            )
        ),
    ),
]


def audit_text(text: str) -> list[Hit]:
    hits: list[Hit] = []
    for line_no, raw_line in enumerate(text.splitlines(), start=1):
        snippet = raw_line.strip()
        if len(snippet) > 120:
            snippet = snippet[:117] + "..."
        for category, regex in RULES:
            for match in regex.finditer(raw_line):
                hits.append(
                    Hit(
                        line=line_no,
                        column=match.start() + 1,
                        category=category,
                        match=match.group(0),
                        context=snippet,
                    )
                )
    hits.sort(key=lambda h: (h.line, h.column, h.category))
    return hits


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Audit English or Dutch text for AI writing clichés and style cues."
    )
    parser.add_argument(
        "path",
        help="File path to audit, or '-' to read from stdin.",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Emit results as JSON.",
    )
    args = parser.parse_args()

    if args.path == "-":
        text = sys.stdin.read()
    else:
        file_path = Path(args.path)
        if not file_path.is_file():
            print(f"Error: file not found: {file_path}", file=sys.stderr)
            return 2
        text = file_path.read_text(encoding="utf-8", errors="replace")

    hits = audit_text(text)
    if args.json:
        print(json.dumps([asdict(h) for h in hits], indent=2, ensure_ascii=False))
        return 0 if not hits else 1

    if not hits:
        print("OK: 0 style cues found.")
        return 0

    print(f"Found {len(hits)} style cue(s) (editing hints, not proof of authorship):")
    for hit in hits:
        print(f"  L{hit.line}:{hit.column} [{hit.category}] {hit.match!r} | {hit.context}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
~~~~~
