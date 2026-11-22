# Official Tibia fansite research

> **Superseded source notes (2026-11-22).** This is a dated record and is kept as written. Under the owner's source
> standard of 2026-11-22, TibiaData, TibiaWiki and TibiaMaps are the only external sources Tibia Foundry uses or cites;
> any other site this record names as a source, reference or calculator check is no longer cited anywhere on the site
> or in `website/src/formulas.json`. Current sources: `website/ATTRIBUTION.md`.

**Research date:** 17 November 2026, 23:20–00:40 US Eastern (18 November 2026 UTC).
**Source of truth:** https://www.tibia.com/community/?subtopic=fansites – read live in the in-app browser (Chromium) on the research date.
**Cross-check:** TibiaData API `GET https://api.tibiadata.com/v4/fansites` (timestamp 2026-11-18T04:25:33Z) – identical list.

| | Count |
|---|---:|
| Promoted Fansites | **19** |
| Supported Fansites | **13** |
| Total researched | **32 of 32** |

## How each site was checked

| Method | What it means here |
|---|---|
| **Headless capture** | `research/tools/capture_fansites.py` (Playwright, Chromium 140 user agent): home page at 1440×900 and at 390×844 (phone, touch, 2× DPR), up to three internal pages chosen from the site's own navigation (tools, calculators, guides and statistics first), viewport and full-page screenshots, and a JSON record of title, language, navigation, footer text, search fields, fonts, colours, horizontal overflow, consent banners and ad markers. |
| **Visual review** | Every desktop and phone screenshot was looked at (contact sheets `research/sheets/desk-1…6.jpg`, `phone-1…4.jpg`). |
| **In-app browser** | Sites that refused the headless browser were opened in the desktop app's own browser; text and structure were read from the live page. Screenshots from that browser are not saved as files. |
| **Secondary sources** | Only where a site could not be opened at all: the official directory entry and indexed search results. Marked as such. |

Human-verification (CAPTCHA) pages were **not** bypassed.

