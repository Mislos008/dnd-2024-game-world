# Notice

**Unofficial fan project.** This app is not affiliated with, endorsed, sponsored or approved by
Wizards of the Coast. It is compatible with fifth edition (5E 2024 rules).

## What this repository contains

| Part | Licence | Notes |
|---|---|---|
| Application code, UI texts, docs | MIT, © 2026 Mislos | `LICENSE` |
| `seed/content.json` | CC-BY-4.0 | SRD 5.2.1 by Wizards of the Coast LLC and Open5e Core Concepts, converted by `tools/open5e`; plus an original trinket table (MIT) |
| `seed/packs/*.json` | OGL 1.0a / CC-BY-4.0 / ORC | open third-party books via Open5e – see `seed/SOURCES.md` and `LICENSE-OGL.txt` |
| `seed/books/srd.pdf` | CC-BY-4.0 | unmodified official SRD 5.2.1 PDF by Wizards of the Coast LLC |
| `app/vendor/pdfjs` | Apache 2.0 | PDF.js 3.11.174 |

**Not included:** any text, tables or artwork from non-open books (Player's Handbook, Dungeon Master's Guide,
Monster Manual or others). The character sheet contains rules-automation hooks keyed by feature names
(for example a feat or subclass that is not in the SRD); they contain no text from those books and only
activate if you add such content to your own installation yourself.

## SRD 5.2.1 attribution

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast
LLC, available at <https://www.dndbeyond.com/srd>. The SRD 5.2.1 is licensed under the Creative Commons
Attribution 4.0 International License, available at <https://creativecommons.org/licenses/by/4.0/legalcode>.

## Open Game License

Content in `seed/packs/` marked as OGL 1.0a is Open Game Content used under the Open Game License v1.0a;
the full licence text and Section 15 copyright notices are in [`LICENSE-OGL.txt`](LICENSE-OGL.txt).

## ORC License

ORC NOTICE: This product is licensed under the ORC License, located at the Library of Congress at TX 9-307-067,
and available online at various locations including koboldpress.com/orclicense and others. All warranties are
disclaimed as set forth therein. (Applies to the Black Flag Reference Document content in `seed/packs/bfrd.json`.)
