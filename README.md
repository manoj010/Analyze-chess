# Analyze-Chess

> **Why I Made This:** I wanted to analyze chess freely without any subscription, paywall, or move-review limits—so I built **Analyze-Chess**, a fast, 100% local desktop and web chess analysis tool powered by Stockfish 19 and an offline 12,000+ opening database.

Analyze-Chess lets you move both White and Black pieces freely, inspect live engine evaluations and top continuations, and practice over 12,000 openings offline—with zero subscriptions or accounts required.

---

## Features

- **Free Analysis Mode**: Move both White and Black pieces legally (drag-and-drop or click-to-move, including castling, en passant, and pawn promotion).
- **Live Stockfish 19 Analysis**: Vertical evaluation bar, best-move arrow, configurable search depth (`6–35`), and top `MultiPV` candidate lines (`1–5`).
- **Starting Side & Menu**: Choose **White** or **Black** at the bottom of the board and pick between **Practice / Analyze** and **Openings** modes.
- **12,000+ Openings & Practice Drills**:
  - Automatic live opening name detection as you play moves.
  - Searchable openings directory with **Load** and **Practice** modes.
  - Interactive practice drills with opponent auto-replies, **Hint** arrows, local progress saving (**`✓ Done`** badges), and **Repractice** mode.
- **Shared Architecture**: Single React UI powering both the **React Web App** and the **Electron Desktop App** (packaged into a standalone Windows `.exe`).

---

## Tech Stack (What Is Used)

- **Chess Engine**: [Stockfish 19](https://stockfishchess.org/) (`stockfish-windows-x86-64-universal.exe` via UCI)
- **Chess Logic**: [`chess.js`](https://github.com/jhlywa/chess.js)
- **Frontend UI**: React 19 + Vite
- **Desktop Wrapper & Packaging**: Electron 35 + `electron-builder`
- **Opening Database**: [`omuryanikoglu/eco.json`](https://github.com/omuryanikoglu/eco.json) (`ecoA.json`–`ecoE.json`)
- **Local Persistence**: `progress.json` in Electron `userData` (Desktop) & `localStorage` (Web), behind a single storage adapter (`apps/web/src/storage/progressStorage.js`)

---

## Folder Structure

```text
D:\chess\
├── package.json              # Root scripts & electron-builder config
├── apps/
│   ├── web/                  # Shared React + Vite web application
│   │   ├── public/           # Static logo SVG & ecoA..E.json opening files
│   │   └── src/              # React components, engine adapter, storage adapter
│   └── desktop/              # Electron main process, preload IPC, and app icons
├── packages/
│   └── shared/               # Shared UCI, opening, and SVG piece utilities
├── stockfish/                # Stockfish 19 binary (place executable here)
└── dist/                     # Packaged Windows executable output
```

---

## Getting Started

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Place Stockfish binary** (for Desktop analysis):
   Put `stockfish-windows-x86-64-universal.exe` inside `stockfish/`.
3. **Run**:
   - **React Web App**: `npm run dev:web`
   - **Electron Desktop App**: `npm start`
   - **Build Windows `.exe`**: `npm run build`