Screenshots (outside the public repository, because they show other people's copyrighted sites):
`F:\Users\Rocky\Desktop\TibiaFoundry_Master\Work_Redesign\research\fansites\<slug>\` – `home-desktop-view.jpg`, `home-desktop-full.jpg`, `home-phone-view.jpg`, `home-phone-full.jpg`, `page1…3-desktop-*.jpg`, `page1…3-phone-view.jpg`, `record.json`.

## Inventory

Abbreviations: **P** Promoted, **S** Supported. "Phone overflow" is the page's scroll width at a 390 px viewport.

| # | Fansite | Class | URL | Access | Method | Branding | Navigation | Mobile | Core features | Strongest ideas | Weaknesses | Takeaway for Tibia Foundry | Screenshots |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | GuildStats.eu | P | https://guildstats.eu/ | Accessible | Headless + review | Dark painted landscape hero, gold-green logo, Inter type | Mega-menus (General, Characters, Guilds, Tools, Other) + global search + 5 language flags | Collapses to a hamburger; **474 px scroll width at 390 px** (horizontal overflow) | Character/guild/world/boss statistics, calculators, polls, newstickers, donor list, lottery | Search box first; live counters (players online, guilds, exp yesterday) give a reason to return | Heavy (Google ads on home and boss pages, 13 ad markers on home); dense; overflow on phones | A single search entry point and one honest live number ("players online") on the home page | `guildstats-eu/` |
| 2 | Hunt-Analyser.com | P | https://www.hunt-analyser.com/ | Accessible | Headless + review | Painted fantasy hero, Oxanium display type, warm parchment card on dark art | 7 items incl. "Pricing", sign-in, strong orange CTA | Clean single column; menu behind a button | Hunt session tracking, public hunts, creature analysis, loot split; freemium | Clear promise in one line ("Your Tibia hunts, mastered."), credits TibiaData and wikis in the footer | Marketing-heavy ("#1 … 8k+ hunters" claims), account required for the main value | Credits to data providers in the footer; a one-sentence value proposition |
| 3 | NabBot | P | https://nabbot.xyz/ | Accessible | Headless + review | Purple brand, Montserrat, mascot, very clean | 2 visible items + menu (Stats, Community, Help, About) | Good; no overflow | Discord bot: character lookups, level/death tracker, calculators (docs: blessings, skills, stamina, stats) | Focused hero with one action; "Returning to Tibia? See what changed" guide – a smart return-visitor entry | Little content for non-Discord users | A "what changed since you last played" idea (roadmap) |
| 4 | PortalTibia.com.br | P | https://portaltibia.com.br/ | **Inaccessible** | Headless (403) + in-app browser (Cloudflare human check, not bypassed) + secondary | – (not observed) | – | – | Directory: "Active Tibia Forum. Huge archive of news and texts." Search results show long-form interviews with CipSoft staff | – | – | None drawn from first-hand observation | `portaltibia-com-br/` (challenge page only) |
| 5 | Rookie.com.pl | P | https://rookie.com.pl/ | Accessible | Headless + review | Muted green-grey on a painted background, script logo, PL/EN switch | 9 icon-labelled items (Blog, Library, Forums, Users, Rookstat, Calculators, Images, Fansite Item, Account) | Usable; consent banner | Rookgaard knowledge, blog, forum, statistics, calculators | Boosted creature carousel at the top; tag chips and filters for articles | Low contrast text on the painted background | Chips/filters for long lists; keep contrast high over decoration |
| 6 | Tibia Live | P | https://tibia.live/ | Accessible | Headless + review | Tavern artwork, phone mock-up, green CTA | 3 items (Home, Features, Download) | Good | Android app: tracking, notifications, calculators | App landing page that shows the app itself | Little to do on the website | Show the desktop app in use, with one clear download action |
| 7 | Tibia.Fandom.com (TibiaWiki) | P | https://tibia.fandom.com | Partially accessible | Headless desktop 403; headless phone loaded; in-app browser | Fandom chrome, dark red wiki header | Very deep navigation (Quests, Creatures, Weapons, Equipment, Vocations…), search | Phone version loads; large third-party ads above content | ~20,000-page wiki; calculators page lists Character Stats, Skills, Armor, Loot, True Damage Taken; boosted creatures and Rashid on the main page | Comprehensive reference; "This month's events" and "Boosted creatures" on the main page | Generic Fandom ads (unrelated products) dominate on phones | Daily facts (boosted, Rashid) are a proven reason to return; never place third-party ads above content |
| 8 | TibiaDraptor | P | https://tibiadraptor.com/ | Accessible | Headless + review | Dark app UI, Roboto, red-gold logo | Persistent left sidebar with icons (Achievements, Bestiary, Bosstiary, Charms, Mounts, Outfits, Quests, Titles, Challenges, Map) | Sidebar becomes a drawer | Progress trackers for every collection system, multi-character, challenges | Icon + label sidebar scales to many tools; boosted creature/boss cards with progress | Most value needs an account | Icon + label lists for many tools (used for the phone menu) |
| 9 | TibiaDuality.com | P | https://tibiaduality.com | Accessible | Headless + review | Pink/purple illustrated mascots (dog and cat) | Long dropdown menu, 80 links; on phones a `<select>` "MENU" | No overflow, but navigation is a native select | PvP guides, feature and quest guides, Exiva challenges | Strong, memorable mascot identity | Menu in a select box; heavy illustration before content | Identity can come from one original visual idea |
| 10 | TibiaFanart | P | https://www.tibiafanart.com/ | Accessible | Headless + review | Bold painted logo, full-bleed art | Two rows of uppercase links | Usable | Fan art galleries, artists, contests, interviews | Art-first layout suits its purpose | 16,700 px long home page; uppercase menu | Keep the home page short; let the content type decide the layout |
| 11 | TibiaGoals.com | P | https://www.tibiagoals.com | Accessible | Headless + review | Pastel sky, unicorn logo, Blogger template | Uppercase bar | **Not responsive** (`width=1100` viewport; 1500 px scroll width) | Daily goals, riddles, interviews | Daily riddle = daily reason to visit | Not usable on phones; 32,000 px page | Mobile-first is a real differentiator among fansites |
| 12 | TibiaHome.com | P | https://tibiahome.com/ | Accessible | Headless + review | Painted seasonal hero, Playfair Display headings, gold on black | Uppercase menu with dropdowns; phones get a hamburger | Usable | House decoration tutorials, store, contests | Seasonal artwork keeps it fresh; discloses donations in Tibia Coins in the footer | Large hero before content | Transparent monetisation statement in the footer |
| 13 | TibiaLife.com.br | P | https://www.tibialife.com.br/ | Accessible | Headless + review | Purple gradient, Manrope, news cards | Mega-menu with 62 links, search | Good; search on top | News, tutorials, curiosities, hunts and quests | Search first on phones; card carousel for news | Very long menus | Search-first header on phones |
| 14 | TibiaMagazine.com.ve | P | https://www.tibiamagazine.net | Accessible | Headless + review | Magazine masthead, panther mascot, pink | Script-style menu | Hamburger + search | Magazine articles, Xena's challenges, contests | Magazine framing gives editorial identity | Script menu hard to read | – |
| 15 | TibiaMaps.io | P | https://tibiamaps.io/ | Accessible | Headless + review | Simple blog layout, painted header strip | 7 tabs (Blog, Map, Downloads, Guides, Tools, Contribute, Donate) | Collapsed "Show navigation" | Fully explored map viewer, map data downloads, guides, tools (e.g. item price fixer), open data on GitHub | Few, honest tabs; "explored tiles" counter in the footer; open data | Plain visual design | Open data and honest progress figures build trust |
| 16 | TibiaQA.com | P | https://www.tibiaqa.com/ | Accessible | Headless + review | Q2A layout, teal and dark slate | Icon toolbar | Usable, but a **clickbait finance ad** ("Smart ways seniors are earning extra money") filled the first phone screen on the research date | Questions and answers, contribution system | Q&A answers niche questions | Unsuitable third-party ads for a young audience | Do not use uncontrolled ad networks (Fansite Agreement: ads must suit minors) |
| 17 | TibiaRoute.com | P | https://TibiaRoute.com | Accessible | Headless + review | Dark UI, orange accent, Roboto, icon rail | Left icon rail + 4 groups (Places, Tools, Community); "Today boosted" and "Active events" in the header | Good | Hunting places, charm/boss places, fiendish map, bestiary/bosstiary trackers, 8 calculators, Discord bot | "Today boosted" in the header; calculators with **share links**; loot splitter | Some pages wider than phones (imbue 414 px, wheel 914 px) | Daily facts in the header; shareable calculator links (roadmap) |
| 18 | TibiaWiki.com.br | P | https://www.tibiawiki.com.br | Partially accessible | Headless home; internal pages 403 | MediaWiki with a wizard logo | Long sidebar, search | **Not responsive** (`width=1000`) | Portuguese wiki (16,000+ pages), calculators (exercise, blessing, XP bonus, Hot Cuisine, experience, skills, charms) | Calculators index page; server-save countdown in the content | 11 ad markers on the home page, video ads, overlays covering content | Utility (countdown) inside content; ads that cover content are an anti-pattern |
| 19 | TibioPedia.pl | P | https://tibiopedia.pl | Partially accessible | Headless + review | Night-castle splash with an open book (language/layout chooser) | Splash "Enter" page before content | Phone layout loads after entry; 519 px scroll width | Forum, boss statistics, guides, screenshots, update archive | Atmospheric original art | Splash page blocks the first visit; overflow on phones | Never put a gate in front of content |
| 20 | BomDiaTibia.com | S | https://www.bomdiatibia.com/ | Accessible | Headless + review | Gold-on-dark game UI, "10 anos" badge, Barlow | 7 gold pill menus; side rail with Rashid, boss of the day, item, imbuements | Usable | News, newsticker, rankings with filters, guides, guild scanner, character compare, alerts | Side rail of daily facts (Rashid, boss of the day); ranking filter on the home page | Busy; many competing panels | A "Today in Tibia" panel is expected by players – keep it small |
| 21 | ElPodcastibiano.com | S | https://www.elpodcastibiano.com | Accessible | Headless + review | Orange gradient, illustrated hosts | Black bar menu | Usable | Spanish podcast, news, contests | Personality-driven branding | Generic blog template | – |
| 22 | FooTibia.com | S | https://footibia.com/ | Accessible | Headless + review | Clean cream page, framed in-game card art | 9 plain links | Good | Football league: standings, teams, cards, rulebook | Footer statement "Tibia-supported fansite …" with CipSoft attribution | Times New Roman default | Plain, readable footers work |
| 23 | TibiCam.com | S | https://tibicam.com | Accessible | Headless + review | Minimal white UI | 4 links + search first | Excellent | Catalogue of 4,400 old TibiCam recordings, search, voting | Search is the first element; data table that works on phones | – | Search-first, minimal chrome for data pages |
| 24 | Tibia-Statistic.com | S | https://www.tibia-statistic.com/ | **Inaccessible** | Headless 403 + in-app browser (stuck at Cloudflare check) + secondary | – | – | – | Directory: "Stats for bosses, houses and more. World analytics. Player statistics." | – | – | None from first-hand observation | `tibia-statistic-com/` (challenge page only) |
| 25 | TibiaDaily.com | S | https://tibiadaily.com | Accessible | Headless + review | **Newspaper on parchment**: EB Garamond, Grenze blackletter masthead, calendar sidebar | Small-caps rubric menu | Good | News, gossip, quests, tips, bosses; Tibia calendar with server-save countdown | The most convincing "medieval but readable" look; clear "unofficial fansite, not affiliated with CipSoft" footer | Small type in places | Parchment works when text stays large and high-contrast; a calendar/countdown is useful |
| 26 | TibiaData.com | S | https://tibiadata.com | Accessible | Headless + review | Bootstrap, blue header | 7 links | Good | The JSON API Tibia Foundry uses; docs, status, blog | Clear docs and changelog | – | Credit and link (already done) |
| 27 | TibiaDecorations.com | S | https://tibiadecorations.com | Accessible | Headless + review | Fairy logo, watercolour | Uppercase menu, 41 links | Usable | Decoration articles, galleries, items guides | Rich galleries | 17,000 px home page | – |
| 28 | TibiaEvents.com | S | https://tibiaevents.com | Accessible | Headless + review | Neon cartoon, Playfair | Icon menu, member area | **461 px scroll width at 390 px** | Events, contests, forum, groups | Community activity | Cookie banner covers content; overflow | Avoid banners that cover content |
| 29 | TibiaLight.com | S | https://www.tibialight.com/ | Accessible | Headless + review | **Pixel/stone game-UI**: carved buttons, gold, painted characters | Stone-button menu | **Not responsive** (`width=980`) | Fan lore, tools (e.g. Echo Raids helper), Discord bot | Strongest "Tibia client" look; boosted boss/creature badges | Desktop-only layout; small text on texture | Stone/pixel framing is recognisable – use it on frames, not on text |
| 30 | TibiaMisterios.com.br | S | https://www.tibiamisterios.com.br | Accessible | Headless + review | Dark painted hero, Cinzel headings, gold | Icon menu; **tool grid with pixel item icons** (Character, Split Loot, Spells, Highscores, Kill Stats, NPCs, Guilds, Houses, Worlds) | Good | Mysteries and history, bestiary, tools | The tool grid with one game icon per tool is instantly scannable | 3 ad markers | Icon tiles for every tool (applied with original pixel icons) |
| 31 | TibiaVip.app | S | https://tibiavip.app/ | Accessible | Headless home; internal pages 403 | Bootstrap admin layout, crown logo | Left sidebar (Worlds, Players, Tracker Tools, Char Bazaar, Guilds, Houses, Bosses, Map, Lottery) | Usable | Statistics, trackers, lottery, Twitch bot | **States its monetisation openly** (VIP for 25 Tibia Coins removes ads); "Today is … Rashid is in …" | Ads (6 markers); admin-template look | Plain-language monetisation disclosure |
| 32 | TibiaWars.eu | S | https://www.tibiawars.eu | Accessible | Headless + review | Dark red game UI, custom "TibiaMartel" display font | Top bar + search (Ctrl+K) | Good | Live war tracking, alliance wars, hall of fame | **Analytics consent**: "Analytics stays off until you accept" (Google Analytics), cookie settings link | Long phone page (14,700 px) | Clear analytics choice for visitors (applied as an opt-out on the Legal page; see the compliance audit) |

### Inaccessible or partially accessible
- **PortalTibia.com.br** and **Tibia-Statistic.com**: Cloudflare human-verification page in both the headless and the in-app browser; not bypassed. Only the directory entry and search results were used (search results mention long-form interviews with CipSoft staff on PortalTibia).
- **TibiaWiki (Fandom)**: blocked for the headless desktop browser, available on the headless phone browser and in the in-app browser.
- **TibiaWiki.com.br** and **TibiaVip.app**: home pages accessible, internal pages blocked (403) for the headless browser.
- **TibioPedia.pl**: a splash page ("Wejdź / Enter") in front of all content; the capture recorded the splash.

## Cross-site synthesis

**What makes a site feel like Tibia while staying modern.** The convincing examples (TibiaDaily, TibiaMisterios, TibiaRoute, TibiaDraptor) keep the game's character in a few places – a masthead, frames, gold accents, game or pixel icons – and keep the reading surface plain and high-contrast. Sites that put texture or painted art behind text (TibiaLight, Rookie, TibioPedia) lose readability and usually also phone support.

**Dense data.** The best data pages (TibiCam, TibiaRoute, GuildStats) put a search or filter first and show results as plain tables; the worst wrap data in decoration or push it below a hero.

**Navigation that scales.** Icon + label lists (TibiaDraptor sidebar, TibiaMisterios tool grid, TibiaRoute icon rail) scale to dozens of tools; flat uppercase bars with 40–80 links (TibiaDuality, TibiaDecorations, TibiaLife) do not.

**Daily facts are the common return hook.** Boosted creature/boss, Rashid's location, server save and events appear on BomDiaTibia, TibiaRoute, TibiaVip, TibiaWiki and TibiaDaily – players expect them.

**Mobile.** 6 of the 30 sites that loaded are not usable on a phone (fixed 980–1100 px layouts or horizontal overflow: GuildStats, TibiaGoals, TibiaWiki.com.br, TibioPedia, TibiaEvents, TibiaLight). A fully mobile-first site is still a differentiator.

**Footers that feel complete** (FooTibia, TibiaDaily, Hunt-Analyser, TibiaWars) combine: what the site is, CipSoft attribution and non-affiliation, data credits, privacy/cookie links and contact.

**Recurring weaknesses to avoid.** Uncontrolled ad networks (finance clickbait on TibiaQA, video and retail ads over TibiaWiki.com.br content), splash/gate pages, banners covering content, very long home pages (13,000–42,000 px), menus inside `<select>` elements, low-contrast text on images.

**Monetisation transparency examples.** TibiaHome (donations in Tibia Coins), TibiaVip (VIP for Tibia Coins removes ads), TibiaMaps.io (Donate tab), GuildStats (donors list).

## How the research changed Tibia Foundry

| Finding | Applied in the redesign |
|---|---|
| Search-first headers (TibiCam, GuildStats, TibiaLife) | Character search is the first interactive element of the home page, in the header from 1280 px and at the top of the phone menu |
| Daily facts bring players back (BomDiaTibia, TibiaRoute, TibiaWiki) | "Today in Tibia" panel on the home page: boosted creature, boosted boss, players online – all live, nothing invented |
| Icon tiles for tools (TibiaMisterios, TibiaDraptor) | Original 16×16 pixel icons in stone tiles on every tool card, the hub and the phone menu |
| Medieval but readable (TibiaDaily) vs texture behind text (TibiaLight) | Stone and battlements only on the header/footer frame; parchment panels carry plain high-contrast text (WCAG AA checked) |
| Many sites fail on phones | Mobile-first layouts, checked at 320–1920 px with zero page overflow |
| Long home pages | Home trimmed to six focused sections; the phone page shrank after removing duplicate feature cards |
| Complete footers (FooTibia, TibiaDaily, TibiaWars) | Footer with purpose, tagline, creator and email, six profiles, grouped links, data credits, CipSoft links, Tibia Rules, legal page, dynamic year |
| Analytics consent (TibiaWars) and monetisation statements (TibiaVip, TibiaHome) | Legal page: "Money and advertising" (none) and "Privacy and statistics" with a statistics opt-out |
| Uncontrolled ads (TibiaQA, TibiaWiki.com.br) | No ads; documented as a rule in the compliance checklist |
