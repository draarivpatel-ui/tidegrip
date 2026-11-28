# Engine source

Copied from the generic reusable HTML5 jam kit on 2026-11-28.
Source folder: Hark-Hackathons/reusable_html5_jam_kit/engine/ (read-only kit).

`engine/input.js` is modified in this repo for Tidegrip Round 4: ordered action edges,
combined multi-pointer ownership, press-point pointer classification, pause-safe physical reset,
and pair-coherent edge overflow.
`engine/loop.js` and `engine/audio.js` remain unmodified from the kit.

f81d4157b1600cbb80afd9d50424199b7c14a1296d900919f8b1007a8d943641  engine/loop.js
befc1452ae8a380f310a26e02a006002fe2f26face1acc62ea08de40b04a0cf2  engine/input.js
c898e559ab08486f749f40e1e9e07f7a63e5d7a2756ed0d2e5ea9076c694335a  engine/audio.js

These files are generic fixed timestep, canvas scaling, input, and audio unlock plumbing only.
