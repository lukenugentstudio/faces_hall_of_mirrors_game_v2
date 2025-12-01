FACES – Hall of Mirrors (v2)

This version focuses on:
- Closer alignment to the Jordan Reece "Faces" visual aesthetic
- Third‑person, from‑behind camera feel using fake 3D lane projection
- Clearer hall of mirrors: gold side panels, central vanishing point, faint Faces artwork at the end of the corridor
- Fire + mirror ghouls emerging along the corridor
- Pink rotary phone as the final goal

Files:
- index.html   → entry file
- style.css    → UI + overlays + frame
- game.js      → endless‑runner logic & rendering
- assets/background.png → hall‑of‑mirrors reference still (Faces visual), used as distant backdrop

To deploy on GitHub Pages:
- Put these files at the root of a public repo.
- Enable GitHub Pages (Settings → Pages → Source: Deploy from branch, Branch: main / (root)).
- Use the GitHub Pages URL as the iframe src in Squarespace.

You can tweak:
- distanceToPhone          (how long the run is)
- fireInterval/ghoulInterval (spawn density)
- colours & gradients in drawBackground()/drawPlayer()/drawObstacles()
- add audio by wiring an <audio> element and reacting to game state.
