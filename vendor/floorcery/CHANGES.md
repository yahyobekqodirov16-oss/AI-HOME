# Floorcery in AI HOME

Source: [kafk3d/floorcery](https://github.com/kafk3d/floorcery) 2.0.0, commit `a471b9b` (29 December 2026), MIT, see `LICENSE`.
Not taken: its tests, docs, MCP server, agent pages and scripts.

Changed for AI HOME:

- `src/aihome.ts` (new) and one call in `src/main.ts`: `window.aiHomePlan` gives the Mini App the drawn rooms, doors and fixtures. The other side is `shared/house-plan.ts` and `src/pages/HousePlanPage.tsx`.
- `src/i18n`: Uzbek added (`uz.json`) and made the default; text without an Uzbek translation is shown in Russian. Only Uzbek, Russian and English are kept.
- Built under `/uy-rejasi/` into the Mini App's `dist`.
- Not shown: Floorcery logo and link, agent connection, file export and print (downloads do not work reliably inside Telegram), home record, cost estimates, quotes and work plans (their prices are not from Uzbekistan).
- `src/services/autoScaleEngine.ts` no longer loads OCR code from a CDN: the scale of a traced picture is set by hand.
- The first visit opens the list of ready plans, and the guided tour starts only on request.
- Simple view on phones (`src/stores/simpleMode.ts`, `src/components/SimpleBar.vue`): four named buttons that press the editor's own controls; the rest is hidden by `src/styles/aihome.css` only. "Hammasi" shows every tool, "Sodda ko‘rinish" goes back.
- Dark mode (`src/theme.ts`, `src/styles/aihome.css`): follows `data-theme` of the Mini App around the editor, in the 3D view too.
- In 3D, room names that would cover each other are not shown; the bigger room keeps its name.
- `NewPlanDialog.vue` tells the Mini App when it is open, and does not open the keyboard on a phone.
- A close button in the pop-up library on touch screens. The font follows the AI HOME brandbook.
- Viewer mode (`?korish`, `startViewer` in `src/aihome.ts`): shows the house the Mini App made (`window.parent.aiHomeHouse`), read-only, nothing saved. `window.aiHomeViewer` turns the camera, changes the storey and gives pictures of each storey and each room for the catalog; `planEditor.ts` allows `frameCapture` and `capture` there.
- `&yengil` in viewer mode: no shadows and one pixel per point, for weak phones.
- 3D labels show the clear size of a room ("3,50 × 4,00 m") in place of the area; names at the edge move in, and names that touch on a picture move apart so no size is lost.
- In viewer mode a walk starts in the emptiest corner of the largest room and looks across it.
- Black and white like the Mini App.

To update: copy `src` and `public/catalog` from a newer version and repeat these changes.
