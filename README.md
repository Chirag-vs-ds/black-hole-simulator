# Singularity

Open index.html in a WebGL 2 browser with hardware acceleration enabled. Keep the vendor folder alongside it. Everything runs locally.

- Drag or use the arrow keys to orbit. Scroll, pinch, or use + and - to zoom.
- Press R to restore the camera, F for fullscreen, or Space to pause and resume when the canvas has focus.
- Select the Simulation heading to collapse or expand the panel. Reset defaults restores the sliders, theme and camera.
- Gravity affects the lensing and orbital rates. Particle speed changes the animation rate. Black hole size scales the shadow and its disk together.

The visualization approximates lensing with a shader and uses circular orbits with radius-dependent angular velocity. It is designed for visual exploration, not quantitative astrophysics.

The included Three.js r179 build uses a classic script wrapper for offline loading. Its MIT license is in vendor/three.LICENSE.txt.
