# Syntaxis — IFS Structure Synth

**Live:** https://snicker02.github.io/Syntaxis/

A browser app in the spirit of [Structure Synth](https://structuresynth.sourceforge.net/) and
[BrowserSynth](https://github.com/kronpano/BrowserSynth). Instead of writing EisenScript, you build the structure from
an **Iterated Function System**: a set of affine maps that are applied over and over.

A Structure Synth rule such as `rule R1 { { x 1 rz 10 s .5 } R1 }` is one affine map applied to itself.
Syntaxis makes those maps the thing you edit directly.

## Simple, My setup and Full
Three buttons at the top choose how much of Syntaxis you see. They never change the structure.
- **Simple** (the first visit starts here) always has the same few buttons: **Looks** (every preset as a picture),
  **More like this** (eight variations to pick from), **Evolve** (a small change), **Surprise me** (a brand-new structure),
  **Reset view** once you have moved, **Save**, **Undo** and **Redo**, plus the theme, shelf, fullscreen and help buttons.
  Changes never wait for Apply here.
- **My setup** starts as a copy of Simple. Press **Add or remove** and tick the settings you want.
- **Full** has everything described below.

## Getting started
New sessions open on **Simple Start**: one box and one map (`{ y 1.05 ry 18 s .88 }`) drawn at every level,
so each copy steps up, turns 18° and shrinks. That gives a twisting tower of 13 boxes. Add a second map to make it branch,
or open a building block. **Simple start** (Structure tab) loads it again at any time.

More one-to-three-map starters are in the preset list's **Start** group:
- **Simple Ring**: one map that steps and turns 30° with no shrink, giving a closed ring of 12.
- **Simple Spiral**: one map that steps, turns 25° and shrinks to 93%, giving a flat spiral curling inward.
- **Simple Slices**: two maps that shrink along X only, giving the Cantor set as slabs with gaps inside gaps.
- **Simple Branch**: two tilted maps at 70% size drawn at every level, giving a branching tree.
- **Simple Triangle**: three half-size maps at a triangle's corners, giving the Sierpinski triangle.

**⟲ Defaults** (header) resets everything: the structure goes back to Simple Start, and render, scene planes,
materials, path-tracer settings and the camera return to factory values. The structure change can be undone.
Theme, panel visibility, confirm mode and the open tab are kept.

**Every visit starts fresh**, as Defaults gives (a share link still opens its structure). **↺ Resume** (top bar, also at
Simple, and in Structure) brings back the last session as it was when the page opened: structure, render, scene,
materials, animation keys and the scene image. Undo goes back to the fresh start. A visit only becomes the "last
session" once something in it is changed, so opening the page and closing it again keeps the session before. Theme,
layout level (Simple / My setup / Full), panels, confirm mode and other UI choices are kept between visits.

## Modes
- **Graph IFS (multiple rules)**: a graph-directed IFS, the IFS form of a full EisenScript program.
  Each rule has its own maps, and each map **calls a target rule**. Rules have a draw mode (leaves / always / never),
  a primitive, a shape scale and Y stretch, an optional colour on entry, and a **max depth with a fallback rule**,
  like EisenScript's `rule A maxdepth N > B`. Examples: trunk → branch → leaf trees, fern fronds, and a Menger ↔ Tetrix
  alternating fractal.
- **Tree recursion (Structure Synth style)**: every enabled map is applied to every node, level by level.
  Choose *Leaves only* for classic fractals (Menger, Sierpinski) or *Every level* for growth forms
  (spirals, trees, towers). A **Max objects** budget stops at the deepest level that fits. **Min size** prunes small branches.
  Per-map **branch probability** and global **jitter** add Structure Synth–style randomness (seeded).
- **Chaos game (attractor)**: random iteration by map weight, with optional flame-style variations
  (sinusoidal, spherical, swirl, bubble, horseshoe, polar, waves). A small primitive is dropped at every hop.

## Tentacles, vines and spirals (random-walk rules)
A rule can apply **all** its maps (branching IFS) or pick **one map by weight** on each visit. Picking one is
Structure Synth's *ambiguous rule*, where a rule has several definitions and one is chosen at random each time. Each
chain then takes a random walk: two curl maps give tentacles, two maps with the same twist give corkscrews.
**Start copies** (EisenScript `N * { T } R1`) start N chains, copy *i* getting the copy transform applied *i* times.
Per-map **blend** (EisenScript `blend`, an HSV step toward the map colour each time) and **set colour**
(`color`) round out the colour model. Presets: Tentacles, Corkscrews, Kelp Forest.

## EisenScript import
Scripts with several rules of one name (or random[a,b]) come out differently every time in Structure Synth's Build; here that
is **🎲 Build** (or key B) — a new seed each press.
Case doesn't matter (as in Structure Synth), and the preprocessor is applied first: `#define NAME value` (GUI hints like
`(float:0-90)` are ignored), `random[a,b]` (picked once, at import) and `#` comment lines.
**Export → Import script…** (or **Load .es**) reads Structure Synth / BrowserSynth scripts:
- rules with `w`, `maxdepth`/`md` and `> fallback`
- ambiguous rules
- `N * { … }` loops, including nested ones
- transforms: `x y z rx ry rz s fx fy fz m`
- colour: `hue/h sat b color blend`, `color random` with `set colorpool` (randomhue, randomrgb, greyscale, `list:#f00,#0f0,…`)
- `alpha` / `a`: transparent parts become the **Glass** material
- primitives: box, sphere, cylinder, grid, line, point/dot and `triangle[x,y,z;x,y,z;x,y,z]` (an exactly flattened
  tetrahedron, so it renders and path-traces like any shape)
- primitives with their own offsets, rotations, loops or colours, and several primitives in one rule (each is drawn through a
  small leaf rule)
- `set maxdepth/maxobjects/minsize/seed/background/colorpool`

Maps can also use **Random colour** themselves (Maps tab), drawing from the **Colour pool** (Colour tab); the Syntaxis script
and the EisenScript export write them as `color random` and `set colorpool`.

Each transform block is composed in order and decomposed exactly into `{ x y z rx ry rz s }`.
Anything that can't be mapped is listed in a note on the Structure tab.

## Shapes of your own
Build with any 3D model instead of boxes and spheres. **Shape → Shapes of your own** has four places, **A** to **D**; each
one filled is a **Primitive** like the others, for the whole structure, a rule (Rules tab) or a single map.
- **From the Shelf**: in [Landitory](https://snicker02.github.io/Landitory/) pick a city, a county or a state, open its Shelf and
  send the 3D model to Syntaxis. Any other app that puts 3D models on the Shelf works the same way.
- **From a file**: **Load OBJ or STL…**, or drop the file on the view.
- **Turned** lays it down, stands it up or turns it over. **Height fills the box** stretches its height so that copies stack
  without gaps (on by itself for flat shapes, like land); off keeps its own proportions.
- **Triangles** sets how finely it is kept (3,000 to start with, 20,000 at most). With very many copies the fast preview
  draws a thinner version by itself, or boxes if even that is too much; the path tracer always shows the shape as set.
  Exports take what the preview shows.
- **Keep my shape when I pick a Look** builds Looks and Surprise me with your shape while it is the Primitive.

They go into the path tracer, the solid mesh, and the OBJ, STL and GLB exports. The solid mesh needs a closed shape. Greebles
don't go on them. Your shapes stay in this browser between visits; share links and saved files carry the structure, not
the shape (a place that is empty draws as a box).

## Detail / greebles (Shape tab)
**Add detail (greebles)** covers the shapes with small parts — "greebles", or artistic gizmology — that make a structure read
as huge and machined. They are real geometry made of the ordinary shapes, so they shadow, reflect and glow in the path tracer and
go into the solid mesh and every export. The face layouts follow Brad's Greeb map generator:
- **Panels**: the face split recursively into raised plates, inset micro-plates, vents, standing blocks and bolted hatches
- **Pipes**: runs on stand-offs with flanges, elbow caps, T-branches and valves
- **Conduits**: orthogonal wiring walks with joints and end pins
- **Chip**: shallow die panels with bus lanes, transistor cells and vias
- **Hex pads**: a honeycomb of round pads with raised centres (Greeb's Nano Hex-Lattice)
- **Radial**: dish modules of stepped discs with a bolt circle, spokes and a hub (Radial Panels / Overlapping Circles)
- **Rooftop**: masts with beacons, dishes, tanks, AC units with fans and vent stacks (tops only; sides fall back to Panels)
- **Ribs & trusses**: trench ribs with heavy frames every fifth, stringers over them and cross braces
- **Kitbash scatter**: mixed boxes, cylinders, domes, cones and polyhedra scattered and turned (Mixed Geometry Scatter)
- **Branch circuits**: branching traces from the edges with glowing tips (Fractal Branch Network)
- **Greek key (meander)**: key bands between two borders, along the face's long side
- **Grille**: two layers of crossed bars in a heavy frame, sometimes with a light behind
- **Bricks**: half-bond courses with mortar gaps, a few bricks proud or missing
- **Riveted plates**: plates with seams between them and rows of rivets along their edges
- **Isometric blocks / stairs / cube & hexagon frames**: everything is a box on the face's own three axes, on a cubic grid,
  with heights in whole steps — cubes, ziggurats, ring walls, stair flights (up, landing, down), cube frames, the cube's
  six-edge hexagon loop and 2×2×2 cube clusters with corners missing. In the isometric view they read like the sculptures.
- **Machinery** — big kitbash parts that scale with the face (up to 4× the detail size):
  - **Portholes & round hatches**: bolted portholes with glass domes, deep lens housings, round hatches with hand wheels
  - **Robot arms & masts**: jointed arms (turret, shoulder, elbow, wrist, hydraulic piston, claw or tool tip), sensor
    masts and whip antennas
  - **Hanging cables**: cables that sag under gravity between two clamps (on tops they arc out instead)
  - **Balconies, railings & ladders**: balconies with posts and rails, ladders on standoffs with safety hoops, guard
    rails along edges — set upright by the world's up
  - **Fans & turbines**: ducted fans with blades and grille bars, turbine discs with port rings
  - **Tanks & drums**: lying banded tanks on saddles with a valve, standing tanks with domed caps on tops
  - **Signboards & hazard stripes**: pale boards with "text" lines and a maker's badge of colour squares, hazard
    stripes, warning lamps
  - **Machine mix** picks among these, each on a layer of plating. **Accent paint** sets how many parts are rust red,
    cream, blue-grey or ochre (machinery styles only). Try the **Machine block** preset (Start group).
- **My mix (checklist)**: tick any of the single styles — grouped as Plating & tech, Machinery, Patterns and Isometric —
  and each face (or tile, or block with **One style per block**) picks one of the ticked ones. **Tick all**, **Clear**
  and **🎲 Random pick** set the ticks quickly; **Plating under machinery** puts a plating layer under machinery parts,
  as Machine mix does. Works for the structure, the floor and walls, and isometric sculptures. Script:
  `set greebles { style custom styles panels,portholes,tanks plating 1 … }`.
- **Mixed**: each face picks one — or, with **One style per block**, each block does. **Isometric mix** picks only among
  the on-axis box styles (the three isometric ones, Greek key, grille, bricks and wiring)

Which shapes: **boxes** by their six faces; **plates** on both sides; **cylinders** in strips around the side (pipes run along
it; Ribs line up into rings) plus both end caps; **cones** in slanted strips plus the base; **spheres** in latitude bands of
patches; **tetra-, octa- and icosahedra** on every triangular face (the largest rectangle that fits it). Tori and frames stay
plain. Shapes smaller than about one detail unit are skipped, so lower **Detail size** for structures of many small shapes.

**Detail size** is relative to the whole structure, so the parts keep one scale and big blocks get more of them. **Relief** sets
how far they stand out; **Tops / Sides / Undersides** pick faces; parts take their block's colour with some **Shade variation**,
or a **Part material** of their own; **Glow accents** turns some lights, pins and bus lanes into Glow in the **Accent colour**.
**Max parts** is a budget: the biggest blocks are detailed first. In scripts: `set greebles { style pipes density .6 … }`.
Try the **Greeble City** preset.

**Isometric sculptures** have a **Greebles** part in the Isometric section: **Greebles on the bars** switches the detail
pass on with Isometric mix, sized from the bar width (**Size from the bar width**; Detail size 0.25 fits the bars). Detail
stays off the bars' end caps and the corners where bars cross. Presets: Greebled impossible triangle, Ziggurat rings, Stair
hexagons, Meander triangles. Script: `set greebles { style isomix … barfit 1 }`.

**Floor and walls** (Scene tab) can carry greebles too: select a plane and tick **Greebles on the …**. Each plane has its own
style, density, size, relief, shading, material (default: the plane's finish), glow accents, budget and seed. A plane is tiled so
Mixed gives every tile its own style; the floor and ceiling stay bare under and over the structure. Wall greebles hide with
their wall when you orbit behind it (in the path tracer too). Like the planes, they aren't part of model exports.

## Placement (Structure tab)
Turn, scale and move the whole structure **after** it is grown, so its shape, depth and min-size cut-off don't change. Use it to
stand a sideways-growing structure upright, lay a model flat for printing, or set its size and origin for Blender.
**+90° X/Y/Z** turn it a quarter at a time; **Stand on floor** puts the lowest point at y = 0 and centres it on x and z; **Reset
placement** puts it back. The floor and walls follow the structure; the renderers, the solid mesh and the GLB / OBJ / STL exports
all use the placed geometry. In scripts it is `set place { rx -90 s 2 }`, and EisenScript export writes it as an outer block
(imported start transforms come back as the placement).

## Sphere inversions (Möbius / Kleinian)
Besides affine maps, any map can be a **sphere inversion** x → c + r²(x − c)/|x − c|². Spheres stay spheres
(exactly), so tangent mirror configurations give pearl clusters and Kleinian limit sets. With inversions present,
maps compose in world order and an inversion is never applied twice in a row (it would undo itself). This works
in Tree, Graph and Chaos modes.

## Maps
Each map has translate, rotate (X·Y·Z) and scale (uniform or per axis; negative mirrors), in the EisenScript order
`{ x y z rx ry rz s }`. Maps also carry colour settings (hue/sat/brightness shifts, or a map colour to blend toward),
a primitive override and a branch probability (tree and graph modes), or a weight (chaos mode).
Every affine map can also take a **flame-style variation** with an amount, in every mode (see below).
**Show maps in view** draws each map's unit-cube frame over the model, so you can see edits before you apply them.

## Space groups
The **Space group** section builds the maps from one of the **230 crystallographic space groups**. Pick a group from
the list (grouped by crystal system), step with **‹ Prev / Next ›**, or type a number, symbol or example into **Find**
(`227`, `Fd-3m`, `spinel`) and press Enter. Each **seed point** is copied by every symmetry operation of the group;
each copy becomes a map that keeps that image of the seed fixed and applies the operation's rotation or mirror, shrunk
by the **Contraction**. **🎲 Seeds** moves the seed points, **🎲 Group** picks a random group.

- **Build as** *Solid* grows a tree to **Depth** levels; *Attractor* runs the chaos game (Render as *Flame density* for
  a glow). Large groups have hundreds of maps, so the tree uses an evenly spaced subset that fits **Max objects**
  (the section says how many); the attractor always uses them all.
- **Unit cell**: only the lengths and angles the crystal system allows are shown (cubic has none). **Unlock** frees all
  five; the operations then stop being pure rotations and mirrors, and each map is shrunk where needed so it still contracts.
- Changing anything in the section replaces the maps (Undo brings them back). The maps are ordinary maps, so every
  other control, the path tracer and every export work on them. Seven presets sit under **Structure → Preset → Space groups**.

The groups are in their standard settings (monoclinic b-unique, rhombohedral groups on hexagonal axes, origin choice 1),
4,425 operations in all, checked operation for operation against [spglib](https://spglib.readthedocs.io/)
(`tools/check-spacegroups.py`); `tests/spacegroups.mjs` checks the maps. Ported from the 230 Space Group Generator.

## Hopper crystals

The **Hopper crystal** section makes fractal bismuth hopper crystals (ported from Hopperforge), two ways:

- **Build as: Maps** (default): **Make hopper maps** writes one map per growth rule — four corners, four faces, two
  terraces, one stacked — each a scaled, turned copy of the **Hopper** primitive, with the rule's chance as the map's
  **p**, in Tree mode drawing every level. They are ordinary maps: edit them, add variations, switch to Graph. Moving a
  slider in the Hopper section rewrites them from its settings (Undo restores). Colour: the oxide film's colours are
  written into the gradient (colour by depth), so you can swap in any Iris gradient.
- **Build as: Free growth**: the original Hopperforge grower, which grows in place of the maps:

- **Shape of each crystal:** square **Steps** as a **Bowl** (stepping down into a hollow middle, like a real hopper) or a
  **Ziggurat** (stepping up). **Spiral twist** winds the steps; **Hollow walls** leaves a shell under each step; **Aspect**
  makes them rectangular. Every ring is four boxes, so the shape can be Box, Rounded box or Bevelled box.
- **The fractal part:** each crystal grows smaller ones on its **corners**, **off its faces** (sideways, at 90°, so the
  whole cluster stays on bismuth's cubic lattice), **on its terraces** and **stacked on top**, for up to 6 **Levels**.
- **Colour:** **Oxide film** is thin-film interference of a Bi₂O₃ layer (n ≈ 2.45) on the metal, integrated over the
  visible spectrum at normal incidence: about 40 nm gold, 60 violet, 140 gold, 160 magenta, 180 blue, 200 teal. The
  film thickens per level and per step. Or colour by the gradient across levels, or the base colour.
- Material defaults to **Metal**; the path tracer gives real reflections. Greebles, Solid, exports and the
  animation tools work as on any structure; EisenScript export doesn't (there's no EisenScript form).
- Script: `set hopper { levels 5 profile ziggurat twist 4 … }` (any setting that differs from the default).
  Presets: **Structure → Preset → Hopper crystals (bismuth)**.

## Isometric sculptures

The **Isometric** section builds sculptures from bars that run only along the three cube axes — the way welded
steel "impossible" sculptures are made — in place of the maps (they are kept; **Back to maps** returns to them).
Each straight run is one bar.

- **◇ Isometric view** looks straight down the cube diagonal, orthographic. The three axes then sit 120° apart, a
  cube's Petrie polygon (the six edges that miss two opposite corners) reads as a flat regular hexagon, and bars that
  pass in front of or behind each other seem to interlock. Loading an isometric preset switches to it.
- **Seed** picks the random choices. Rings, triangles, fractals and the Hilbert curve are regular, so they also have
  **Randomness** (how much the seed changes them); **🎲 New seed** turns it on if it was at 0.
- **Hexagon rings:** that six-edge cube loop as a frame; rings 1–3 are pushed out along the three axes by **Offset**
  (less than **Ring size** interlocks them), 4–6 and 7–9 further out with alternating handedness. **Nested inside**
  adds smaller rings sharing each one's centre. Randomness jitters sizes, offsets and handedness.
- **Impossible triangles:** x, y and z runs whose ends meet only in the isometric view (the Penrose tribar). The near
  corner gets a small wedge of the far bar with its cut faces along the view line, so in the isometric view the joint
  reads as real. Nested triangles sit inside each other, the same way round.
- **Symmetric lattice walk:** a random path (Steps, Longest run, Seed), repeated by the 3-fold turn about the
  diagonal, and optionally the point mirror for 6-fold.
- **Scattered hooks:** many short symmetric walks from random starts within **Spread** — a welded-lattice look.
- **Fractal lattice curve:** a hexagon, impossible triangle, square or single bar whose every edge is replaced by a
  motif (F forward, U/D up/down, L/R left/right), level after level; the motif's up direction turns 90° each level so
  it goes 3D. Randomness flips or turns the motif edge by edge.
- **3D Hilbert curve:** one unbroken path through every cell of a 2ⁿ cube (**Order** n); Randomness turns, mirrors
  and cuts it into pieces.
- **Space frame:** a grid of bars inside a cube, octahedron or hexagonal prism outline; **Bars kept** removes the rest
  at random, the same way in every symmetric copy.
- **Bars:** **Profile** square tube (the Shape section's Box / Rounded / Bevelled box), flat bar (**Depth** sets the
  second side) or round rod (with balls at solid corners); **Bar width**; **Corners** solid (bars run past each
  other), notched (end at the corner point) or open (stop short); **Colour by** base colour, the gradient across the
  three directions, along the paths, by piece or by depth along the view; **Material** (Metal by default — path trace
  it with a little Roughness for brushed steel).
- Fit frames the sculpture as the isometric view shows it.
- Script: `set iso { pattern walk steps 20 sym 6 … }`. Presets: **Structure → Preset → Isometric sculptures**.

## Primitives
Box, sphere, cylinder, cone, torus, tetrahedron, octahedron, icosahedron, frame (cube edges), plate, and the edge shapes:
**Rounded box**, **Bevelled box**, **Rounded cylinder**, **Capsule**, **Hex prism** and **Wedge** (a ramp). **Edge size** (Shape tab)
sets how much the rounded and bevelled shapes round off; all of them path trace exactly, fuse into the solid mesh, export, and
take greebles on their flat parts. In scripts: `set edge 0.12`.
**Wireframes** (round bars along the edges, a ball at every corner): **Cube**, **Tetrahedron**, **Octahedron**, **Icosahedron**,
**Dodecahedron**, **Pyramid**, **Hex prism** and **Cylinder** (edges), and **Sphere (rings)** — three great circles, like an
armillary. **Bar thickness** (Shape tab) sets the bar radius, and also the Frame's square bars (twice as wide). In scripts:
`set wire 0.03`. They path trace exactly and fuse into the solid mesh (raise Solid resolution for thin bars).
Use **Shape scale** and **Shape stretch Y** to turn cylinders into branches or boxes into plates.

## Layout
In **Full** (see [Simple, My setup and Full](#simple-my-setup-and-full)), a section rail on the left opens Structure, Rules, Maps,
Script, Shape, Colour, Scene, Render, Solid and Export as floating palettes over the view; star any field to keep it on the
strip at the bottom. The top bar holds Theme, Export (any width × height, PNG/JPG/WebP, through the current renderer),
Undo/Redo, Random (Build), Reset, Apply, Variations, Guide, search, Shelf and Fullscreen. On phones the kit docks the view
with one tab per section. The controls are snicker-kit, in Syntaxis's own copy (`kit/`).

## Script
The **Script** tab (right panel) shows the whole structure as text. Editing it updates the controls, and changing the
controls updates the text. With **Live** on, valid edits apply when you pause typing; otherwise use **Apply** or Ctrl+Enter.
Errors point to the line. Example:
```
name "Tower"
set mode graph
set depth 12
rule Floor draw always prim box {
  { y 1 ry 8 s .92 } Floor
  p .3 { x .9 s .4 } Balcony
}
rule Balcony draw always prim plate material glass color #cfeef2 { }
```
The full syntax sheet is under the editor. It's an EisenScript-like dialect that can hold everything Syntaxis stores;
real EisenScript still goes through **Import script**.

## Image size (Export tab)
**Image size** offers the same choices as Campfire:
- **View multiples:** the view size, or 2×, 3× or 4× it.
- **Presets by aspect:**
  - 16:9 (4K, QHD, Full HD, HD …)
  - 16:10, 4:3, 3:2
  - 1:1
  - 4:5 and 9:16 portrait
  - 21:9
- **Custom:** width × height, with **Lock aspect**, **Swap** (landscape ↔ portrait) and **View shape**.

For an exact size, a dashed **frame** in the view (with the outside dimmed) shows exactly what the image will contain. A
narrower image keeps the view's height; a wider one keeps its width and narrows the vertical angle to match. The same framing
is used by the fast render, the path tracer and the flame render. GPU renders are limited to the GPU's largest texture (the
note under the size says when an image would be scaled down); the CPU flame render has no limit. Files are named
`Syntaxis YYMMDDHHmm.png`.

## Glow (emissive material)
**Glow** is a material like the others: per rule, per map, in the shape table or as the Default.
- **Path tracer:** glowing parts are emitters, so they light whatever is around them. **Glow strength** sets how much light they give.
- **Fast preview:** they show unlit at full colour, with a **Bloom** halo (strength and radius).
- **Preset:** **Neon City** has magenta glowing bars and cyan glowing panels; try it with dark sky and background settings.

## glTF export (GLB)
**Export → GLB (glTF)** writes binary glTF 2.0 that opens in Blender, three.js and most 3D viewers:
- **Geometry:** merged per shape and material (glTF instances can't hold the sheared copies IFS maps make), with vertex colours.
- **Materials:** matte, glossy, metal and mirror map to glTF's PBR materials using your Roughness. Glass uses KHR_materials_transmission + ior,
  and glow uses an emissive colour + KHR_materials_emissive_strength.
- **Solid tab:** **GLB (solid)** saves the watertight surface the same way.

Files are big for big structures: about 100 bytes per triangle.

## Volumetric fog (path tracer, Render tab)
**Fog density** fills the air around the structure with a scattering medium. The sun and the placed lights light it directly, and
whatever blocks them casts shadow through it, so light coming through gaps makes visible beams — **god rays**. A light bulb inside
a Menger sponge shines out of its holes; a low sun behind a city throws shafts between the towers.
- **Fog colour** tints the scattered light; **Forward scatter** makes beams glow brightest looking toward the light (haze/mist)
  or evenly (smoke, at 0)
- **Fog height** cuts the fog box off for ground fog; **Fog extent** sets how far out it reaches (in structure radii)
- Beams stand out against a dark background and low ambient light; fog needs more samples to clear
The fast preview keeps its simple distance fog (Render → View → Fog).

## Lights (Scene tab)
Up to four point lights, used by both renderers, alongside the sun:
- **Controls:** colour, **Strength**, **Reach** and position (X / Y / Z). Reach is the distance over which a light stays near full
  strength; beyond it the light fades with the square of the distance.
- **Placement:** positions are in structure radii from its centre, so lights keep their place when the structure changes or
  rescales. **◎ Place** then click in the view: on the structure the light sits just off the surface (**Place offset**), and
  elsewhere at the structure's depth. Drag instead of clicking to move it around.
- **In the view:** lights show as stars in their colour, with a ring on the selected one. **Show light markers** turns these off; they never appear in exports.
- **Path tracer:** soft shadows (**Bulb size**) and shadows tinted through glass. **Show bulb** only decides whether the camera
  sees the bulb itself. Hidden or not, every light still lights the scene, shows in sharp reflections (mirrors, glass) and makes
  highlights on glossy and metal surfaces. The fast preview lights without shadows.
- **Shinier path-traced images:** Shape → Materials → **Default** (or a rule's or map's material) set to **Glossy** or **Metal**,
  with a low **Roughness** for tight highlights. **Glossy shine** sets how much Glossy reflects head-on (0.04 is a painted or plastic
  coat; raise it for a lacquered look). Matte, the default, has no reflections at all.
- **Lights-only scenes:** turn the sun's **Key** and the sky down in Render.

## Triangle editor (Maps tab)
Campfire's affine triangles, in 3D. Each map of the current rule is a triangle in one plane (**XY** front, **YZ** side,
**ZX** top). **O** is where the map puts the parent's centre. The two other corners are O plus the map's first and
second axes: the images of the parent's unit axes. The dashed square is the parent box, the dashed triangle is the
identity, and the faint quads show where each child box lands.
- **Corners:** dragging O moves the origin only, and X / Y reshape that axis.
- **Inside a triangle:** a drag does whatever the **Move / Rotate / Scale** buttons are set to. The right mouse button
  always rotates about O. Rotation turns the whole child about the plane's normal; scale is uniform.
- **Wheel:** over the selected triangle it scales; elsewhere it zooms. Drag empty space to pan. On touch, pinch zooms
  and two fingers pan. Double-click or double-tap fits the view.
- **Buttons:** ⟲ 15°, ⟳ 15°, ×1.1, ×0.9, Flip H, Flip V and Reset, plus number fields for the two axes and O.
- **Shear:** a corner dragged off square shears the map. Plain move / rotate / scale results go back into the usual
  `{ x y z rx ry rz s }` fields. A real shear is kept exactly as the map's own matrix, marked `M1*` in the editor, with
  the rotate and scale sliders replaced by **Remove shear**. The script writes it as `m a b c d e f g h i` (row by row,
  as EisenScript), EisenScript export writes `m`, and EisenScript import keeps sheared transforms exactly
  instead of approximating them. BrowserSynth's own `m` replaces the whole current matrix (a BrowserSynth bug), so sheared
  maps only export correctly to Structure Synth; the export says so.

### Grid (triangle editor)
The grid under the triangles is Campfire's (`ui/grid.js`): square, dots, triangular, isometric, hexagonal, polar,
log-polar and sunflower spirals, with size, subdivisions, spokes, angle and opacity. With **Snap** on:
- **Corners and moves:** a dragged corner, or the whole triangle by its O corner, is pulled to the grid's nodes and lines.
- **Rotate and scale:** rotation snaps to the grid's angles, and scaling snaps to its spacing.
- **Alt** drags freely.

The grid is an editor aid saved in the browser, not in the structure.

## Gradients (Iris)
**Colour → Gradient by depth** and the new **Gradient by map (flame-style)** can use a gradient from **Iris**, the
shared snicker02 gradient library (your saved gradients plus its community collections):
- **Picking:** use **Iris…** or 🎲. **Save to Iris** puts the current gradient into your library, **Two colours** goes back to start → end, and **Reverse** flips it.
- **Storage:** the pick is stored in the structure as its fewest stops (`set gradient "Name" 0 #hex … 1 #hex` in the script), so it
  travels with share links, undo and the script.
- **Gradient by map:** each map owns an even spot along the gradient, and every copy drifts toward the spots of the maps that
  made it, by **Colour speed** (flame colouring). It works in tree, graph and chaos modes, including the flame density render.
  EisenScript export approximates it with a blend toward each map's gradient colour.

## Shelf
**⇄ Shelf** (header) puts the current view on the shared snicker02 image shelf: the raster, path-traced or flame image, whichever is
showing. From there it can go to any other shelf app. Images stay in your browser.

Syntaxis also **takes images** from the shelf: one sent here becomes the scene image (below). A **3D model** becomes a shape to
build with (Shapes of your own).

## Scene image (Scene tab)
Load a picture with **Load image…**, drop it on the view, or send it from the shelf. One image, three uses (each a switch):
- **Background** behind the structure, in the preview and the path tracer (cover fit).
- **Environment** (path tracer): the surroundings that light and reflect in the scene. A 2:1 equirectangular panorama works
  best; **Environment strength** and **turn** adjust it.
- **Plane texture**: set a floor or wall's **Pattern** to *Image*; **Cell size** sets the tile size.

The image is kept in this browser (IndexedDB) until you remove it; it isn't saved in presets. A fresh start leaves it
unused; ↺ Resume puts it back.

### Texture (Scene → Texture)
Wrap an image on the structure and its greebles: **Load texture…**, or **Use scene image**.
- **Projection:** the image is projected from the three axes and blended by the surface direction (triplanar), so
  every shape takes it with nothing to set up.
- **Blend:** **Tint** multiplies the parts' colours by the image (kept about as bright as before); **Image colours**
  paints with the image; **Grime** uses only its light and dark — good for rust and dirt over coloured parts.
- **Tile size** (× the structure's size) and **Strength**. Glass and glow parts are left plain.
- **In the path tracer (test):** off, the path tracer renders without the texture. On, it builds a second
  path-tracer program with the texture lookup; the usual one is untouched. If your GPU rejects it, the texture is
  skipped and a note says so; if it stalls or goes black, untick it.
- Kept in this browser like the scene image; a fresh start leaves it unused and ↺ Resume puts it back.

### Weathering (Scene → Weathering)
Procedural wear for kitbashed machines — no image needed, and it combines with a texture:
- **Paint variation:** each part a little lighter or darker, warmer or cooler, and its own spot of the texture, so
  plates read as separate pieces.
- **Edge wear** and **Wear width:** chipped paint (**Bare metal** colour) along each part's edges and corners, with a
  rust halo.
- **Rust streaks** and **Streak length:** streaks running down the sides from each part's top, following world down.
- **Dirt:** soft dark blotches. **Rust** sets the rust colour.
- Glass and glow parts stay clean. In the path tracer it needs **In the path tracer (test)**, like the texture; there
  the wear, streaks and dirt are worked out where the eye sees them directly and later bounces use just the paint and
  texture, to keep it fast.
- For a look like a weathered machine render: Machine block, Weathering on, a soft grime texture at **Grime** about
  0.4, a grey background and a matte finish.

## Animation & video (Export tab)
- **Turntable**: the camera circles the structure (**Turns**, negative for the other way).
- **Morph A → B**: **Set A**, change anything numeric (maps, colours, variation amounts, depth, the camera), **Set B**. Numbers blend,
  colours mix, switches and shapes swap halfway. *Ease in/out* and *There and back* (a seamless loop). A and B need the same rules
  and map counts.
- **Growth**: the structure builds up one level at a time (chaos mode: the cloud fills in), then holds.

Morph and Growth can turn the camera too. **Preview** plays it in the view. **Record** renders every frame at full quality in the
current renderer (fast preview, path traced with **Samples per frame**, or flame), so frames are never dropped, then encodes
**MP4 (H.264)** and **WebM (VP9)** in one pass with WebCodecs and a built-in muxer (MediaRecorder where WebCodecs is missing).
Sizes from HD to 4K, square and vertical; 24, 30 or 60 fps. Esc cancels.

## Camera (Render tab)
**Field of view**, **Orthographic** (no perspective; works in the preview, AO, the path tracer and clicking) and **Save view**: up
to nine named cameras, recalled with keys **1–9**. Saved views are part of the render settings, so they travel in .json presets.

## Help
**?** in the header (or the ? / F1 keys) opens the in-app help.

## Campfire variations and JWildfire flames
Campfire's flame engine is included as a git submodule (`campfire/`, pinned; clone with `--recursive`). It loads the first time it's needed.

- **All of Campfire's variations.** The variation picker adds a **Campfire / JWildfire** group with 1000+ variations. It loads the first time the list opens. Type to search.
  - Each one runs through Campfire's own transform step, and 2D variations keep Z.
  - **Var. amount** blends it in exactly like Syntaxis's own variations.
  - Its parameters get number fields; **Defaults** resets them.
- **Flames.** **🔥 Open flame…** (Structure tab) opens a `.flame` as Chaos mode with flame density. You can also drop the file on the view, or send it from Campfire with **⇄ Shelf** → *Send current flame to* → Syntaxis.
  - The points come from Campfire's own chaos game: every variation, final transforms, xaos, post symmetries and layers.
  - Each transform becomes a map with its exact 3D affine. Moving, turning or shearing a map in 3D, or changing its weight, edits the flame. The card lists the transform's variations.
  - A 2D flame's variations carry Z, so lifting a map out of the plane gives it depth.
  - Colours come from the flame's gradient. **Colour → Gradient by radius** recolours.
  - The view opens facing the flame. The flame's own camera rotation isn't applied: Syntaxis's camera replaces it.
  - **Map → Flame variations** lists each transform's variations with their amount and parameters, all editable. Add any
    Campfire variation, remove one, or move it up. **Back to the file's** restores the transform's own list.
  - **Leave flame** keeps the maps as plain Syntaxis maps.
- **Tree and Graph modes** place every copy with the variation's local linearisation (a numeric Jacobian), so they take only the variations that are deterministic, finite and smooth. `tools/cf-classify.mjs` tests all 1018 at 40 points:
  - **Deterministic:** the same result twice, and from a differently seeded instance.
  - **Finite.**
  - **Smooth:** central differences at h and h/4 agree.
  - **Not collapsing:** the result doesn't shrink to a point.
  - 552 pass for the pinned Campfire. They are listed in `engine/cf-smooth.js`.
  - The rest are greyed in the list, with the reason (random or stateful, not smooth, not finite, collapses, fails).
  - Changed parameters are checked again when the structure is built. A map whose variation fails says so and acts as linear.
  - After moving the submodule, run `node tools/cf-classify.mjs`. `tests/campfire.mjs` fails if the list is stale.

## Flame-style variations in every mode
A map with a variation is `V ∘ A`: the affine transform, then a nonlinear warp, blended by **Var. amount**
(0 = plain affine). It is the same map the chaos game iterates, so a Tree or Graph structure and the chaos-game
attractor of the same maps agree. In Tree and Graph mode each copy is `F_parent ∘ V ∘ A`, composed exactly
(the chain of maps is walked back to the nearest all-affine ancestor). The warp happens in the parent's frame and
compounds down the levels. Each shape is placed with the warp's local linearisation at its centre, so a bend
shows across many small pieces rather than inside one box.

**56 variations**, most with their own parameters (shown as sliders under **Var. amount**; **Defaults** resets them).
The picker works like Campfire's:
- **Desktop:** click the Variation box (or ▾) and the whole list opens over the view, in columns, grouped by type (types
  alphabetical, names alphabetical within each). Type to filter: names starting with the text come first, then names containing it.
  ↑↓←→ and Enter pick, Esc closes. The small number beside a name is its parameter count; hover for the list.
- **Phones:** a full-screen sheet with a search field opens instead.
- Picking a variation on a map with amount 0 sets the amount to 0.5, so the change shows.

**Stacking.** **＋ Add variation** puts another variation after the first, with its own amount and parameters; each one
bends the point the ones above made (`q ← q + (V(q) − q)·amount`, in order). ↑ moves one up, ✕ removes it. In scripts,
more than one `var` in a map's braces stacks them: `{ s 0.7 var twist 0.6 var waves 0.3 ampx 0.2 }` (parameters
after a `var` belong to it).

The groups:
- **3D classics:**
  - **sinusoidal** (amplitude, frequency)
  - **spherical** (radius)
  - **swirl** (rate)
  - **bubble** (size)
  - **waves** (amplitude and frequency per axis)
  - **pdj** (a–f)
  - **popcorn** (c, f, g)
  - **modulus** (wrap into a box)
  - **splits** (push halves apart)
- **Structure warps (3D, Y up):**
  - **twist**, **bend**, **taper**, **ripple**, **bulge**, **vortex**, **fold**, **cylinder**
  - **boxfold** and **spherefold**, the Mandelbox folds
  - **kaleido** (mirror wedges about Y)
  - **spherize**
  - **helix** (coil about an offset axis)
- **Flame 2D, XY plane (Z passes through):**
  - with parameters: curl, cpow, blob, rings, rings2, perspective, ngon, super_shape, fan2, wedge, loonie, scry, bipolar, escher
  - without parameters: horseshoe, polar, exponential, heart, disc, spiral, hyperbolic, fisheye, eyefish, cross, tangent, power,
    elliptic, edisc, butterfly, cosine, sinh, cosh, tanh

The XY-plane ones flatten deep 3D structures; they read best in the chaos game or on flat structures.
The defaults of the original eleven reproduce their earlier fixed shapes. In the script, parameters follow the variation:
`var waves .4 ampx .5 freqx 6`. Only changed values are written, and they can go anywhere inside the map's braces. All variations
are deterministic, so Tree and Graph modes stay exact. Presets: **Bent Sponge**, **Folded Sponge**, **Twisted Tree**, **Swirl Dragon**. Long single
chains (hundreds of levels) bend and shear quickly, so keep amounts small there. EisenScript export leaves the maps unbent
and says so. The mutation grid can nudge, add or swap a map's variation and nudge its parameters.

## Variations gallery
**✦ Variations** (header) opens the mutation grid: the current design with 8 changed copies around it (or 15, in 4 × 4), as strong
as the **Strength** slider says. Click one to adopt it, and a new set grows around it. **Back** steps back, **Done** closes.
Isometric sculptures and free-growing hopper crystals change by their own settings.

## Rule graph and building blocks
In Graph mode the **Rules** tab draws the rules as a graph: arrows are maps (×n when several call the same rule) and
dashed arrows are max-depth fallbacks. Click to edit, drag from one rule to another to add a map, and **Expand** for a
large view.
**＋ Add a building block** in the Maps tab inserts ready-made patterns: splits, corners, Menger, Sierpinski, kissing
inversions, spiral and helix steps, branches, tentacle curls, mirror. It also has fills: frame bars, glass panes, roof
panel, column, solid block. Fills create their own Bar / Glass / Panel / Solid rules.

## Materials: some parts solid, some glass
Materials can be set in three places. The most specific one wins:
1. **Rule → Material**: everything that rule draws (e.g. a *Glass* rule that draws plates).
2. **Map → Material**: that branch and everything grown from it.
3. **Shape → Materials → by shape**: e.g. plates = glass, frames = matte, otherwise the **Default** finish.

The fast preview shows glass as see-through. The path tracer renders the full finishes: refraction, reflections, and
glass that lets tinted light through for soft coloured shadows.

## Greeble cities (self-similar tiles)
The **Techno City** preset builds the kind of city that box-fold fractals (Amazing Box / KIFS) produce, as a graph IFS:
- **City** is one square tile: a slab, a stepped podium with a **Tower** (glass shaft, copper core, pipe cage, rings,
  annexes, antenna), and 8 neighbour **Cell**s at about ⅓ scale.
- **Cell** picks one: a smaller City, a raised **Terrace** with a City on it, a **Comb** of fingers, a **Pipes** field,
  or a **Plaza** of kiosks. Combs and pipe fields can turn 90°. City's max depth (4) falls back to a Kiosk.
- **Start** places the main City and 8 **Ward**s a step lower around it. Wards are 3×3 fields of Cells, which gives
  the sprawl around one dominant tower.
- Bars and metal take the hue that shifts per tile, which tints the city iridescently. For the look in renders, try
  **Scene → Floor** with a mirror or metal finish, and the path tracer.
Change the Cell weights to make it denser or emptier, change City's max depth for more or less detail, and the seed for another layout.

## Megastructures (recursive subdivision)
This is the classic Structure Synth "greeble" architecture, done in Graph mode. See the **Glass Megastructure** preset:
- A **Block** rule picks *one* of several split rules at random. Each split rule calls two child Blocks, cut along
  X, Y or Z at 50/50 or 30/70. Block can also stop or leave a void.
- After a max depth, Block falls back to a **Cell**, which fills itself with bars, glass panes, white panels,
  columns, boxes and nested cells.
- **Thin axes** on the Bar rule keep frames a constant thickness, and **Plate thickness** keeps panes thin, however
  stretched the cell is.

## Scene planes
A full room: **floor**, **ceiling** and four walls (**back**, **left**, **right**, **front**). **Floor + walls** and **Full room**
switch them on together. Each has:
- on/off, gap and size (relative to the structure; the ceiling's gap is its height above the top of the structure)
- pattern (solid, checker, grid lines, or the scene image), with two colours and tiles across
- finish (matte, glossy, metal, mirror), reflectivity and roughness

Walls hide automatically when you orbit behind them, so the room never blocks the view (the front wall mostly shows in
reflections). In the path tracer a ceiling shades the sun and sky; light a closed room with point lights or Glow. In the fast view, mirrors are true planar reflections, clipped to the
mirror's rectangle. The path tracer adds rough reflections and shadows.

## Path tracing
Renderer → **Path traced** gives a progressive WebGL1 path tracer:
- **Scene:** a BVH (binned SAH, built in a Web Worker) over every instance, with exact analytic intersections for all 10
  primitives, or over the solid mesh's triangles when the solid is shown. The BVH is laid out stackless (miss links),
  as GLSL ES 1.0 requires.
- **Lighting:** sky light from the sky/ground colours, plus a soft sun with next-event estimation (sun softness sets the
  shadow edge). The sun disc shows in mirrors.
- **Structure finish:** matte, glossy, metal, mirror or glass (with roughness and IOR). Planes have their own finishes.
- **Settings:** samples, bounces, exposure, depth of field (blur amount; set the focus by clicking **◎ Pick focus point** then the spot that should be sharp, or with the Focus distance slider), firefly clamp, and resolution scale.
- **GPU load:** the image is traced in bands, one per frame, so no single frame is heavy enough to trigger a driver timeout.
- Orbiting shows the fast preview, and tracing restarts when you stop.
- **Save PNG** renders a fresh hi-res image at the PNG size and *Render samples* (Esc cancels).

New **Plate** primitive (a flat square) in Shape.

## Rendering
WebGL1 instanced rendering (hundreds of thousands of objects), hemisphere + key/fill lighting,
screen-space ambient occlusion, fog, gradient background and supersampling.

**Flame density (chaos mode):** renders the attractor like a 3D flame fractal. Points are projected through the camera
into a float histogram and log-density tone mapped (brightness, gamma, vibrancy, depth fade). The image refines
progressively while the view is still. PNG export re-renders at the export size and quality.

## Solid (watertight mesh)
Voxelizes the structure with exact inside tests for every primitive, optionally thickens (dilation) and smooths it,
then extracts **one closed surface** with surface nets, in a Web Worker. You can view it, then export it as STL (Z-up, sized in mm)
or OBJ with vertex colours. This solves the overlapping-shells problem for printing.

## Export
- **PNG** at 1–4× view size
- **OBJ + MTL**: vertex colours plus one material per colour (Blender, MeshLab, external renderers)
- **Solid STL / OBJ**: one watertight surface (see Solid)
- **Instance STL**: binary, Z-up, scaled to a chosen size in mm, ready for slicing (parts overlap; slicers union them)
- **EisenScript** (`.es`) for BrowserSynth / Structure Synth (tree and graph modes). Graphs are unrolled by level so
  leaves, max depths and fallbacks match exactly. Object counts are checked against BrowserSynth's own compiler.
  Syntaxis-only features (inversions, jitter) are listed in the script header.
- **Preset JSON** save/load, and a **share link** that holds the whole structure in the URL

## Controls
Desktop: drag to orbit · right-drag or Shift-drag to pan · wheel to zoom · double-click to fit · Enter applies ·
Ctrl+Z / Ctrl+Y for undo/redo · B Build (new seed) · 1–9 saved views · ? or F1 help · Esc cancels a render or recording.
Touch: one finger orbits · pinch zooms · two fingers pan · double-tap fits.

With **Confirm changes before applying** on (the default), structural edits wait for **Apply** (or Enter).
Lighting and camera changes always apply live.

## Files
```
index.html        page
main.js           UI, input, undo, export wiring
css/style.css
engine/math.js     affine maths, colour, PRNG
engine/ifs.js      tree / graph / chaos generators, sphere inversion
engine/campfire.js Campfire's engine (campfire/ submodule): its variations, flames as chaos maps
tests/campfire.mjs node tests for it (cf: variations, a flame vs Campfire's own cloud, the Tree / Graph list)
tools/cf-classify.mjs  tests every Campfire variation for Tree / Graph mode → engine/cf-smooth.js
engine/flame.js    progressive flame density renderer
engine/solid.js    voxelizer + surface nets
engine/solid-worker.js
engine/meshes.js   primitive meshes
engine/renderer.js WebGL1 instanced renderer + SSAO
engine/export.js   OBJ/MTL, STL, EisenScript
engine/presets.js  presets and randomiser
engine/spacegroups.js  the 230 space groups → maps
tests/spacegroups.mjs  node tests for it
tools/check-spacegroups.py  checks every group against spglib
engine/eisen-import.js  EisenScript → graph IFS importer
engine/script.js   Syntaxis script (serialize / parse)
engine/mutate.js   variations
engine/surprise.js  brand-new structures for Surprise me
ui/onpicture.js    the buttons on the picture: looks, variations, Evolve, Surprise me
ui/simple.js       button bar, gallery and mutation grid
kit/               snicker-kit, Syntaxis's own copy with the three setups
thumbs/            pictures of the presets (tools/thumbs.py makes them)
engine/blocks.js   building blocks
ui/graphview.js    rule graph (SVG)
engine/planes.js   scene planes
engine/bvh.js      BVH builder (stackless layout)
engine/pt-worker.js
engine/pathtracer.js  WebGL1 progressive path tracer
engine/gltf.js     GLB (binary glTF 2.0) export
engine/video.js    WebCodecs encoding + MP4 / WebM muxers
engine/anim.js     morph / growth / camera blending
ui/help.js         in-app help
snicker-ui.js      shared themes + export naming
```
No dependencies, no build step. Serve the folder over HTTP, because ES modules don't load from `file://`.

## Changelog
- **2.18.0** — **Shapes of your own**: build structures out of any 3D model. Send a city, a county or a state over from Landitory with the Shelf, or load an OBJ or STL file, and use it like any other shape, in the path tracer and the exports too.
- **2.17.0**: **My mix (checklist)** greeble style — tick any styles and each face picks among them; Tick all / Clear /
  Random pick, Plating under machinery; on the structure, floor and walls, and isometric sculptures; in the script.
- **2.16.0**: **Weathering** (Scene → Weathering) — per-part paint, chipped edges with a rust halo, rust streaks down
  from each part's top, dirt; colours for bare metal and rust. Combines with the texture (each part takes its own
  spot of it). Path traced with **In the path tracer (test)**, same separate program as the texture.
- **2.15.0**: **Texture** — wrap an image on the structure and greebles (Scene → Texture): triplanar projection, Tint /
  Image colours / Grime, tile size and strength. Opt-in **In the path tracer (test)** builds a separate textured
  path-tracer program, so the usual one stays exactly as it was.
- **2.14.0**: **Machinery greebles** — portholes & round hatches, robot arms & masts, hanging cables, balconies,
  railings & ladders, fans & turbines, tanks & drums, signboards & hazard stripes, and **Machine mix** (each on plating).
  Machinery parts scale with the face. New **Accent paint** setting (rust red, cream, blue-grey, ochre). New
  **Machine block** preset. Existing styles and saved scenes are unchanged.
- **2.13.0**: **Fresh start** — every visit starts from the defaults (structure, render, scene, materials, animation keys,
  scene image, tab). **↺ Resume** in the top bar (and in Structure) brings the last session back, as Campfire's
  Reopen last flame does; undo returns to the fresh start. Opening and closing the page without changing anything
  keeps the session before as the one to resume.
- **2.12.0** — **Simple, My setup and Full**: three buttons at the top choose how much of the app you see, from a few big buttons to every setting.
  - **Looks** shows every preset as a picture, **More like this** and **Evolve** change what you have, and **Surprise me** builds a brand-new structure.
  - Variations is now a mutation grid (3 × 3 or 4 × 4, any strength), and it also works on isometric sculptures and free-growing hopper crystals.
  - Undo goes back to the view a structure was seen from, and an isometric sculpture opens in its isometric view after a reload.
  - Fix: tall phone views no longer cut structures off at the sides, and the path tracer no longer starts with colored stripes.
- **2.11.0**: **Isometric greebles** — Greebles on the bars from the Isometric section, sized from the bar width and kept
  off the corners. New greeble styles: **Isometric blocks** (cubes, ziggurats, ring walls), **Isometric stairs**,
  **Isometric cube & hexagon frames**, **Greek key**, **Grille**, **Bricks**, **Riveted plates**, and **Isometric mix**
  (on-axis boxes only). All styles work on any structure and on the floor and walls. Four new isometric presets.
- **2.10.0**: **Isometric** — **Seed** now always does something: rings, triangles, fractals and the Hilbert curve get a
  **Randomness** setting (🎲 New seed turns it on). New patterns: **Impossible triangles** (with a real-looking
  closing joint), **Scattered hooks**, **3D Hilbert curve** and **Space frame**; nested rings and triangles; two more
  fractal motifs and the triangle as a fractal start. New bar options: square / flat / round **Profile**, **Corners**
  solid / notched / open, and colour by piece or depth. Fit frames what the isometric view shows. Six more presets.
- **2.9.0**: **Isometric sculptures** — a new section that builds square-bar lattice sculptures (like welded steel
  "impossible" pieces) in place of the maps: interlocked **hexagon rings**, **symmetric lattice walks** and **fractal
  lattice curves**, all on the three cube axes, plus an **Isometric view** (orthographic, down the cube diagonal).
  Six presets; `set iso { … }` in scripts.
- **2.8.6**: Hopper section sliders (Build as: Maps) work with the mouse wheel and dragging again. Each change rebuilt the
  whole panel, replacing the field under the pointer after the first step; now the maps update live and the other
  sections refresh once you pause.
- **2.8.5**: **path tracing works again on Windows.** Tested on Brad's RTX 4090 (D3D11): the path tracer's shader is back
  to exactly the one from v2.7.0 (the last one that worked there), and hoppers reach the path tracer as plain boxes, so
  its shader has no hopper code at all. The Hopper's By-shape finish still applies. (Since 2.8.0, every version had
  failed in Windows' shader compiler: "Error compiling dynamic pixel executable".) Glass depth is the v2.6.2 version again.
- **2.8.4**: **no more stale modules after an update.** The engine and UI modules were loaded without a version, so a
  browser could run a new main.js with an old cached pathtracer.js — v2.8.1 could still run 2.8.0's heavy hopper shader,
  which froze Windows' D3D shader compiler. An import map now gives every module the version. The page also explains
  what to do when the browser has switched WebGL off.
- **2.8.3**: **automatic GPU load.** The path tracer times every band it draws and splits the image into more, smaller
  bands as soon as one takes over ~0.1 s (and merges them again when they come back fast). It starts cautious, so the
  first frames are small too. No single GPU burst should get near the ~2 s after which Windows resets the card.
- **2.8.2**: **path tracer lighter still.** 2.6.2 put a per-shape material lookup (a loop over every shape) inside the
  BVH traversal, so it ran at every object test of every ray, including shadow rays — far heavier on the GPU than it
  looked, and the likeliest cause of the driver resets (black view, then WebGL switched off). It's gone: once a path
  has used its glass budget it just carries on straight through each further glass surface. Path tracing runs about
  1.6× faster than 2.8.1 here. If the graphics driver resets anyway, Syntaxis now says so and switches the path
  tracer off instead of counting samples into a black view.
- **2.8.1**: **path tracer shader made much lighter again** after it froze the browser and went black. 2.6.2 had grown
  the path loop to 76 steps and 2.8.0 added a nested hopper loop inside every hit test; on Windows the graphics driver
  compiles those as huge unrolled shaders. The loop is back to 16 steps (bounces and glass share them; Glass depth now
  goes to 16), and hoppers are split into their step boxes when the scene is built, so the shader just sees boxes.
- **2.8.0**: **hopper crystals as maps.** New **Hopper** primitive (square steps as a bowl or ziggurat, with Steps,
  Height, Ziggurat and Spiral twist in the Shape tab; exact in the path tracer and the solid mesh). The Hopper section
  now builds as **Maps** by default: each growth rule (corners, faces, terraces, stacked) becomes a map of the Hopper
  shape with its chance as the map's p, in Tree mode with every level drawn — so the maps, variations and rules all work
  on it. The oxide film goes into the gradient, so any Iris gradient can replace it (or pick **Iris gradient** under
  Colour by, which also works in Free growth). The original grower stays as **Free growth**. Three new presets.
- **2.7.0**: **Hopper crystals** — fractal bismuth hopper crystals from Brad's Hopperforge, as a new section that grows
  in place of the maps: stepped square bowls or ziggurats with a spiral twist, and smaller crystals on the corners, off
  the faces, on the terraces and stacked on top, level after level; coloured by thin-film interference of the oxide
  layer (or by gradient / base colour). Four presets, `set hopper { … }` in scripts.
- **2.6.2**: **dense glass no longer turns black.** Passing through glass used to spend the path's 5 bounces, and a ray
  through a cluster of overlapping pieces crosses 70–100+ glass surfaces, so most paths ended inside it. Glass now has
  its own budget, **Glass depth** (Render tab, default 8, up to 16); once it's used up the path goes straight through any further
  glass. New **Glass tint** (Shape tab): each coloured piece filters the light by its colour (red then green lets almost
  nothing through), so lower it to keep many overlapping coloured pieces clear. Glass shadows follow it too.
- **2.6.1**: **glass on rounded box, rounded cylinder, capsule and torus** no longer path traces black. Rays that had
  refracted into these shapes stopped at the surface they had just crossed and got trapped; they now march out properly.
- **2.6.0**: **Space group** section: grow the maps from any of the 230 crystallographic space groups (seed points ×
  symmetry operations, contraction, depth, unit cell per crystal system or unlocked), as a solid tree or an attractor;
  find a group by number, symbol or example; seven Space group presets.
- **2.5.0**: **stacked variations** in Tree, Graph and Chaos mode: **＋ Add variation** under a map's variation adds
  another, each with its own amount and parameters, applied in order; reorder and remove them. Scripts stack repeated `var`s.
- **2.4.0**: **flame variations are editable.** With a flame open, the Map palette shows each transform's variations
  (amount and every parameter) instead of just their names; add, remove and reorder them. Saved with the map.
- **2.3.1**: the **status line** (object count, render progress, path-trace samples) is back: in the top bar on desktop,
  over the top-left of the view on phones. It had been hidden with the old header when the app moved to snicker-kit.
- **2.3.0**: **wireframe shapes** — Cube, Tetrahedron, Octahedron, Icosahedron, Dodecahedron, Pyramid, Hex prism, Cylinder
  (edges) and Sphere (rings), built from round bars, with a **Bar thickness** control that also sets the Frame's bars;
  in both renderers, the solid mesh and exports. Saved per-shape materials for the solid mesh follow it to its new slot.
- **2.2.0**: **edge shapes** — Rounded box, Bevelled box, Rounded cylinder, Capsule, Hex prism and Wedge, with an **Edge size**
  control; in both renderers, the solid mesh, exports and greebles.
- **2.1.0**: the selected map's settings (Enabled, Type, Translate/Rotate/Scale, Branching, Variation, Colour) move into their own **Map** section — a second palette beside Maps on desktop, its own tab on phones. Campfire / JWildfire variation parameters are now sliders like every other control, with a number box that steps by 0.001 (whole numbers for integer parameters); typing a value past a slider's end still works.
- **2.0.0**: **shared desktop controls (snicker-kit)**: section rail + floating palettes on desktop, the kit's docked view and tabs on phones; Export menu with any size (path-traced and flame renders included); long labels get full-width fields.
- **1.22.0**: **volumetric fog in the path tracer** (Render tab): light scatters in the air, so the sun and placed lights
  make beams through gaps in the structure — god rays. Density, colour, forward scatter, height (ground fog) and extent.
- **1.21.3**: **🎲 Build** (header, Structure tab, key B), as in Structure Synth: a new random seed and a rebuild, so rules
  with several versions, Pick one, chances below 1 and chaos points all come out differently. An unedited EisenScript import
  with `random[a,b]` is imported again so those values are picked afresh. The camera stays put.
- **1.21.2**: **EisenScript import fixes.** Scripts that work in Structure Synth no longer fail with “Rule … is not defined”:
  keywords and rule names are case-insensitive (`Rule R1` / `r1`), and the preprocessor runs first — `#define NAME value` (with
  or without a GUI hint like `(float:0-90)`, nested defines allowed), `random[a,b]`, `#` comment lines; other `#` commands are
  skipped with a note.
- **1.21.1**: **Opening a flame no longer freezes the view.** Some flames are slow per point, or hide most of their points, and building the chaos points for them could stall the page for seconds (8 s for one test flame).
  - With flame density, framing now uses a sample of up to 30k points, built within 250 ms. The density renderer iterates on its own anyway.
  - Primitives stop after 2 s, with a note.
  - Each batch from Campfire's iterator takes at most about 20 ms.
  - This release also ships 1.21.0, which hadn't reached main.
- **1.21.0**: **Campfire variations in Tree and Graph mode.** Every Campfire variation was tested automatically for determinism and smoothness; the 552 that pass bend tree and graph structures. The rest are greyed in the list, with the reason. Campfire now loads only when the variation list opens (or a flame or a cf: map needs it). pre_ and post_ variations act on the point itself.
- **1.20.0**: **Campfire's variations and JWildfire flames.**
  - Chaos mode can use any of Campfire's 1000+ JWildfire variations from the searchable picker, with their parameters.
  - **🔥 Open flame…**, a drop, or the shelf turns a `.flame` into chaos maps that Campfire's own iterator draws: every variation, finals, xaos and post symmetry.
  - Each map's 3D transform is exact and editable, so a 2D flame can be lifted into 3D.
  - Campfire is a pinned git submodule, loaded on demand.
- **1.19.0**: greebles on **plates, cylinders, cones, spheres and the polyhedra**, not just boxes.
- **1.18.0**: **greebles on the floor, walls and ceiling** — per-plane style and settings, tiled, hidden with their wall,
  path traced with the scene.
- **1.17.0**: six more greeble styles — **Hex pads**, **Radial**, **Rooftop**, **Ribs & trusses**, **Kitbash scatter**,
  **Branch circuits** — and **One style per block** for Mixed.
- **1.16.0**: **Detail (greebles)** in the Shape tab: panels, pipes, conduits and chip cells built as real parts on the faces of
  every box (styles after Greeb's map engines), with density, size, relief, faces, shading, material, glow accents, a part budget
  and a seed. New **Greeble City** preset. Saved in scripts as `set greebles { … }`.
- **1.15.0**: **Placement** (Structure tab): turn, scale and move the whole finished structure, with quarter-turn buttons,
  **Stand on floor** (lowest point at y = 0, centred) and **Reset**. Every renderer, the solid mesh and all exports follow it; it is
  saved in presets and scripts (`set place { … }`), written to EisenScript as an outer block, and read back from imported start
  transforms.
- **1.14.1**: a **full room**: ceiling, right wall and front wall join the floor, back and left walls (**Full room** button);
  the path tracer takes up to six planes. Loading a .json preset now restores its planes properly. Help and README fixes.
- **1.14.0**: **Glow** (emissive) material with bloom; **GLB (glTF)** export with materials; **scene image** from the shelf, a file
  or a drop (background, path-traced environment, plane texture); **animation & video** (turntable, morph A → B, growth;
  frame-accurate MP4 + WebM); **Structure Synth** import of `color random` / `colorpool`, `alpha`, `triangle[…]`, primitives with
  their own transforms and several per rule; **orthographic camera**, field of view and **saved views**; in-app **help**.
  New **Neon City** preset.
- **1.13.0**: Campfire's **image size** choices (view multiples, presets grouped by aspect, custom width × height), with an
  export frame in the view that every renderer matches.
- **1.12.0**: Campfire-style **variation picker**: a search box with a big multi-column list on desktop and a full-screen sheet
  on phones, grouped by type and alphabetical.
- **1.11.1**: chaos-game primitives take **materials per map** (each point keeps the material of the last map that set one, like its
  colour). Fixed: in the fast preview, glass with nothing solid behind it was invisible (all-glass structures showed nothing).
- **1.11.0**: 28 more variations (56 in all), grouped in the menu. Mandelbox boxfold and spherefold, kaleido, spherize, helix,
  modulus and splits, plus 21 classic flame variations. New **Folded Sponge** preset.
- **1.10.1**: path tracer: lights make highlights on glossy and metal surfaces and show in sharp reflections even with the bulb
  hidden (**Show bulb** is now camera only). New **Glossy shine** slider.
- **1.10.0**: placeable **point lights** (up to four) in the preview and the path tracer (soft and glass-tinted shadows,
  visible bulbs), placed by clicking or dragging in the view. Clicks on the structure now hit it in the fast preview too
  (light placement and focus picking).
- **1.9.0**: 17 new variations (28 in all), and **parameters** for variations, with sliders, `var waves .4 ampx .5 …` in the script,
  and mutation in the Variations gallery.
- **1.8.1**: the side panels swap places on desktop: Shape … Export on the left, Structure … Script on the right.
- **1.8.0**: Campfire's snapping **grid** in the triangle editor. **Iris** gradients for depth colouring, plus a new flame-style
  **Gradient by map** colour mode. **⇄ Shelf** button for the shared image shelf.
- **1.7.0**: Campfire-style **triangle editor** for maps (XY / YZ / ZX planes; Move / Rotate / Scale drag modes, right-drag
  rotate, wheel scale, corner reshaping). Exact **shear** as a map matrix (`m` in the script and in EisenScript import and export).
- **1.6.2**: five more starter presets: Simple Ring, Spiral, Slices, Branch and Triangle.
- **1.6.1**: **Techno City** preset: a self-similar greeble city (tower tiles, terraces, combs, pipe fields, plazas).
- **1.6.0**: flame-style variations work in Tree and Graph mode as well as the chaos game, composed exactly per
  copy. New **twist**, **bend** and **taper** variations, and three presets. The Variations gallery can mutate variations.
- **1.5.1**: **⟲ Defaults** resets everything to factory settings. **Simple Start** (one box, one map) is the new starting preset.
- **1.5.0**:
  - **Script panel**: a lossless, two-way text form of the whole structure, with live or Ctrl+Enter apply, line-numbered errors and a syntax sheet.
  - **Variations gallery**: 8 mutations around the current design; click one to adopt it and breed again.
  - **Rule graph**: click a rule or arrow to edit it, drag rule→rule to add a map, and expand to a large view.
  - **Building blocks**: subdivide, fractal, growth and fill patterns that create their terminal rules.
- **1.4.0**:
  - Materials per rule, per map and per shape (matte / glossy / metal / mirror / glass). Glass draws see-through in the fast preview; in the path tracer it refracts and lets tinted light through for its shadows.
  - **Thin axes** for rules (bars and panes keep a fixed world thickness in stretched cells) and **Plate thickness**.
  - New preset **Glass Megastructure**: recursive box subdivision with frames, glass panes and white panels.
- **1.3.2**: depth-of-field focus: **◎ Pick focus point** (click or tap the spot that should be sharp; it stays locked while you orbit), a Focus distance slider that is always visible, and an on-screen focus marker. Fixes the Focus slider only appearing after a panel rebuild.
- **1.3.1**: added the “Created with help from Claude AI” credit.
- **1.3.0**:
  - Two-panel desktop layout.
  - Scene planes (floor/back/side) with patterns and finishes; planar mirror reflections in the fast view.
  - Progressive path tracer (BVH worker, analytic primitives, solid-mesh triangles, sun + sky, matte/glossy/metal/mirror/glass, depth of field, hi-res renders).
  - Plate primitive.
- **1.2.0**:
  - Random-walk rules (one map per visit by weight), start copies with a copy transform.
  - Structure Synth–style blend / set-colour.
  - EisenScript importer.
  - Max depth now counts like EisenScript (times a rule is active along the path).
  - Graph export is compact when exact and unrolled otherwise.
  - New presets: Tentacles, Corkscrews, Kelp Forest.
- **1.1.0**:
  - Graph IFS mode (multiple rules, targets, max depth → fallback, per-rule primitive/shape/colour) with exact EisenScript export.
  - Sphere-inversion maps (Möbius / Kleinian) in every mode.
  - Solid tab: voxel → watertight mesh with STL/OBJ export.
  - Flame density renderer for chaos mode.
  - New presets: Tree with Leaves, Fern Fronds, Menger ↔ Tetrix, Kissing Pearls, Tetra Pearls, Kleinian Dust.
- **1.0.0**: first release. Tree and chaos modes, 11 presets, SSAO renderer, PNG/OBJ/MTL/STL/EisenScript/JSON export.

## License
MIT © 2026 Brad Stefanov (snicker02)

---

Created with help from Claude AI
