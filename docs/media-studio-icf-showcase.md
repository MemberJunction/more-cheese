# International Cheese Federation (ICF) — Media Studio Showcase

> **Flagship `MJ Media` Library & Media Studio examples** (`Image Production`, `Video Production`, and `Audio Production`) seeded into the **`ICF Media Productions`** Library collection and viewable directly in **Media Studio** (`/app/media-studio`) — shipping with **real, compact, locally staged playable media assets** (`PNG`, `1280×720 H.264/AAC MP4`, `-16 LUFS MP3`, `peaks.json`, and synced WebVTT captions), Brand Kit alignment (`#1E3A5F` Heritage Navy, `#C8922A` Gruyère Gold, `#FBF8F1` Cream Parchment), `MJ: Artifact Renditions` + `MJ: Files` binary storage, 1-click Render CTAs for unrendered drafts, normalized `ImageRegion` and `TimelineRange` `@Agent` comments, and playable inline MJ Docs embedding.

---

## Included ICF Media Productions (`metadata/artifacts/.media-productions.json`)

| Artifact | Type | Pre-Rendered Playable Deliverables (`data/media-studio/`) | Key Highlights |
|---|---|---|---|
| **ICF 2026 Madison Summit Hero Poster** | `Image Production` | 3 crisp `1280×720` PNG variants (`icf-summit-poster-var-a.png`, `var-b.png`, `var-c.png`) wired to `MJ: Artifact Renditions` + `MJ: Files` | Multi-turn prompt lineage (`iter-01` → `iter-02`), 3 selectable & side-by-side comparable variants, ICF Brand Kit constraints, and `ImageRegion` contrast/crest pins |
| **ICF Q4 Artisan Export Outlook** | `Video Production` | `31.1s` `1280×720` H.264/AAC narrated MP4 (`icf-q4-artisan-export-outlook-16x9.mp4`), PNG poster, and synced WebVTT captions (`icf-q4-artisan-export-outlook.vtt`) | 4 per-beat slotted `MJVideo.OnFrame(t)` modules (Title Hero, `+14.6% YoY` KPI Strip, Claire Dubois Pull Quote, Madison 2026 CTA), governed data bindings, narration lines, and `TimelineRange` comments |
| **ICF Weekly Market & Cooperative Briefing** | `Audio Production` | `39.0s` `-16 LUFS` multi-speaker narrated MP3 (`icf-weekly-cooperative-briefing.mp3`), 160-bar `peaks.json`, and synced WebVTT captions (`icf-weekly-cooperative-briefing.vtt`) | 4-chapter briefing (**Claire Dubois** & **Marguerite Ashdown**), standalone FFmpeg audio pipeline (zero Chromium), interactive waveform player, synced transcript, and `TimelineRange` producer notes |

---

## Seeding Pre-Rendered Assets into Any More Cheese Database

`scripts/build-demo-db.sh` runs `scripts/seed-media-studio-assets.mjs` automatically after linking showcase artifacts. To seed or refresh the pre-rendered ICF media renditions against an existing database (without touching external accounts or Inbox settings):

```bash
node scripts/seed-media-studio-assets.mjs --mj /path/to/MJ
```

The script is fully idempotent: it stages the compact assets under `${STORAGE_LOCAL_ROOT:-~/.memberjunction/storage}/media-studio/icf/`, activates MJ's built-in `Local File System` storage provider with an `ICF Local Media Storage` account and read permissions, upserts the `9` `MJ: Files`, `5` `MJ: Artifact Renditions`, and `4` `MJ: File Entity Record Links` sidecar rows, and updates the 3 `MJ: Artifact Versions` and their `MJ: Artifact Version Attributes` (`status = 'Rendered'`, `posterFileID`, `durationSeconds`).

---

## Media Studio UX & 1-Click Render Workflow

- **Explorer Application**: Open **Media Studio** at `/app/media-studio` (`Productions`, `Brand Kits`, `Archetypes`), or jump straight from **Library** via **`Open in Media Studio`** / **`Render in Media Studio`**.
- **Truthful Status Badges**: Productions display **`Rendered`** only when a real playable `MJ: Files` rendition or inline track is attached. Newly created or unrendered productions show **`Draft`** alongside a prominent primary-leftmost **`▶ Render Video` / `▶ Render Audio` / `✨ Generate Image`** button directly inside the empty stage (or **`▶ Render in Media Studio`** inside Library).

---

## Live `MJExplorer` `@2x` Gallery

### 1. Unified Library — `ICF Media Productions` Collection & Creation Starters

![Unified Library showing Image Production, Video Production, and Audio Production creation starters and the ICF Media Productions collection](./images/media-studio/01-library-media-cards.png)

### 2. Image Production Studio — `ICF 2026 Madison Summit Hero Poster`

![Image Production Studio showing ICF 2026 Madison Summit Hero Poster with ICF Brand Kit badge, numbered ImageRegion pins, 3-variant gallery, and Region @Agent Comments](./images/media-studio/02-image-production-studio.png)

### 3. Video Production Studio — `ICF Q4 Artisan Export Outlook`

![Video Production Studio showing ICF Q4 Artisan Export Outlook 16:9 H.264 player, ICF Brand Kit badge, Timecode @Agent Comments, and Linked Sources](./images/media-studio/03-video-production-studio.png)

### 4. Audio Production Studio — `ICF Weekly Market & Cooperative Briefing`

![Audio Production Studio showing ICF Weekly Market and Cooperative Briefing with -16 LUFS MP3 waveform player, multi-speaker transcript, 4 chapters, and Timecode @Agent Comments](./images/media-studio/04-audio-production-studio.png)

### 5. Governed 1-Click Publish & `MJ: Artifact Renditions` Governance

![Governed 1-click Publish Image modal showing MJ Storage PNG output metadata, audience, sources, estimated cost, and Restricted-Data Governance disclosure](./images/media-studio/05-publish-renditions-modal.png)

### 6. Inline Playable Media Embed Inside an ICF MJ Document

![MJ Document showing live inline Playable Media Video Production embed with ICF Brand Kit badge and Document Outline](./images/media-studio/06-doc-slide-media-embed.png)

---

## Companion ICF Visual & Workflow Showcases

- **[ICF Diagrams, Editable Custom ERDs & Live Data-Bound Org Charts Showcase](diagrams-editable-erd-live-data-showcase.md)** — `ICF Architecture & Live Diagrams` collection (`ICF Core Domain Editable ERD` + `ICF Leadership & Standards Committee Live Org Chart` with viewer-scoped RLS+FLS) and React 19 parity
- **[ICF Flagship MJ Workflows Guide (`MC-1`–`MC-6`)](WORKFLOWS_SHOWCASE_GUIDE.md)** — Workflow-IS-A-Diagram orchestration built on the same `@memberjunction/diagram-core` engine
