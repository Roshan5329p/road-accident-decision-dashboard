# SafeCorridor · Road Accident Analysis & Decision-Support Dashboard

A dark-mode (`#0B0F19`) road safety analytics and policy simulation dashboard built with **React 19**, **Vite**, **TypeScript**, **Tailwind CSS v4**, **Apache ECharts**, **Deck.gl**, **MapLibre GL**, and **Motion (`motion/react`)**, backed by a Python ETL pipeline for real-world datasets.

## Features

- **Scroll-Driven 3D Hero (`ScrollHero.tsx`):** `350vh` sticky `<canvas>` scrubbing through 114 crossfaded WebP corridor frames (`public/frames/frame_0001.webp`–`frame_0114.webp`) at 60 FPS via `requestAnimationFrame`, with an animated 3D LiDAR highway fallback canvas and 3 sequential KPI callouts (20%, 55%, 85%).
- **Floating Animated Navbar (`Navbar.tsx`):** Glassmorphic top navigation with `motion/react` `layoutId` spring tracking across *Overview*, *Blackspot Map*, *Risk Flow*, *Policy Simulator*, and *Research*.
- **Global Cross-Filter Bar (`FilterBar.tsx`):** Interactive filtering by Severity (`Fatal` `#EF4444`, `Serious` `#F59E0B`, `Slight` `#64748B`), Road Type, Weather/Lighting, and Vehicle Type.
- **Core Visualisations (`src/components/charts/`):**
  - **Geospatial Blackspot Map (`BlackspotMap.tsx`):** `DeckGL` + `react-map-gl/maplibre` on free CartoDB Dark Matter tiles with a spring-animated toggle between `HexagonLayer` and `HeatmapLayer`.
  - **Compound Risk Sankey (`RiskSankey.tsx`):** 5-stage Apache ECharts flow (`Time Bucket → Weather/Lighting → Road Type → Vehicle Type → Severity`).
  - **24-Hour Radial Clock (`RadialClock.tsx`):** Polar coordinate heatmap comparing Weekday vs. Weekend crash risk.
  - **4-Quadrant Severity Scatter (`SeverityQuadrant.tsx`):** Plots Total Accidents vs. `Severity Index = ((3 × Fatal) + (2 × Serious) + (1 × Slight)) / Total`.
- **Decision-Support Modules (`src/components/panels/`):**
  - **What-If Policy Simulator (`PolicySimulator.tsx`):** Interactive policy sliders with spring odometer counters (`RollingNumber`) for Projected Lives Saved and Estimated Economic Cost Saved (`₹ Crores`).
  - **Evidence-to-Action ScienceDirect Bridge (`ResearchBridge.tsx`):** Ranks matching peer-reviewed engineering countermeasures dynamically against active filters.

## Local Development

```bash
npm install
npm run dev
npm run build
```

> **Windows PowerShell note:** If script execution policy blocks `npm.ps1`, run `npm.cmd install`, `npm.cmd run dev`, and `npm.cmd run build`.

## Real-Data Python ETL (`etl/`)

1. Copy `etl/.env.example` to `etl/.env` and add your `DATA_GOV_API_KEY`, `DATA_GOV_RESOURCE_ID`, and `SCIENCEDIRECT_API_KEY`.
2. Optionally place a UK STATS19 / NYC Open Data CSV at `etl/raw_crashes.csv`.
3. Install Python dependencies and run the ETL pipeline:

```bash
pip install -r etl/requirements.txt
python etl/fetch_real_data.py --all
```
