Squish and faces. Squash and stretch is drawn only; physics bodies stay circles.

- index.ts: public interface (createFaceDriver, FacePose, Ghost)
- types.ts: FacePose and Ghost (the output), FaceDriver
- driver.ts: per fruit spring from hits, load from the pile, situation rules, merge pull and pop
- neighbours.ts: hash grid that finds what each fruit touches (on top of it, same tier close by)
- squish.ts: how much a hit squashes (impulse over own mass, dead zone, soft rise, cap) and how it wobbles (mass and size of the hit); squish.test.ts
- spring.ts: damped spring step; long frames are cut into 1/60 s steps so nothing overshoots on a slow phone
- driver.test.ts: faces by situation, squash direction and wobble, merge pop, pile load
