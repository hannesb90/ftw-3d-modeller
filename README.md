# FTW 3D-modeller

3D-huset och föremålen i Värme-vyn i FTW-designen (`hannesb90/ftw-design`, `design/varme.dc.html`). Det är en prototyp med three.js; modellerna är byggda i Blender och inbakade i JavaScript.

## Innehåll

| Sökväg | Vad |
|---|---|
| `app/hus3d-ren.js` | Det rena huset som Värme visar nu (scen, kamera, väder- och ljuseffekter `fx*`) |
| `app/hus3d.js` | Den äldre husscenen |
| `app/modeller.js` | De egna modellerna, inbakade (bland annat brevlåda, bil, laddbox, värmepump, pool, spa, dörrar, entré) |
| `app/kaykit.js` | KayKit-möbler, inbakade |
| `app/vendor/three.min.js` | three.js |
| `blender/*.py` | Blender-skript som bygger varje modell (`ftw.py`, `bil.py`, `tesla.py`, `laddbox.py`, `varmepump.py`, `pool.py`, `spa.py`, `natur.py` m.fl.) |
| `blender/kenney/` | Kenneys bilmodell och natur (CC0) |
| `blender/sketchfab/` | Skript och rensad Tesla-modell (se licens nedan) |

## Licenser och tillskrivning

- **Tesla 2018 Model 3**, av Ameer Studio (sketchfab.com/uchiha.321abc), **CC BY 4.0**. Ändrat: inredningen borttagen, förenklad till cirka 18 000 trianglar, lacken omfärgad, skuggning inbakad. **Formen är Teslas design: använd bara i prototypen.** Se `app/bil-CREDITS.txt`. Den ursprungliga modellfilen (22 MB) ligger inte här; hämta den från Sketchfab-länken.
- **KayKit Furniture Bits 1.0**, Kay Lousberg, CC0 (`app/kaykit-LICENSE.txt`).
- **Kenney Car Kit 3.1** och natur, CC0 (`app/kenney-LICENSE.txt`, `blender/kenney/`).
- **three.js**, MIT (licenstexten står överst i `app/vendor/three.min.js`).

## Att veta

Det här är prototypens 3D, inte appens. Appen ska inte ladda dem: den ritar en egen vy eller en 2D-plan (se designdokumentet `docs/08-varme.md` i designrepot).
