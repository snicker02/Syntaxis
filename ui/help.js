// Syntaxis — in-app help (the ? Help button, or the ? / F1 keys).
// MIT © 2026 Brad Stefanov (snicker02)

const k = s => `<kbd>${s}</kbd>`;

export const HELP = [
  {
    title: 'Getting started',
    html: `<h4>What Syntaxis makes</h4>
<p>Syntaxis builds 3D structures from an <b>IFS</b> (a set of transforms applied over and over), the way Structure Synth and BrowserSynth grow them from EisenScript rules. Each <b>map</b> moves, turns and shrinks a copy; repeating the maps on every copy gives branching trees, spirals, cities and fractals.</p>
<h4>A first structure</h4>
<ol>
<li>Pick a preset in <b>Structure</b> (the <i>Start</i> group is a good beginning), or press <b>⟲ Defaults</b>. Every visit starts fresh; <b>↺ Resume</b> in the top bar brings back where you left off last time.</li>
<li>Open <b>Maps</b> and drag the sliders, or grab the triangle editor: drag a corner to scale and turn, the middle to move.</li>
<li>Raise <b>Depth</b> for more levels. With <b>Confirm changes before applying</b> on, big changes wait for <b>Apply</b> (or ${k('Enter')}).</li>
<li>Wrap an image on the structure in <b>Scene → Texture</b> (Tint, Image colours or Grime), and add <b>Weathering</b> (per-part paint, chipped edges, rust streaks, dirt); tick <i>In the path tracer</i> to path trace them.</li>
<li>Switch <b>Render → Renderer</b> to <i>Path traced</i> for the final look, then <b>Export → Save PNG</b>.</li>
</ol>
<h4>Simple, My setup and Full</h4>
<p>The three buttons at the top choose how much you see. <b>Simple</b> has a few big buttons, <b>My setup</b> shows the settings you tick, <b>Full</b> shows everything in this guide. They never change the structure.</p>
<h4>The sections</h4>
<p>The structure side holds <b>Structure</b>, <b>Rules</b>, <b>Maps</b>, <b>Space group</b>, <b>Hopper crystal</b> and the <b>Script</b>. The look side holds <b>Shape</b>, <b>Colour</b>, <b>Scene</b>, <b>Render</b>, <b>Solid</b> and <b>Export</b>. Each opens from the rail on the left. On a phone the sections become tabs under the view.</p>
<p><b>🎲 Build</b> picks a new random seed and rebuilds, like Structure Synth’s Build: rules with several versions, <i>Pick one</i> and chances below 1 come out differently each press.</p>
<p><b>✦ Variations</b> opens the mutation grid: changed copies of the current design. Click one to adopt it and breed again. ${k('Ctrl')}+${k('Z')} / ${k('Ctrl')}+${k('Y')} undo and redo.</p>`,
  },
  {
    title: 'Modes',
    html: `<h4>Tree</h4>
<p>Every map is applied to every copy, level after level, up to <b>Depth</b>. <b>Draw</b> <i>Leaves only</i> shows the last level; <i>Every level</i> shows them all (branches). <b>Pick</b> <i>one</i> chooses one map at random per copy (weights <b>w</b>), which makes lighter, irregular growth.</p>
<h4>Graph (rules)</h4>
<p>Like EisenScript: several named <b>rules</b>, each with its own maps, and every map points at a target rule. A rule can draw a shape (always, at the leaves, or never), stop after its own <b>maxdepth</b> and hand over to a fallback rule, set a colour on entry or a material. The <b>Rules</b> tab shows a graph of who calls whom.</p>
<h4>Chaos game</h4>
<p>Picks one map at random for each of many points, like a flame fractal. Draw each point as a small shape, or switch <b>Render as</b> to <i>Flame density</i> for a glowing point cloud with brightness, gamma and vibrancy.</p>
<p>With a <b>.flame</b> open (Structure → Open flame…, or drop it on the view), the Map palette's <b>Flame variations</b> shows each transform's variations: change their amounts and parameters, add any Campfire variation, or remove one.</p>
<h4>Placement</h4>
<p>At the bottom of <b>Structure</b>: turn, scale and move the whole finished structure (quarter-turn buttons, <b>Stand on floor</b>, <b>Reset placement</b>). It changes which way is up and where exported models sit, not the structure itself.</p>
<h4>Copies</h4>
<p><b>Copies</b> repeats the whole structure through one more transform (a ring of twenty, a spiral staircase).</p>`,
  },
  {
    title: 'Space groups',
    html: `<p><b>Space group</b> builds the maps from one of the 230 crystallographic space groups. Each <b>seed point</b> is copied by every symmetry operation of the group, and each copy becomes a map: it keeps that copy of the seed fixed and applies the operation’s rotation or mirror, shrunk by the <b>Contraction</b>.</p>
<p>Pick a group from the list, step with <b>‹ Prev</b> / <b>Next ›</b>, or type a number, symbol or example in <b>Find</b> (227, Fd-3m, spinel) and press ${k('Enter')}. <b>Build as</b> <i>Solid</i> grows a tree; <i>Attractor</i> runs the chaos game. Big groups have hundreds of maps, so the tree uses an evenly spaced subset that fits <b>Max objects</b>; the attractor uses them all.</p>
<p>The <b>Unit cell</b> shows only the lengths and angles its crystal system allows. <b>Unlock</b> frees them all for distorted, less symmetric shapes. Changing anything here replaces the maps; Undo brings them back.</p>`,
  },
  {
    title: 'Isometric sculptures',
    html: `<p><b>Isometric</b> builds bar sculptures on the cube lattice in place of the maps: <b>Hexagon rings</b> (cube loops that read as hexagons, offset so they interlock), <b>Impossible triangles</b> (x-y-z runs whose ends meet only in the view), a <b>Symmetric lattice walk</b> (a random path repeated around the cube diagonal, 3- or 6-fold), <b>Scattered hooks</b>, a <b>Fractal lattice curve</b> (every edge replaced by a small motif, level after level), the <b>3D Hilbert curve</b> or a <b>Space frame</b> (a grid with bars removed at random). <b>Seed</b> picks the random choices; for the regular patterns <b>Randomness</b> sets how much it changes them (<b>🎲 New seed</b> turns it on). Under <b>Bars</b>: square, flat or round profile, solid / notched / open corners, and colour by direction, path, piece or depth. <b>◇ Isometric view</b> looks straight down the diagonal in orthographic, where the axes sit 120° apart and the bars seem to interlock. Metal plus the path tracer gives the welded-steel look. Script: <code>set iso { … }</code>.</p>`,
  },
  {
    title: 'Hopper crystals',
    html: `<p><b>Hopper crystal</b> makes fractal bismuth crystals (from Hopperforge). <b>Build as: Maps</b> writes one map per growth rule using the <b>Hopper</b> shape, so you can edit the maps, add variations and use rules; its oxide-film colours go into the gradient, which any Iris gradient can replace. <b>Free growth</b> is the original random grower, in place of the maps. Each crystal is a stack of square <b>Steps</b>: a <b>Bowl</b> steps down into a hollow middle like a real hopper, a <b>Ziggurat</b> steps up to the middle. <b>Spiral twist</b> turns each step a little against the one below; <b>Hollow walls</b> leaves only a shell under the steps.</p>
<p>The fractal part: every crystal can grow smaller ones <b>on its corners</b>, <b>off its faces</b> (sideways, at 90°), <b>on its terraces</b> and <b>stacked on top</b>, for as many <b>Levels</b> as you set. Each slider is the chance of that kind of growth; <b>Child size</b> is how big the new crystals are.</p>
<p><b>Oxide film</b> colours each crystal by thin-film interference in its Bi₂O₃ layer, the way real bismuth gets its gold → magenta → blue → teal. <b>Film (nm)</b> sets the first crystal's oxide thickness; each level and each step gets thicker. Use <b>Metal</b> and the path tracer for real reflections. Script: <code>set hopper { levels 5 profile ziggurat … }</code>. <b>Back to maps</b> turns it off; the maps were kept.</p>`,
  },
  {
    title: 'Maps & variations',
    html: `<h4>Map settings</h4>
<p><b>x y z</b> move, <b>rx ry rz</b> turn (degrees), <b>s</b> scales (unlock for separate x, y, z). <b>w</b> weights random picks, <b>p</b> is the chance the map is used at all. <b>Prim</b> and <b>Material</b> override the shape and finish of the copies this map makes.</p>
<h4>The triangle editor</h4>
<p>As in Campfire: each map is a triangle on a plane (XY, XZ or YZ). Drag the middle to move, a corner to rotate and scale, or pick a mouse mode (move / rotate / scale) above it. The grid can snap. A dragged triangle can shear; the map then keeps its exact matrix.</p>
<h4>Variations</h4>
<p>A variation bends a map after its affine part (twist, waves, spherical, and 50-odd more, grouped and alphabetical in the picker). <b>Amount</b> blends it in; many have their own parameters (wave amplitude and frequency, for example). Bends compound down the levels. <b>＋ Add variation</b> stacks more on a map: each bends the result of the ones above, with its own amount; in scripts, write several <code>var</code>s in the braces.</p>
<h4>Inversion</h4>
<p>A map of <b>Type</b> <i>Sphere inversion</i> turns space inside out around a sphere — the classic Apollonian and Kleinian look.</p>`,
  },
  {
    title: 'Script & EisenScript',
    html: `<h4>The Script tab</h4>
<p>The whole structure as text, in an EisenScript-like syntax: edit it and press <b>Apply</b> (${k('Ctrl')}+${k('Enter')}). The syntax reference is under the editor. Script, sliders and the graph stay in step.</p>
<h4>Importing Structure Synth / BrowserSynth</h4>
<p><b>Export → Import script…</b> (or drop an <code>.es</code> file on the view) reads EisenScript: rules with weights and maxdepth, ambiguous rules, <code>N * { … }</code> loops, <code>x y z rx ry rz s fx fy fz m</code>, <code>hue sat b color blend</code>, <code>color random</code> with <code>set colorpool</code> (randomhue, randomrgb, greyscale, list:…), <code>alpha</code> (becomes Glass), and the primitives box, sphere, cylinder, grid, line, point and <code>triangle[x,y,z;x,y,z;x,y,z]</code>. Primitives with their own offsets, rotations or colours, and several primitives in one rule, are kept. Anything that can’t be matched is listed after the import.</p>
<h4>Exporting</h4>
<p><b>Download .es</b> writes EisenScript for Tree and Graph modes, to paste into BrowserSynth or Structure Synth.</p>`,
  },
  {
    title: 'Shapes, materials & colour',
    html: `<p><b>Shapes of your own</b> (Shape section): four places for 3D models to build with. Send a city, county or state from <a href="https://snicker02.github.io/Landitory/" target="_blank" rel="noopener">Landitory</a> with its Shelf, or load an OBJ or STL file (or drop it on the view). Each is then a <b>Primitive</b> for the structure, a rule or a map. They stay in this browser; share links carry only the structure.</p>
<h4>Shapes</h4>
<p>Box, sphere, cylinder, cone, torus, tetra-, octa- and icosahedron, frame (edges), plate — and the edge shapes: rounded box, bevelled box, rounded cylinder, capsule, hex prism and wedge. <b>Edge size</b> sets how round or bevelled their edges are. The wireframes — cube, tetra-, octa-, icosa-, dodecahedron, pyramid, hex prism and cylinder (edges), and sphere (rings) — are round bars along the edges; <b>Bar thickness</b> sets them and the frame's bars. <b>Shape scale</b> and <b>stretch</b> size them inside each copy.</p>
<h4>Detail (greebles)</h4>
<p><b>Add detail (greebles)</b> covers boxes, plates, cylinders, cones, spheres and the polyhedra with small machined parts — panels, pipes, wiring, chip cells, hex pads, dishes, rooftop kit, trench ribs, kitbash scatter, branching circuits, Greek keys, grilles, bricks, riveted plates, machinery (portholes, robot arms, hanging cables, balconies and ladders, fans, tanks, signboards — Machine mix puts them on plating; Accent paint colours some parts), or the isometric styles — cubes and ziggurats, stairs, cube and hexagon frames, all boxes on the face's own axes (or a mix, per face or per block; Isometric mix keeps to the on-axis styles; <b>My mix</b> lets you tick exactly which styles to mix) — as real geometry. On an Isometric sculpture, <b>Greebles on the bars</b> in the Isometric section sizes them from the bar width. <b>Detail size</b> is the same across the whole structure, so big blocks get more parts; <b>Max parts</b> caps the count, biggest blocks first. Try the <i>Greeble City</i> preset.</p>
<h4>Materials</h4>
<p>Matte, Glossy, Metal, Mirror, Glass and <b>Glow</b> (emissive). Set one per shape in the <b>Shape</b> tab, or per rule or map. Glow lights the scene in the path tracer and blooms in the fast preview (Glow strength, Bloom, Bloom radius).</p>
<h4>Colour</h4>
<p><i>Hue/sat/bright shifts</i> pushes each copy’s colour a little per map (EisenScript style). <i>Blend toward map colours</i> mixes in each map’s colour. <i>Gradient by depth</i> and <i>Gradient by map</i> use an Iris gradient from the shared library. Maps set to <b>Random colour</b> draw from the <b>Colour pool</b>.</p>`,
  },
  {
    title: 'Scene, lights & images',
    html: `<h4>Floor and walls</h4>
<p><b>Scene</b> has a floor, a ceiling and four walls (back, left, right, front) — <b>Floor + walls</b> or <b>Full room</b> switches them on together. Each has a gap, size, pattern (solid, checker, grid lines or the scene image), colours and a finish (matte, glossy, metal, mirror). Each can also carry <b>greebles</b> of its own (any style, tiled across it); wall greebles hide with their wall. Walls hide when you orbit behind them, so you can always see in. In the path tracer a ceiling shades the sun: light a closed room with point lights or Glow.</p>
<h4>Lights</h4>
<p>Up to four point lights, placed by clicking the view (<b>◎ Place</b>) or with sliders, each with colour, strength, reach and bulb size. <i>Show bulb</i> draws the bulb; a hidden bulb still lights the scene and shows in reflections.</p>
<h4>Scene image</h4>
<p>Load a picture (<b>Load image…</b>, drop it on the view, or send it from the <b>⇄ Shelf</b> of another snicker02 app). Use it as the <b>Background</b>, as the path tracer’s <b>Environment</b> (a 2:1 equirectangular panorama lights and reflects best; set strength and turn), or tiled on a floor or wall with pattern <b>Image</b>. It stays in this browser until you remove it.</p>`,
  },
  {
    title: 'Rendering & camera',
    html: `<h4>Fast preview</h4>
<p>The raster view with ambient occlusion, reflections in mirror planes, glass and glow bloom. Supersampling smooths edges.</p>
<h4>Path traced</h4>
<p>Progressive, physically based: soft shadows, real glass, metal roughness, glowing materials, depth of field (<b>Blur</b> plus a focus point you can click), environment lighting. It refines while the view is still.</p>
<h4>Fog and god rays</h4>
<p>In <i>Path traced</i>, <b>Fog density</b> fills the air with light-scattering mist. Light through gaps in the structure — from the sun or a placed light — shows as beams. Keep the background dark and ambient low for the strongest rays; <b>Fog height</b> makes ground fog.</p>
<h4>Camera</h4>
<p>Drag to orbit, right-drag or ${k('Shift')}+drag to pan, wheel to zoom, double-click to fit. <b>Field of view</b> sets the lens; <b>Orthographic</b> removes perspective (good for architectural and isometric looks). <b>Save view</b> remembers up to nine cameras; press ${k('1')}–${k('9')} to jump back. Saved views travel with saved .json presets.</p>`,
  },
  {
    title: 'Animation & video',
    html: `<h4>Three kinds</h4>
<ul>
<li><b>Turntable</b> — the camera circles the structure (any number of turns, either way).</li>
<li><b>Morph A → B</b> — press <b>Set A</b>, change maps, colours, variation amounts or the camera, then <b>Set B</b>. Every number blends; switches, shapes and materials swap halfway. <i>There and back</i> makes a seamless loop. A and B need the same rules and number of maps, so make B from a copy of A.</li>
<li><b>Growth</b> — the structure builds up level by level (or the point cloud fills in).</li>
</ul>
<p>Morph and Growth can turn the camera at the same time. <b>Preview</b> plays it live in the view.</p>
<h4>Recording</h4>
<p>Frames render one at a time at full quality in the current renderer — path traced and flame too — so nothing is dropped, however slow a frame is. You get <b>MP4</b> (H.264) and <b>WebM</b> (VP9) from the same pass. ${k('Esc')} cancels.</p>`,
  },
  {
    title: 'Export & sharing',
    html: `<h4>Images</h4>
<p><b>Image size</b> offers multiples of the view, presets by shape (16:9, 1:1, 9:16…) or a custom size; a frame in the view shows what an exact size will contain. Path-traced PNGs render progressively at that size.</p>
<h4>3D models</h4>
<p><b>GLB (glTF)</b> keeps materials (glass, metal, glow and the rest) and colours — it opens in Blender, three.js and most 3D viewers. <b>OBJ + MTL</b> and <b>STL</b> are there too. The <b>Solid</b> tab fuses everything into one watertight surface for 3D printing (STL, OBJ or GLB).</p>
<h4>Presets and links</h4>
<p><b>Save .json</b> keeps the structure and the render settings; <b>Copy share link</b> puts the structure in a URL. <b>⇄ Shelf</b> passes the current image to other snicker02 apps.</p>`,
  },
  {
    title: 'Keys & touch',
    html: `<table class="keys">
<tr><td>${k('Enter')}</td><td>Apply pending changes</td></tr>
<tr><td>${k('Ctrl')}+${k('Z')} / ${k('Ctrl')}+${k('Y')}</td><td>Undo / redo</td></tr>
<tr><td>${k('Ctrl')}+${k('Enter')}</td><td>Apply the script</td></tr>
<tr><td>${k('B')}</td><td>Build: a new random seed (rules with several versions come out differently)</td></tr>
<tr><td>${k('1')}–${k('9')}</td><td>Go to a saved view</td></tr>
<tr><td>${k('Esc')}</td><td>Cancel a render or recording, close a dialog</td></tr>
<tr><td>${k('?')} or ${k('F1')}</td><td>This help</td></tr>
</table>
<h4>Mouse</h4>
<p>Drag orbit · right-drag or ${k('Shift')}+drag pan · wheel zoom · double-click fit.</p>
<h4>Touch</h4>
<p>One finger orbits · pinch zooms · two fingers pan · double-tap fits.</p>`,
  },
];
