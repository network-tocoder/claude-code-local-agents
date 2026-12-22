# Project brief: Traffic City

A top-down city traffic simulator in the browser. A grid of streets, cars driving from home to
a destination, traffic lights at every crossing, and a live stats panel. It must look good on video
and obey traffic rules that an automatic judge can check.

## What viewers see

- A dark city map: streets, crossings, small buildings in the blocks.
- Cars as small coloured rectangles, driving on the right, stopping at red lights, queuing behind each other.
- Traffic lights at each crossing (a small dot per direction: green or red).
- A HUD: cars on the road, trips completed, average trip time, jam meter (share of cars waiting).
- Controls: add 50 cars, rush hour (adds 150 cars), light cycle slider (10-60 s), pause / play, speed x1/x5/x10.

## How it is built

- Plain ES modules in the browser, `<canvas>` drawing, no libraries, no build step, works offline.
- The simulation (`sim/`) has NO browser code, so the judge can run it in Node.
- Every run is repeatable: same seed gives exactly the same result.

## Done means

- `python3 judge/score.py` reports every check passing (no crashes, no red lights run, every car arrives,
  repeatable, speed limit, cars stay on roads, HUD matches the simulation).
- 200 cars run smoothly in the browser (no visible stutter at x1).

## Out of scope

Turn signals, pedestrians, multiple lanes per direction, curved roads, saving or loading cities.
