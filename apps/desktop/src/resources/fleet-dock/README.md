# Fleet's moving Dock icon

A finished picture of the icon for each five minutes of the day, which `src/main/lib/fleet-dock` shows on the Dock. `mask.png` is the
icon's shape, and `day.json` lists the frames and says which hour goes with which height of the sun.

`brand/moving-icons/render.mjs` in Coordination Research's website repo draws them. To change the icon, render there and replace the
whole folder but this file:

    node brand/moving-icons/render.mjs parafleet --out <folder>
