# Searchless Library — The Library Without a Search Bar

Industry Project | Fontys ICT × AmeXio

## Project Overview

Searchless Library is an exploratory digital library project that investigates how people could discover books, workshops, events and other library offerings without relying on a traditional search bar.

The project explores alternative ways of discovering content through visual exploration, interactive navigation, themes and unexpected discoveries.

## Project Challenge

How can people in 2035 discover, find and use what the public library offers when the traditional search bar is no longer the main entry point?

## Project Goals

- Explore alternative ways of discovering library content.
- Encourage curiosity and unexpected discoveries.
- Make different library offerings more visible.
- Explore interactive and visual navigation.
- Consider accessibility, inclusivity and freedom of choice.
- Develop, test and improve interactive prototypes.

## Live Prototypes & Iterations

Different prototypes were developed throughout the project to explore and improve the discovery experience.

| Version | Live demo |
|---|---|
| Iteration 1 — Interactive Discovery Map | [View prototype](https://searchlesslibraryiteration1.netlify.app/) |
| Iteration 1 — Branching Discovery | [View prototype](https://searchlesslibraryiteration1.netlify.app/branching) |
| Additional exploration | [View prototype](https://spectacular-cobbler-76000c.netlify.app/) |
| Iteration 3 | [View prototype](https://amexioiteration3.netlify.app/) |
| Proof of Concept | [View prototype](https://amexiopoc.netlify.app/) |

## Concepts in This Repository

### 01 — Interactive Discovery Map

A visual discovery experience where users explore library offerings through thematic clusters.

- Interactive navigation through dragging, scrolling and zooming.
- Content organised into different themes.
- Visual representation of books, workshops and events.
- Content information displayed through interaction.

### 02 — Branching Discovery

An interactive discovery experience where users gradually explore related content by making choices.

- Progressive content discovery.
- Three content cards at each discovery level.
- Multiple exploration paths.
- Detailed information about selected content.
- Navigation between previous discovery steps.

## Technology Stack

| Technology | Purpose |
|---|---|
| React 18 | Component-based development |
| JavaScript | Application logic and interactions |
| Vite | Development and build environment |
| CSS | Styling and visual layout |
| HTML | Application entry point |
| GitHub | Version control |
| Netlify | Hosting and deployment |

## Project Structure

- `src/components/` — Reusable interface components, cards, covers and detail panels.
- `src/pages/` — Discovery interfaces and page-specific styling.
- `src/collection/` — Content organised into thematic collections.
- `src/scrolling/` — Content used within the interactive discovery map.
- `src/data.js` — Application content data.
- `src/images.js` — Image references.
- `src/continue.js` — Discovery continuation logic.
- `src/App.jsx` — Main application component.
- `src/styles.css` — Shared styling.
- `public/images/` — Visual assets and image credits.
- `netlify.toml` — Deployment configuration.

## Content & Data

The early prototypes combine sample content with information based on publicly available descriptions from Bibliotheek Eindhoven.

The content includes books, workshops and events organised into different themes.

Sample content is used for concept exploration and does not necessarily represent current library offerings.

## Run Locally

Clone the repository:

`git clone https://github.com/shamsabdulwhab/Searchless.git`

Navigate to the project folder:

`cd Searchless`

Install dependencies:

`npm install`

Start the development server:

`npm run dev`

Open `http://localhost:5173` in your browser.

## Deployment

The application is hosted using Netlify.

- Build command: `npm run build`
- Publish directory: `dist`

## Project Status

This project is an experimental proof of concept developed as part of the Fontys ICT Industry Project.

The different iterations explore alternative discovery methods and provide opportunities to evaluate usability, accessibility, content organisation and technical feasibility.

## Acknowledgements

- Fontys ICT
- AmeXio
- Koninklijke Bibliotheek (KB)
- Bibliotheek Eindhoven

Image credits are available in the corresponding image folders.
