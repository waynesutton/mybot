# Broski Person Avatar: Research Grid

Research only (Dec 14, 2026, PT). Nothing in the app was changed or deployed. Companion Page: https://cursor.com/canvas/store-2dc90f44-3635-4dbf-b6a6-3f0e484a5e69/d2f8c738-8f92-414c-803b-1172f4f91e3f Compiled for Wayne Sutton's Broski 3D avatar playground (https://secret-bass-765.convex.site).

## Recommendation (read this first)

> Build Person as a hybrid that keeps our raw WebGL2 engine: a head-and-shoulders mesh generated from a parametric SDF recipe (our own, no license risk), shaped by sliders and ARKit-style blendshapes, with every fine detail (skin pores, iris, brows, lashes, lips, freckles) computed analytically in the fragment shader so nothing is a bitmap that can blur. Hair, glasses and hats are swappable meshes on a head transform. Zoom quality comes from five layers: DPR-exact backing store with a pixel-count budget, 4x MSAA in our own framebuffer, analytic shader AA (fwidth) plus Toksvig-style specular AA, procedural detail that fades its high-frequency octaves by pixel footprint, and an idle accumulation pass that supersamples when the camera stops. We do not need three.js, VRM or Gaussian splats for the MVP.

Why not the alternatives: a fully raymarched head (Option A) gives infinite zoom but its per-pixel cost is too high for an iPhone 13 at DPR 3 once hair and glasses are added. VRM and three.js (Option C) bring a large dependency, an anime look and per-model licenses, and VRoid sample models may not be used to build a character-creation service. Gaussian splats are photoreal captures that are hard to customize and soft when zoomed past their training resolution.

Real-device caveat: the app has only been measured in software GL so far (task.md says real iPhone is untested), so every performance number below is a target to validate on Wayne's phone in a Phase 0 spike, not a measurement.

## What the app does today (checked in code)

- Raw WebGL2, no three.js. Vite + TypeScript, bundle about 273 KB JS and 81 KB CSS (dist as built Dec 14). Convex static hosting.
- Six styles in src/engine.ts: broski, glow, orb, clay, feelings (default), joystick. The head is a generated mesh (HEAD_VS and HEAD_FS) with vertex-shader effects (spikes, melt). The body is a generated mesh (BODY_VS and BODY_FS). A flat 2D path (FLAT_VS and FLAT_FS) exists too.
- Eyes and mouth are drawn analytically in the head fragment shader as signed distance fields with fwidth edge smoothing (engine.ts around line 479), so the project already uses the right idea for crisp features.
- Mouth uniform uMouth = (visibility, open, curve, width); lip-sync today is audio level to mouth open. Camera mimic uses a shared MediaPipe FaceLandmarker (src/camhub.ts, src/mimic.ts) that already reads ARKit-named blendshapes such as jawOpen and eyeWide. Chat TTS is ElevenLabs v4 Turbo via /api/tts.
- Canvas: getContext('webgl2', antialias: true) on the default framebuffer, no custom framebuffer. Backing store = client size x min(devicePixelRatio, 2). An iPhone 13 has DPR 3, so today it renders at two thirds of native resolution.
- Camera: orbit yaw and pitch, zoom distance clamped to 2.2 to 11 (default 5.2), pinch and wheel zoom, resetView (double click and double tap reset are in progress in 1.24.1).
- Other features Person must work with: Emote (Type) and the emote wheel, assistant states, Chat (listen and reply) with voice commands, Scope, Clone, Demo, Clean view, Liquid Glass UI, joystick and the background picker.

## The style: Pixar stylized 3D

Reference set (not embedded here): five Pixar images shared by Wayne. Young Ellie from Up in a leather aviator cap and big round goggles with huge eyes and a gap tooth; grown-up Ellie with a pink headband and auburn bob; Ellie as an older woman with a grey bun, thin rectangular glasses and rosy cheeks; Russell in a scout cap and sash; and The Incredibles family in red suits with black eye masks. Common traits: oversized heads and eyes, soft rounded forms, glowing skin, clumped hair, warm soft light with rim light.

| Trait | What the look does | Cheap approximation in WebGL2 |
| --- | --- | --- |
| Proportions | Head about 1/4 to 1/3 of body height, eyes 1.5 to 2x realistic size, small nose, simplified ears, strong silhouette read per character (round, square, pear). | Head-scale, eye-size and nose-size sliders that go past realistic; shape morphs; exaggerated defaults. Keep a 'stylization' master slider. |
| Eyes | Large, wet, glossy: big iris, big catchlights, thick upper lid line, expressive lids and brows carry most acting. | Procedural iris and pupil on a sphere, two SDF catchlights that stay screen-stable, cornea parallax fake, lid line as SDF; lids driven by blink and squint weights. |
| Skin | Subsurface scattering gives a soft warm glow; very low pore detail, slight blush in cheeks, nose, ears. | Wrap lighting plus pre-integrated skin LUT (Penner) or curvature-based analytic SSS; red-shifted terminator; thin-shell glow in ears and nose via thickness; mild noise detail; blush mask by SDF. |
| Hair | Hand-sculpted chunky clumps, not strands: 30 to 150 smooth tubes or sheets with a bright anisotropic highlight band and a rim. | Clump meshes with smooth normals, Kajiya-Kay style anisotropic highlight, flat-ish toon ramp blend, alpha-to-coverage on edges. No strand sim for MVP. |
| Shading model | Physically inspired but art-directed: soft diffuse, restrained specular, saturated shadows (warm to cool shifts), not hard cel shading. | Half-lambert plus colored shadow ramp (a 1D LUT), subtle PBR specular with roughness 0.4 to 0.6, ambient from a small SH or hemisphere color; not full toon outlines. |
| Lighting | Warm key, cool fill, strong rim or kicker, soft shadows, gentle ambient occlusion. | Three analytic lights in the shader (key, fill, rim), fake AO from SDF or vertex-baked AO, rim term already in lightIt(). Tint rim by the active background color. |
| Toon vs PBR | Feature-film look is PBR with SSS and hand-tuned shaders; the 'toon' feel comes from simplified shapes, not flat shading. | Use a PBR-lite model with art-directed ramps. Offer a Toon toggle later (stepped ramp) since VRM and anime fans expect it. |

> IP note: build something inspired by the style (proportions, shading, lighting, chunky hair), never the Disney or Pixar characters. No Ellie, Russell or Incredibles likenesses, no soda-cap badge, no Wilderness Explorer sash, no 'Up' names or logos in presets. Generic presets only (for example 'Flight cap and goggles', 'Round glasses and grey bun'), drawn originally. Do not store or embed the reference images in the app or on the Page.

Pixar's own published work on skin is a good technical reference: Christensen and Burley, 'Approximate Reflectance Profiles for Efficient Subsurface Scattering' (graphics.pixar.com/library/ApproxBSSRDF).

## Customization axes grid

| Axis | Technique | Maps to (our stack) | Assets or source | MVP? |
| --- | --- | --- | --- | --- |
| Skin tone | Albedo color uniform from a curated palette plus undertone slider | uSkin vec3, undertone shifts hue toward warm or cool; blush color derived | Our own palette (about 12 swatches plus custom) | Yes |
| Skin shader | SSS approximation, procedural pores and freckles, blush, age spots | Fragment shader, object-space 3D noise with fwidth octave fade; uniforms for pore strength, freckles, blush | Procedural; Penner pre-integrated skin, GPU Gems 3 ch.14 | Basic yes |
| Head and face size | Global scale plus macro morphs (width, length, cranium) | Vertex shader scale and morph weights, or re-mesh from SDF params | Own SDF recipe or MakeHuman targets (CC0) | Yes |
| Face shape (jaw, chin, cheeks, nose, ears) | Morph targets or SDF parameters | About 10 sliders; each is one morph delta set or one SDF parameter | Own authoring; MakeHuman targets as reference | Yes (6 to 8) |
| Eyes (color, size, spacing, shape) | Procedural iris on eyeball sphere; shape by lid SDF; spacing and size by eye-socket transform | uniforms for iris color, ring color, pupil size, catchlight; eye transform | Procedural | Yes |
| Eyebrows | SDF brow shape in face-local 2D (thickness, arch, length, tilt) with soft edge; strand-like noise texture by procedural stripes | Fragment shader decal; brow blendshapes move the decal origin | Procedural; MSDF optional for fancy shapes (msdfgen) | Yes (6 styles) |
| Mouth and lips | Lip SDF (upper and lower, fullness, width, cupid bow), mouth interior shading, jaw rotation morph, teeth strip | Existing uMouth maps to jawOpen and smile; lip color uniform | Procedural | Yes |
| Hair style | Swappable clump meshes (cards or tubes) in head space, own authoring | Mesh list per style, one shader, color uniforms | Own authoring in Blender (agent skills from bookmarks); CC0 bases for reference | Yes (8 styles) |
| Hair color and highlights | Base, tip and highlight colors, gradient along length, grey amount by age | Uniforms; grey mask noise driven by age | Procedural | Yes |
| Facial hair | Beard and mustache as shells or clump meshes | Same hair shader on small meshes | Own authoring | Later |
| Glasses (none or type, frame color, lens tint) | Attachment mesh on head transform, parametric frames from SDF extrusion or small GLBs | Attach to head bone matrix, nose-bridge anchor; lens as transparent with fresnel | Own; Poly Pizza glasses packs (check each license) | Yes (5 types) |
| Caps and hats | Attachment mesh with head-size scale and hair-hiding mask (hide hair above cap line) | Attach to head matrix; per-hat hair clip volume | Own authoring; Quaternius or Poly Pizza as shape reference | Yes (4 to 5) |
| Age | Macro slider blending: head proportion (younger = rounder, bigger eyes), cheek fullness, wrinkle normal detail, under-eye, grey hair, brow thinning | One 'age' scalar fans out to morph weights and shader uniforms (MakeHuman style macro) | Own curves; MakeHuman macro targets as reference | Yes |
| Expression | ARKit 52 weights; Feelings emotes are presets of those weights | Same weights drive jaw, lids, brows, mouth; blend with emote presets | ARKit 52 spec (Apple docs) | Yes |
| Shoulders and clothes | Shoulder width, collar shape, shirt color | Body mesh with 3 to 4 collar variants | Own | Basic (color only) |
| Makeup and tattoos | SDF decal layers (lip liner, eyeliner, blush), MSDF or PNG decals | Decal pass in face fragment shader | Own, msdfgen for shapes | Later |

## How character creators work

Four building blocks recur: morph targets (blendshapes: stored per-vertex deltas blended by a weight), modular meshes (swap or attach parts), bone-based sliders (scale or move joints in a face rig; cheap to store, many sliders), and texture or decal layers (face parts as images placed on a head).

| Product | How it works | Takeaway for Broski Person |
| --- | --- | --- |
| MetaHuman (Epic) | Blends between scanned head presets by region plus sliders; joint and blendshape rig (DNA) with strand-based groom and card LODs; Unreal-centric. | Region blending of presets is a great UX trick; photoreal and heavy, so not our target. |
| The Sims 4 Create-a-Sim | Drag handles directly on the face plus sliders; morph and bone deltas under the hood; modular hair, clothes and face overlays (makeup, details). | Direct manipulation on the model plus category tabs; layered overlays for details. |
| Ready Player Me | Modular GLB parts, ARKit 52 and Oculus visemes morph targets. Status: its standalone services (including PlayerZero) were discontinued on January 31, 2026 after Netflix acquired it (TechCrunch, Dec 19, 2025). | Never depend on a hosted avatar service. The GLB plus ARKit 52 convention survives and is worth following. |
| VRoid Studio and VRM | Slider-based creator that exports VRM: glTF, humanoid bones, expression blendshape groups, spring bones, MToon toon shader, per-model license metadata. | MToon and VRM expression names are good references; VRoid samples are free for use but not CC0 and must not be used to build a character-creation service. |
| Nintendo Mii | Parametric parts (face shape, hair, eyes and so on) chosen from catalogs, each with index, color, scale, position, rotation: a tiny record. | Store avatars as a small parameter record: trivial to save and share by URL. |
| Animal Crossing | Fixed head mesh, swappable 2D eye and mouth decals, hair meshes, color palettes. | Decals plus presets are the cheapest path to charm; our eyes and mouth are already decals in shader. |
| Fortnite | Pre-authored cosmetic bundles (outfits, back bling), not free face sliders. | Presets first: ship good preset characters alongside sliders. |
| Bitmoji | 2D layered vector parts picked from catalogs with a color for each; categories and thumbnail grids. | Category tabs with thumbnail grids and swatches are the proven mobile pattern. |
| MakeHuman and MB-Lab | Base mesh plus 'targets' (morph deltas) driven by macro sliders (age, gender, height, weight, proportions) and detail sliders; proxies for hair, eyes, clothes. MakeHuman assets are CC0; MB-Lab data is AGPL-3. | Macro sliders fan out to many targets: exactly our Age axis. Use MakeHuman only as reference or CC0 base; avoid MB-Lab. |
| Apple Memoji | Catalog categories (head, skin, freckles, hair, brows, eyes, nose, lips, ears, facial hair, headwear, eyewear), animated live by ARKit's 52 blendshapes. | Same category list as our target, and the driving model Broski's camera mimic already half-uses. |

### ARKit 52 blendshapes (compatibility target)

The 52 coefficients: eye (14) eyeBlink, eyeLookDown, eyeLookIn, eyeLookOut, eyeLookUp, eyeSquint, eyeWide, each Left and Right; jaw (4) jawForward, jawLeft, jawRight, jawOpen; mouth (23) mouthClose, mouthFunnel, mouthPucker, mouthLeft, mouthRight, mouthSmileLeft/Right, mouthFrownLeft/Right, mouthDimpleLeft/Right, mouthStretchLeft/Right, mouthRollLower, mouthRollUpper, mouthShrugLower, mouthShrugUpper, mouthPressLeft/Right, mouthLowerDownLeft/Right, mouthUpperUpLeft/Right; brow (5) browDownLeft/Right, browInnerUp, browOuterUpLeft/Right; cheek (3) cheekPuff, cheekSquintLeft/Right; nose (2) noseSneerLeft/Right; tongue (1) tongueOut.

Why it matters: MediaPipe FaceLandmarker returns these same 52 names, so camera mimic can feed Person almost directly. For speech, the Oculus 15 visemes (sil, PP, FF, TH, DD, kk, CH, SS, nn, RR, aa, E, ih, oh, ou) are the usual lip-sync set; ElevenLabs can return character-level timing (POST /v1/text-to-speech/{voice_id}/with-timestamps) which we can convert to visemes. Today's amplitude-only mouth can map to jawOpen plus mouthFunnel and mouthPucker as an MVP.

## High quality at any zoom (Wayne's key ask)

Goal: from the whole figure to an extreme eye close-up on an iPhone and a desktop, edges stay clean, features are as sharp as the screen's physical pixels allow, and nothing shimmers in motion or blurs at rest. 'Pixel perfect' here means resolution-independent definitions of every feature, rendered at device resolution.

| Layer | What to do | Why | Cost and risk |
| --- | --- | --- | --- |
| 1. Backing store | Size the canvas to the exact device pixels: ResizeObserver with devicePixelContentBoxSize where available (Chrome, Firefox), else round(clientSize x devicePixelRatio). Replace the dpr cap of 2 with a pixel-count budget (for example 2.6 MP on iPhone, 8 MP desktop). | iPhone 13 is DPR 3, so today's cap renders at 67 percent of native and softens every feature. | DPR 3 is 2.25x the pixels of DPR 2; needs layer 2 to stay fast. |
| 2. Dynamic resolution | Own framebuffer. Track a frame-time average; drop render scale 1.0, 0.85, 0.7 only while orbiting, pinching or talking is over budget; return to 1.0 about 150 ms after input stops. | Keeps 60 fps feel in motion, full sharpness at rest (where the eye judges sharpness). | Needs a blit; avoid resizing the canvas itself (reallocation flicker). |
| 3. MSAA | Render the scene into a multisampled renderbuffer (renderbufferStorageMultisample, 4 samples; check gl.MAX_SAMPLES), resolve with blitFramebuffer to the canvas, and set the context to antialias: false to avoid double work. Today the default framebuffer relies on the browser honoring antialias: true. | Cleans silhouettes, hair edges (with alpha-to-coverage) and glasses frames. MSAA does nothing for shader-interior aliasing. | About 4x framebuffer bandwidth; fine on A15 for 2.6 MP but measure. |
| 4. Post AA choices | FXAA (cheap, blurs fine lines and eyes), SMAA (better, three passes), TAA (stable on hair, needs jitter, history and motion vectors, ghosts on fast lips). Recommendation: skip FXAA and TAA for MVP; add an idle accumulation pass instead. | Eyes, lashes and lip lines are exactly what FXAA smears. | Accumulation: when nothing moves, jitter the projection by sub-pixel offsets and average 8 to 16 frames into a float or half-float buffer; reset on any motion. Cheap and gives photo-mode crispness. |
| 5. Shader-space AA | Every SDF edge uses smoothstep over fwidth(d) (we already do this at engine.ts line 479). Do the same for brows, lashes, lips, freckles, glasses lens edge. | The only AA that scales to any zoom, because the edge width is computed per pixel. | Negligible. |
| 6. Procedural detail with band-limiting | Skin pores, iris fibres and brow hair strokes use object-space 3D noise (no UV seams, no texture to magnify). Fade each octave out when its wavelength falls below about 2 pixels (use fwidth of position). | Close-ups never blur because detail is regenerated at any scale; distance never shimmers because octaves fade. | ALU cost per octave; cap at 3 to 4 octaves. |
| 7. Specular AA | Toksvig or Kaplanyan-Tokuyoshi geometric specular AA: widen roughness by the screen-space variance of the normal (dFdx and dFdy of the normal), as Filament does. | Removes sparkling highlights on bumpy skin, hair and lenses when minified. | A few ALU ops. |
| 8. Geometry density | Use smooth normals (analytic from the SDF or high-poly vertex normals), plus two mesh LODs: about 12k vertices full-body view and about 48k (one subdivision) when the camera is close. WebGL2 has no tessellation shaders, so LOD is swapped on the CPU by camera distance. | Per-pixel normals hide faceting, but silhouettes show polygons in extreme close-up unless density rises. | Memory for the second LOD; hysteresis to avoid popping. |
| 9. Textures (only where needed) | Prefer none for skin and eyes. Where a texture is unavoidable (hair strand alpha, tattoos), use 2048 px (4096 on desktop), generateMipmap with LINEAR_MIPMAP_LINEAR, anisotropy 8 to 16 via EXT_texture_filter_anisotropic, and KTX2 with Basis Universal (UASTC) when an asset passes about 1 MB (iOS transcodes to ASTC). | Mipmaps and anisotropy prevent shimmer and mush at grazing angles; Basis keeps downloads small. | KTX2 needs a transcoder (about 200 to 400 KB wasm); skip until a texture justifies it. |
| 10. SDF and MSDF decals | Brows, lash lines, lip liner, beauty marks as 2D SDF in face-local coordinates. For complex artwork (a logo, an ornate pattern) use MSDF (msdfgen) which keeps sharp corners at any magnification. | Vector-quality edges at any zoom with tiny storage. | Authoring step for MSDF; plain SDF needs none. |
| 11. Eyes | Eyeball sphere with procedural iris: radial fibres from noise, limbal darkening ring, pupil, two SDF catchlights that track the light not the pupil, cornea parallax (offset the iris by the refracted view ray), wet lower lid line, subtle sclera veins by noise. | The eye is where the viewer looks; resolution-independent iris gives clean extreme close-ups. | About 60 ALU ops, only on eye pixels. |
| 12. Hair options | Cards: textured strips, alpha-to-coverage, fast but strand textures blur when zoomed. Shells: 8 to 16 offset layers with noise alpha, soft and fur-like, heavy overdraw. Clump meshes: chunky smooth tubes with an anisotropic highlight, crisp at any zoom, matches Pixar. Real strands (TressFX style): heavy. | Clump meshes are resolution-independent and match the target look. | Authoring effort for each style. |
| 13. Gaussian splat avatars | Photoreal animatable heads from capture (GaussianAvatars) rendered with a splat viewer such as GaussianSplats3D. | Pros: photoreal. Cons: tens of MB per avatar, sort cost every frame, soft past training resolution, hair or glasses swaps and slider customization are not practical, not stylized. | Not recommended for Person. Possibly a far-future 'Clone to 3D' experiment. |

### iPhone 13 budget targets (to validate on device)

- Hardware: A15 GPU (4 core), screen 1170 x 2532 at DPR 3 (390 x 844 CSS pixels). Safari supports WebGL2 and multisampled renderbuffers.
- Pixels: cap the face pass at about 2.6 MP (DPR 2.4 effective on a full-screen canvas) while moving, 1.0x of that budget when still; allow up to the full 3 MP (DPR 3) at rest.
- Frame: 16.6 ms target while idle animating, 22 ms hard ceiling while talking with mimic running (MediaPipe already uses the GPU).
- Geometry: under 60k visible triangles including hair, under 40 draw calls, one head shader program, one hair program, one attachment program.
- Fragment: under about 250 ALU ops on face pixels, under 8 texture fetches, no loops over 4 iterations; eye pixels may spend more because they cover little area.
- Memory: under 80 MB GPU; the morph data for 20 targets x 12k vertices as half-float deltas is about 1.4 MB raw.
- Everything above is a design target. Frame times so far were measured only in software GL, so Phase 0 includes a real-phone test page.

### Extreme zoom specifics

- Extend the zoom range for Person: minimum camera distance from 2.2 down to about 0.8 with the near plane scaled to match; add one-tap focus targets (Face, Eyes, Mouth) that animate the camera and target point.
- Fade in micro detail (pores, iris fibres) as the camera approaches; fade it out as it recedes, using the same fwidth band-limiting.
- Swap to the high-density mesh LOD and the high-quality eye shader below a distance threshold, with hysteresis.
- The existing double click and double tap reset must also restore the default Person framing.

## Asset sources and licenses

| Source | What is there | License (checked) | Format | Link |
| --- | --- | --- | --- | --- |
| MakeHuman bundled base mesh and targets | Realistic human base mesh, macro and detail morph targets, proxies | CC0 1.0 for bundled core assets; third-party repository assets vary, check each | OBJ, .target, MHCLO | github.com/makehumancommunity/makehuman (LICENSE.ASSETS.md) |
| MB-Lab (ManuelBastioniLAB) | Blender add-on character generator | Code GPL-3; mesh, textures and data AGPL-3; generated characters AGPL-3 by default. Do not ship in a closed product | Blender | github.com/animate1978/MB-Lab |
| Blender Studio Human Base Meshes | Stylized and realistic head and body base meshes | CC0 1.0 (bundle v1.4.1) | Blender | download.blender.org/demo/asset-bundles/human-base-meshes/ |
| Quaternius | Low-poly characters, props, hats, accessories | Many packs CC0; newer packs use the Quaternius Asset License (free, no credit, but no resale or redistribution of the raw asset files). Check each pack page | glTF, FBX, OBJ, Blend | quaternius.com and quaternius.com/license.html |
| Kenney | Game-asset packs (blocky characters, props, UI) | CC0 1.0; credit optional | GLB, FBX, OBJ | kenney.nl/assets |
| Poly Pizza | Aggregated low-poly models including glasses packs | Per model: CC0 or CC-BY (attribution required). Check each | GLB | poly.pizza (for example the Glasses Pack by iPoly3D) |
| Sketchfab (downloadable) | Large catalog of heads, hair, hats, glasses | Per model: CC0, CC-BY, CC-BY-SA, CC-BY-NC and others. Use only CC0 or CC-BY; avoid NC, ND and SA | glTF, USDZ | sketchfab.com/licenses |
| Polyfork (from your bookmarks) | Free low-poly GLB models with remixable parameters | Not verified; check the site's terms before any use | GLB | polyfork.dev |
| VRoid sample models and VRM parts | Anime-style heads, hair, outfits | Free to use commercially and non-commercially per VRoid FAQ but not CC0; samples must not be used to build a character-creation service; some older beta samples are CC0. Not suitable for Person | VRM | vroid.pixiv.help (sample model conditions) |
| Khronos glTF Sample Assets | Test models (not heads) | Mixed per model | glTF | github.com/KhronosGroup/glTF-Sample-Assets |
| Open stylized head with shape keys | I did not find a CC0 Pixar-style head with morphs in this pass | n/a | n/a | Author our own: SDF recipe in code, or Blender (agent skills and Baku in the bookmarks) from a CC0 base |

Rule: every shipped asset gets a line in src/sources.html (the app's single credits list). Prefer assets we generate or author ourselves so there is nothing to credit and nothing to take down.

## Implementation options compared

| Option | Zoom quality | iPhone 13 perf | Bundle | Effort | Customization fit | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| A. Raymarched analytic SDF head in one shader | Best: infinite, analytic normals | Risky: tens of primitives x 40 steps x 2.6 MP; hair clumps and glasses multiply cost | Smallest (shader only) | High; tuning and hair are hard | Sliders map straight to SDF parameters; hats and glasses as more SDF | Great for a face-only hero close-up, too costly as the whole Person |
| A2. SDF baked into a 3D texture (128 cubed) then raymarched | Very good; slightly soft at extreme zoom unless cubic filtering or detail normals | Good: about 20 texture fetches per pixel | Small | Medium to high | Re-bake on slider change (GPU slice render, tens of ms) | Interesting research branch, not first |
| B. glTF base head with morph targets, our own loader in raw WebGL2 | Good with LOD plus procedural shading | Good (mesh pipeline, what GPUs do best) | Our GLB and morph code about 10 to 20 KB; assets 1 to 3 MB | Medium; needs an authored base head | Morphs for shape; attachments for hair, glasses, hats; shader uniforms for color | Solid, needs asset authoring |
| B-hybrid (recommended): SDF recipe to mesh, blendshapes, analytic shader details | Very good: geometry from SDF, all detail analytic | Good: same pipeline as B | Small: mesher about 3 KB, no external head asset | Medium; one novel piece (mesher) | Sliders change SDF parameters and re-mesh in a worker; blendshapes for expression | Recommended |
| B + three.js | Good | Good | three.js core in the hundreds of KB; we would carry two renderers | Medium | Loaders and morph targets built in | Only if we abandon our engine; not justified |
| C. VRM with three-vrm | Good but eye detail limited by textures | Good | three.js plus three-vrm | Medium | Excellent expression and spring-bone support | Anime look, license traps, heavy dependency; reference only |
| D1. Rive or Live2D 2D rigs (bookmarks) | Vector: perfect at any zoom | Excellent | Rive runtime wasm | Medium | No 3D head turn, hair as layers | Good fit for a flat 'Person (2D)' later, not Wayne's 3D ask |
| D2. azakhary-style photoreal editor on three.js (bookmark/steer) | Excellent photoreal | Heavy | three.js plus assets | High | Best UI taxonomy and ARKit morphs | UI reference; repo promised 'in a few days'; photoreal not our style |
| Gaussian splats | Photoreal, soft past capture | Heavy sort | 20 to 100 MB | High | Poor | No |

### How each axis maps to the recommended hybrid

- Hair swap: separate clump meshes in head space with one hair shader; color, gradient and grey amount are uniforms. Hat selected means a clip mask hides hair above the cap line.
- Skin tone and shader: uniforms to the face fragment shader (albedo, undertone, blush, pore strength, freckles).
- Eye color and iris shape: uniforms and a small iris-shape parameter set in the eye shader.
- Eyebrows: SDF decal in face-local space driven by style index, thickness, arch, tilt and color; brow blendshapes translate and rotate the decal.
- Lips: SDF decal for lip shape plus a lip-color uniform; jawOpen and mouth blendshapes deform geometry.
- Face width and size: SDF parameters (re-mesh on release, coarse re-mesh while dragging) plus a global scale uniform that updates instantly.
- Glasses and hats: attachment meshes parented to a head matrix, scaled by head size, anchored at the nose bridge and crown.
- Age: one scalar blends proportion morphs, wrinkle and under-eye shader strength, grey hair amount and hair thinning.

### How emotes, lip-sync and camera mimic drive the face

- One shared face state: 52 ARKit-named weights (0 to 1), plus head pose (yaw, pitch, roll) and eye gaze. Everything writes into it; the renderer reads it. This is the single seam that makes Person work with every existing feature.
- Emotes (Feelings, Type): each emote becomes a preset of ARKit weights with timing (for example Angry = browDown 0.8, eyeSquint 0.4, mouthFrown 0.5, noseSneer 0.3), blended with spring smoothing as the engine already does.
- Assistant states (listening, thinking, speaking, waiting): small preset overlays (listening: browInnerUp 0.2 and eyeWide 0.1 with a slight head tilt; thinking: eyeLookUp plus mouthPress; speaking: visemes).
- Mouth and lip-sync: MVP maps today's amplitude (mouthOpen, curve, width) to jawOpen, mouthSmile and mouthStretch; Phase 3 uses ElevenLabs character timings to drive visemes.
- Camera mimic: pass MediaPipe's 52 blendshapes straight through (same names) and its head transform to the neck; the existing smoothing and blink handling stay.
- Backgrounds, Clean view, Demo, Chat commands: backgrounds and Clean are independent of the avatar (alpha canvas); Demo gets a Person step; voicecmd.ts gets part commands such as 'give me round glasses' or 'make my hair red'.
- Clone: could seed Person with the visitor's skin tone and hair color sampled from the photo (the current Clone already samples hair and background).

## Customizer UI patterns

- Category tabs (Body, Face, Eyes, Brows, Mouth, Hair, Glasses, Hats, Age, Style) as a scrolling segmented row; on iPhone a bottom sheet with two detents so the avatar stays visible in the top half. This echoes azakhary's tab taxonomy (Body, Face, Eyes, Hair and so on) and Memoji's category list.
- Inside a tab: thumbnail grid for discrete choices (hair, glasses, hats), swatches for colors, sliders for continuous values with the number shown and double click or double tap on a slider to reset it (matching the canvas double click reset).
- Top row actions: Randomize (with undo), Reset all (confirm), Save, Share. Pressed-in button states and obvious selected states (ring plus check), per the app rules. No emoji icons, no pill clutter; follow anti-slop-ui type scale and the existing Liquid Glass --lg-* tokens.
- Quick focus buttons (Face, Eyes, Mouth) that animate the camera, which doubles as the zoom-quality showcase.
- Live preview with no Apply button; coarse re-mesh while dragging, full quality on release.
- Persistence: parameters as one small JSON record (about 100 to 200 bytes, Mii-style) in localStorage with three save slots; share link as base64url in the URL hash (no server needed). Optional later: a Convex table of shared avatars with an anonymous id and rate limits, no login.
- Presets first: 8 to 12 hand-tuned characters (original designs, no Disney likenesses) so users start from something charming and tweak.

## X bookmarks relevant to this

Read-only pass over Wayne's bookmarks (connected as @waynesutton, no writes). The main bookmark list (299 posts) was read in full and keyword-filtered; 74 loose matches were reviewed by hand. X also showed 20 bookmark folders; the folder API returns only post ids, so I hydrated the first page (about 40 posts each, 164 posts) of the six folders most likely to matter (3d, Games, Design, Anime, Voice, Bots). The tool hit X's 15-minute rate limit once (HTTP 429) and I waited it out. Result: 10 directly relevant posts and 12 adjacent tooling posts, plus the @azakhary reference you added.

### Added by Wayne's steer (not in the main bookmark list)

- [@azakhary: MetaHuman-like character editor in the browser (three.js, GPT-6.3 Astra)](https://x.com/azakhary/status/2132220626429424111) (x.com)

- Posted Dec 13, 2026; GitHub release promised 'in a few days' (reply Dec 14); he says hair is weak because tokens went to the feet. I found no repository URL yet.
- Layout: presets panel left, viewport center, category tabs across the top (Body, Face, Eyes, Hair, Hands, Feet, Style, Pose, Dynamics, Animation), contextual properties panel right with sub-tabs (Eyes: Iris, Sclera, Shape, Motion, Preset), Show hair and Show clothing toggles, perspective gizmo, Save and Export.
- Eye Motion is ARKit-style blendshape sliders: brow inner up, brow down, widen, squint, blink left and right, lid raise, cheek squint, eye yaw and pitch. Hair library is a thumbnail grid on mannequin heads. Body Macros sliders: height, torso. Animation has a Voice tab with waveform and lip-sync and 'Export GLB and audio' with baked animation.
- Rendering is photoreal: micro-bump skin with pores, SSS, refractive irises, tear line, strand lashes and brows, HDRI plus area lights; extreme eye and foot close-ups stay crisp.
- Takeaways: copy the UI taxonomy and the ARKit blendshape approach; watch for the repo; our target is stylized, not photoreal.

### Directly relevant bookmarks (10)

| Author | Post | One-line takeaway |
| --- | --- | --- |
| @alanomrv | https://x.com/alanomrv/status/2131019350727332240 (Dec 10) | 'Not-an-orb' AI assistant in Rive with a mouth, dark mode and usable states, all animation in one state machine. Closest cousin to Broski's states and mouth; shows a resolution-independent vector route. |
| @gokayfem | https://x.com/gokayfem/status/2132155118778757339 (Dec 13) | 1,000 animated GLSL fragment shaders open-sourced with Shader Skills; a vocabulary to mine for skin, noise and AA patterns. |
| @gokayfem | https://x.com/gokayfem/status/2132470755816349744 (Dec 14) | A 30-second film rendered live in WebGL2 from one GLSL file (github.com/gokayfem/winter-mail): a whole scene in a fragment shader is feasible on the web. |
| @Maxdkhye | https://x.com/Maxdkhye/status/2131331429619704145 (Dec 11) | img2threejs (about 23K stars) builds procedural Three.js models from reference images, but the author notes realistic faces and organic shapes stay hard with simple geometry. Supports using an SDF or morph base for the head. |
| @OdinLovis | https://x.com/OdinLovis/status/2131825651758125216 (Dec 12) | Cloud Lab: volumetric WebGL2 raymarching in real time (github.com/lovisdotio/cloud-lab). Already credited in the app; precedent for heavy analytic shading on mobile. |
| @eliza_huang | https://x.com/eliza_huang/status/2130831040499642559 (Dec 10) | Live2D plus image-to-game rigging: parametric mesh deformation, the same slider idea in 2D. |
| @dextune | https://x.com/dextune/status/2132090661474041887 (Dec 13) | Spine-AI-Generator: illustration to bones and mesh weights; shows bone-weight rigs can be auto-generated for 2D. |
| @joeblau | https://x.com/joeblau/status/2130399727766405176 (Dec 8) | Recreated the humanoid agent in 30 minutes for iOS, iPadOS and macOS (github.com/joeblau/broski); a native sibling of this idea and a check on the state set. |
| @dom_scholz (folder: Bots) | https://x.com/dom_scholz/status/2117309608549023777 (Nov 2) | open-bot-avatar (github.com/DominikScholz/open-bot-avatar): 'a JSON spec and renderer for interactive agent avatars'. The same idea as our small shareable parameter record; worth reading before we design the Person JSON. |
| @paulo_kombucha (folder: Bots) | https://x.com/paulo_kombucha/status/2113872030429000101 (Oct 24) | Mango: a Rive state-machine engine for AI mascots (25 poses, 79 clips, 2 s transitions, speed control); a model for assistant-state choreography on a face. |

### Adjacent tooling bookmarks (12)

| Author | Post | Why it helps |
| --- | --- | --- |
| @majidmanzarpour | https://x.com/majidmanzarpour/status/2130516370546721279 | Three.js game skills: Nano Banana 3 PBR maps and Tripo v3 auto-rigging; useful only if we ever generate heads externally. |
| @CY160909 | https://x.com/CY160909/status/2131695337022578997 | Three.js Game Skills: one director plus nine specialist skills; reference if we go three.js. |
| @anstapnever | https://x.com/anstapnever/status/2131756494874108124 | Tier list of 3D animation repos (Sculta, Blender Skills, Meshy MCP and others) for authoring hair and head assets. |
| @thisguyknowsai | https://x.com/thisguyknowsai/status/2132441897423847729 | Sculta: headless 3D modeling from a command pipe (box, bevel, shell, cut), a way for an agent to author hats and glasses. |
| @paukraft | https://x.com/paukraft/status/2131903354020262241 | Baku, headless Blender for agents on cloud VMs; route to author the base head and hair clumps. |
| @hsianghui | https://x.com/hsianghui/status/2131911616900083893 | Unrender: photo to Blender Python (MIT); another asset authoring path. |
| @pwnies | https://x.com/pwnies/status/2132017162223251689 | AnyMove: video to bone motion; later idle animation retargeting. |
| @joanrod_ai | https://x.com/joanrod_ai/status/2130154270087655657 | Vector (SVG) output at near image quality; hint for resolution-independent hair or decal art. |
| @dextune (folder: Games) | https://x.com/dextune/status/2118569068274012205 | Polyfork: free low-poly GLB models with remixable knobs. License not verified; low-poly style, so a reference for hats and props at most. |
| @mxvdl (folder: Games) | https://x.com/mxvdl/status/2120912764600496481 | A painterly brush-stroke shader in three.js: a stylized shading reference if we add a hand-painted look. |
| @XRarchitect (folder: Games) | https://x.com/XRarchitect/status/2120949765261451707 | A Gaussian splat test; background on splat rendering. |
| @AnatoliKopadze (folder: 3d) | https://x.com/AnatoliKopadze/status/2115044206322368698 (Oct 27) | Hi3D, an open-source photo-to-3D model; a possible way to get base shapes (license and quality unchecked). |

Top 3 from the bookmarks: (1) @alanomrv's Rive assistant (states and mouth model), (2) @gokayfem's 1,000 GLSL shaders and Shader Skills (procedural vocabulary), (3) @dom_scholz's open-bot-avatar (a JSON spec for agent avatars). Honorable mention: @Maxdkhye's img2threejs, which warns that faces need a real morph or SDF base. Not scanned: the other folders (video ai, Marketing, Agents, writing and so on) and anything past the first page of the six I read.

## Phased plan

1. **Phase 0: zoom lab (2 to 3 days)**: A hidden ?lab=person page with one head from the SDF mesher, procedural skin and iris, pixel-budget backing store, 4x MSAA FBO, idle accumulation, focus buttons. Measure on Wayne's iPhone and a desktop; confirm or adjust every budget above.
2. **Phase 1: MVP Person style**: New 'Person' rail entry with a head-and-shoulders default, the MVP sliders, Randomize, Reset, localStorage save, share link. Wired to the shared face state with emotes, mouth, states, backgrounds and Clean view.
3. **Phase 2: expression and features**: ARKit 52 morph set (about 24 authored first), camera mimic pass-through, Feelings presets mapped to weights, Chat voice commands for parts, Demo step.
4. **Phase 3: hair, hats and glasses library**: 8 hair styles, 5 glasses, 5 hats, hat-hair masking, hair color gradients, age curves, ElevenLabs viseme timing.
5. **Phase 4: share and polish**: Convex shared avatars (anonymous), preset characters, Clone-seeded skin and hair, Toon toggle, facial hair, makeup decals.
6. **Phase 5: optional exports**: GLB export and a stylized photo mode; revisit three.js or VRM only if exports become a goal.

### MVP customization list

- Skin: 12 tone swatches, undertone, blush strength, freckles.
- Face: head size, face width, face length, jaw width, chin, cheek fullness, ear size, and a stylization (eye and head size) master slider.
- Eyes: color (10 swatches), size, spacing, iris size, 3 shapes (round, almond, soft).
- Brows: 6 styles, color, thickness, height.
- Nose and mouth: nose size and width, mouth width, lip fullness, lip color.
- Hair: 8 styles (buzz, short, bob, long, ponytail, bun, curly, bald), 10 base colors, highlight color.
- Glasses: none plus 5 (round, thin rectangular, aviator, sunglasses, cat-eye) with frame color and lens tint.
- Hats: none plus cap, beanie, flight cap with goggles (original design), sun hat.
- Age: one slider from child to senior with grey hair and wrinkle detail.
- Shoulders: width and shirt color.
- Actions: Randomize, Reset, Save (3 slots), Share link, Face, Eyes and Mouth focus zoom.

## Sources

- [Pixar: Approximate Reflectance Profiles for Efficient Subsurface Scattering](https://graphics.pixar.com/library/ApproxBSSRDF/) (graphics.pixar.com)
- [GPU Gems 3, ch. 14: Advanced Techniques for Realistic Real-Time Skin Rendering](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-14-advanced-techniques-realistic-real-time-skin) (developer.nvidia.com)
- [Separable Subsurface Scattering (Jimenez)](http://www.iryoku.com/separable-sss/) (iryoku.com)
- [Pre-Integrated Skin Shading (Penner, SIGGRAPH 2011)](https://advances.realtimerendering.com/s2011/Penner%20-%20Pre-Integrated%20Skin%20Rendering%20(Siggraph%202011%20Advances%20in%20Real-Time%20Rendering%20Course).pptx) (advances.realtimerendering.com)
- [Filament physically based rendering (geometric specular AA, SSS)](https://google.github.io/filament/Filament.html) (google.github.io)
- [Toksvig mipmapping normal maps (NVIDIA technical brief)](https://developer.download.nvidia.com/whitepapers/2006/Mipmapping_Normal_Maps.pdf) (developer.download.nvidia.com)
- [Specular Showdown in the Wild West (specular AA)](https://blog.selfshadow.com/2011/07/22/specular-showdown/) (blog.selfshadow.com)
- [FXAA white paper](https://developer.download.nvidia.com/assets/gamedev/files/sdk/11/FXAA_WhitePaper.pdf) (developer.download.nvidia.com)
- [SMAA](http://www.iryoku.com/smaa/) (iryoku.com)
- [MDN: renderbufferStorageMultisample](https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext/renderbufferStorageMultisample) (developer.mozilla.org)
- [MDN: EXT_texture_filter_anisotropic](https://developer.mozilla.org/en-US/docs/Web/API/EXT_texture_filter_anisotropic) (developer.mozilla.org)
- [Khronos KTX developer guide for WebGL](https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXDeveloperGuideWebGL.md) (github.com)
- [Basis Universal](https://github.com/BinomialLLC/basis_universal) (github.com)
- [msdfgen (multi-channel signed distance fields)](https://github.com/Chlumsky/msdfgen) (github.com)
- [Inigo Quilez: SDF functions](https://iquilezles.org/articles/distfunctions/) (iquilezles.org)
- [Inigo Quilez: raymarching distance fields](https://iquilezles.org/articles/raymarchingdf/) (iquilezles.org)
- [TressFX (strand hair)](https://github.com/GPUOpen-Effects/TressFX) (github.com)
- [Apple ARKit blend shape locations (the 52 coefficients)](https://developer.apple.com/documentation/arkit/arfaceanchor/blendshapelocation) (developer.apple.com)
- [MediaPipe Face Landmarker (52 blendshapes)](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) (ai.google.dev)
- [VRM specification](https://github.com/vrm-c/vrm-specification) (github.com)
- [three-vrm](https://github.com/pixiv/three-vrm) (github.com)
- [ElevenLabs: text to speech with timestamps](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps) (elevenlabs.io)
- [TechCrunch: Netflix acquires Ready Player Me (Dec 19, 2025)](https://techcrunch.com/2025/12/19/netflix-acquires-gaming-avatar-maker-ready-player-me/) (techcrunch.com)
- [MakeHuman community repository and asset license](https://github.com/makehumancommunity/makehuman) (github.com)
- [MB-Lab](https://github.com/animate1978/MB-Lab) (github.com)
- [Blender Studio Human Base Meshes (CC0)](https://download.blender.org/demo/asset-bundles/human-base-meshes/) (download.blender.org)
- [Quaternius license](https://quaternius.com/license.html) (quaternius.com)
- [Kenney assets](https://kenney.nl/assets) (kenney.nl)
- [Sketchfab licenses](https://sketchfab.com/licenses) (sketchfab.com)
- [GaussianAvatars](https://github.com/ShenhanQian/GaussianAvatars) (github.com)
- [GaussianSplats3D](https://github.com/mkkellogg/GaussianSplats3D) (github.com)
- [Rive runtime](https://github.com/rive-app/rive-wasm) (github.com)


## Resources added later

| Resource | One-line summary | License | Verdict |
| --- | --- | --- | --- |
| [Justin Maynard’s Akilah Riot study](https://x.com/jadm823/status/2136134478204383471) | Two portraits share one vocal and head turn so an artist can compare lip closure, blinks and tilt at the same timestamps. | Reference only. No assets imported. | Use the comparison method for Talk. Keep [GNM](https://google.github.io/GNM/prediction/), [ComfyUI pose tools](https://github.com/systms-ai/ComfyUI-SYSTMS-Pose) and [MetaHuman](https://dev.epicgames.com/documentation/metahuman/audio-driven-animation) out of live replies. |
| [vibegameengine/mesh-2-hair](https://github.com/vibegameengine/mesh-2-hair) | Browser studio (three.js WebGPU/TSL, React) that turns one chroma-key-green GLB portrait with baked hair into thousands of realistic strand curves, with sculpt brushes, 60 Hz guide physics and Alembic/GLB export for UE5 MetaHuman and Blender. | MIT (c) 2026 VibeGameEngine | Skip as a dependency; borrow a few hair ideas (see review below). |

### Akilah Riot and speech timing

2026-12-25 07:19 UTC. Research only, using the People renderer at `aca6402`.

The useful part of Maynard’s study is the matched comparison. Keep the audio, face and camera fixed. Change one cue and inspect the same instant in both takes. Use speech sounds to judge the lips and phrase timing to judge the eyes and head. Aumi can mark the same pause with its lights.

I tested “debt” in [the speech sampler](../src/speech-shapes.ts) and the browser renderer. The synthetic cues in milliseconds were D 40–120, E 120–360, B 360–360 and T 360–480. I held the level at 0.72 with 20 ms samples and zeroed frequency bands. At 330 ms the zero-length B closed the lips. Omitting only B left them open. With no provider timings, the 600 ms text fallback also closed the lips at 360 ms. The test used simulated audio data. It tells us nothing about how often a live voice returns those timings.

#### Silent letters in real Talk replies

2026-12-25 07:28 UTC. I typed three prompts into Talk on mybot.wtf in People and listened to the replies. Chat and ElevenLabs v4 Turbo returned the expected words and normalized character times. Laura and George both said “The debt is gone. That was subtle. I doubt it. Maybe I can buy a pie.” George continued with “The receipt is here.” Laura’s other reply was “The receipt is here. I repeat it twice. Peter paid a penny.”

| Letter in the recording | Laura | George | What the lips should do |
| --- | ---: | ---: | --- |
| B in debt | 40 ms | 40 ms | No B closure |
| B in subtle | 27 ms | 40 ms | No B closure |
| B in doubt | 27 ms | 27 ms | No B closure |
| P in receipt | 57 ms | 57 ms | No P closure |
| B in maybe | 48 ms | 48 ms | Close |
| B in buy | 27 ms | 27 ms | Close |
| P in pie | 67 ms | 133 ms | Close |

These durations describe letters in the timing data. Neither voice pronounced the silent letters. A live frame showed fully pressed lips during Laura’s “debt” at 219 ms and George’s “receipt” at 6,425 ms. Live frames were sparse, so I replayed the same audio and cues in the deployed renderer with a controlled clock and fixed camera. All eight silent B and P cues and all ten audible controls triggered a full lip press and zero jaw opening. The extra four controls were Laura’s “repeat,” “Peter,” “paid” and “penny.”

Omitting only the tested cue during each replay released the lips and opened the jaw in all 18 cases. Restoring it reproduced every closure. This isolates the trigger. The comparison frames do not establish the ideal mouth shape. The baseline and the local speech update both reproduced the closures when sampling at 24, 30 and 60 fps. These are selected English examples, not an error rate for ordinary conversations.

The [speech sampler](../src/speech-shapes.ts) treated each B and P as a sound and used audio to place the closure. No silent cue had zero duration. A cutoff that removed the 27 ms B in “doubt” would also remove the B in “buy.”

2026-12-25 08:04 UTC. The [fix on mybot.wtf](../prds/silent-letters.md) checks the whole word. Replaying these three replies on the live site removed all eight false closures and kept all ten spoken ones. Captions, the original timings and the [hosted API](https://mybot.wtf/docs/api.md) stayed the same.

### mesh-2-hair review (Dec 14, 2026, PT; research only)

Reviewed at commit c69c2dc (Dec 14, 2026, 12:23 PM PT). The repo builds cleanly (npm install, tsc, vite build) and runs locally in headless Chrome. Its production bundle is 1.68 MB of JS (476 KB gzipped), against about 273 KB for our whole app.

**What it does.** Input: a single-mesh .GLB bust (Tripo, Meshy, Rodin, ZBrush) whose skin and clothing are painted chroma-key green while the hair keeps its own texture. Pipeline: despill and separate the hair by color, rebuild a scalp dome under it, sort hair into 5 zones (head hair, mustache, beard, stubble, eyebrows), find macro-lock spines, trace strand curves (default 11,500 scalp strands, 20 segments each), then build polygonal hair as V-locks, ribbons, strands or 3D tubes in one draw call. After that come Blender-style sculpt brushes (Comb, Cut, Delete, Smooth, Pinch, Grow/Shrink, Puff), a 60 Hz FTL-XPBD solver on up to about 360 guide curves whose motion is applied in the vertex shader, and export to Alembic .abc, OBJ curves, JSON curves, a Blender Python bundle, or a GLB mesh. It is an interactive authoring and conversion tool that runs in the browser, aimed at realistic grooms for Unreal Engine 5, MetaHuman and Blender. It is not a runtime hair system for a stylized avatar, and it needs three.js.

**Measured locally (headless Chrome on the box, software rendering, default V-locks):**

| Input | Strand setting | Curves made | Hair triangles | Conversion time |
| --- | --- | --- | --- | --- |
| gitl hair.glb (female, long) | 300 | 273 | 28k | 0.6 s |
| gitl hair.glb | 1,500 | 1,279 | 133k | 0.7 s |
| gitl hair.glb | 11,500 (default) | 9,791 | 1.02M | 2.2 s |
| Tripo-raw-head-hair-beard.glb (male) | 11,500 (default) | 13,855 (incl. 3,800 mustache) | 1.11M | 4.8 s |

For comparison, our research budget is under 60k visible triangles for the whole Person, and our current hair shell is a 201 x 85 grid (about 34k triangles) plus the ponytail or bun. These timings come from the box, not an iPhone.

**Pros**
- MIT, so the ideas and any code can be reused with attribution.
- Strong groom craft: macro-locks filled with sub-strands, root-to-tip clumping, tapered tips, roots sunk under the scalp and coming out at 15 to 38 degrees, layered crown to nape like shingles, and a short under-canopy so the scalp never shows through.
- Hair shading ideas: dual-lobe Kajiya-Kay highlights, a Marschner-style backlight rim, smooth proxy normals taken from the sculpted shape, root-to-tip color gradient, root AO and fiber detail. Our hair shader already has Kajiya-Kay and strand detail that fades when sub-pixel, so this is mostly confirmation.
- Guide-curve physics: simulate a few hundred guides and let every strand follow its 2 nearest guides in the vertex shader, with head, jaw, neck and chest colliders. This fits the spring follow-through idea from the kinetic2d-skill review.
- Four output shapes, including chunky V-locks and ribbons, show a range from realistic to more stylized.
- Facial hair models (mustache, beard, stubble, eyebrows) could inform a later facial-hair pass.

**Cons**
- Wrong input: it needs a chroma-key-green GLB with baked hair. Our Person is generated from an SDF recipe in code, with no GLB and no downloads at runtime.
- Wrong stack: three.js 0.187 with the WebGPU renderer and TSL shaders, plus React and Tailwind. We use raw WebGL2 and no three.js.
- Far too heavy for iPhone: about 1M hair triangles at default density, and even at a 1,500 strand setting about 133k. The reconstructed mannequin head alone is 24k to 114k vertices.
- Wrong look: realistic strand hair. Our target is chunky, sculpted Pixar-style clumps, and strand detail turns to noise or shimmer at small sizes.
- Conversion takes 2 to 5 s on the box at default density. That is fine for an authoring tool but not something to run on a phone.
- No hats or glasses handling. Nothing in the repo deals with hair under headwear, which our baseball cap needs.
- Big surface to maintain (about 1 MB of pipeline source across the stages) for a problem we don't have.

**Why not add it:** it converts someone else's baked mesh into realistic strands for game engines. Person needs a few authored, stylized clump hairstyles generated in our own WebGL2 code, light enough for iPhone and able to tuck under hats.

**What we would do:** don't integrate it. Keep the procedural shell hair and make it read as clumps. Borrow these ideas:
1. Clump structure: give each style a small set of macro-lock spines (for example 12 to 30) and build a few smooth sub-clumps around each spine, with root-to-tip clumping and tapered tips, instead of one shell with a cosine ripple.
2. Root lift and layering: lift clumps slightly at the roots and overlap them crown to nape, so the hairline and part look layered rather than painted on.
3. Under-cap: a thin darker scalp cap under the clumps, so gaps between clumps show hair color, not skin. This also helps where hair is flattened under a hat.
4. Proxy normals: shade clumps with a smooth normal taken from the overall hair volume, blended with the clump normal, for a soft sculpted look.
5. Guide follow-through: later, a handful of spring guides per style (ponytail, long, bob tips, bangs) driven by head motion, with glasses and hats kept rigid, as the kinetic2d-skill review suggested.

**UX (end user):** better clump shapes and layering make Person's hair look designed rather than basic, and stay crisp when zoomed because the clumps are solid geometry. No new UI is needed. Avoid strand hair, which costs frames on iPhone and doesn't match the style.

**AX (agents and bots):** keep hair as a named style plus parameters (clump count, length, curl, color) in the small Person record, so voice commands and agents can say "ponytail" or "make my hair red". A strand groom with thousands of curves and sculpt brushes is not something an agent can drive sensibly.

**DX (us):** our own small generator in person-geo.ts stays in raw WebGL2, is easy to test with the v46/v47 scripts, and keeps the bundle small. Adding three.js plus a 1 MB pipeline would break the stack rule and the no-downloads goal.

**Verdict: Skip.** It solves a different problem (realistic strand grooms from chroma-keyed GLBs in three.js/WebGPU) at about 1M triangles, but its clump, layering and guide-physics ideas are worth borrowing.

| [Building a photorealistic browser game with GPT-6.3 Astra (Afterlight)](https://developers.openai.com/blog/building-afterlight-with-astra) | OpenAI Developers blog post (Thomas Ricouard, Dec 13, 2026) on building Afterlight, a photorealistic first-person walk through an abandoned pool, with GPT-6.3 Astra in Codex: three.js WebGL2, a C++ path tracer that bakes lightmaps, dynamic flashlight bounce and puddle reflections, Playwright checks. Demo: [afterlight-piscine-des-ormes.openai.chatgpt.site](https://afterlight-piscine-des-ormes.openai.chatgpt.site/). | Not stated (no repo or license linked; no LICENSE file on the demo site) | Pass; borrow the testing and workflow ideas, not the renderer (see review below). |

### Afterlight review (Dec 14, 2026, PT; research only)

**What it is.** A blog post, not a library. OpenAI's Thomas Ricouard describes asking GPT-6.3 Astra (in Codex, using Persistent mode, which "pushes Astra to work harder and longer" and lets you steer while it works) to build global illumination from first principles for a browser game. The result, Afterlight ("Piscine des Ormes"), is a first-person walk through an abandoned municipal pool at golden hour, shared on ChatGPT Sites. The post covers three areas: a drained pool with graffiti, "Bassin n° 2" with water, floating toys and running showers, and "Bassin des Iris" with a mosaic skylight that casts colored light. The author walks around, sends screenshots and feedback, and Astra iterates. It has no avatar, no character creator, no realtime voice and no conversation, so it does not map onto Broski's features directly. What carries over is how they built and tested a WebGL scene.

**How it was built (from the post).**
- Stack: three.js for meshes, cameras and the WebGL 2 renderer (Astra's own choice, as in the earlier Void Explorer), Vite, sharp for textures, Playwright to inspect the running game, and a C++ path tracer that Astra wrote to compute bounced light ahead of time. The runtime lighting is in JavaScript and GLSL.
- Baked light: the CPU path tracer works backward from each surface point, averages 768 samples per lightmap pixel and follows up to five bounces. Direct skylight is stored separately from bounced light, which is what lets the G key (or "Bounced light" in the pause menu) switch the bounce off. A grid of light probes covers objects without their own map. The browser downloads the baked lighting and renders the hall once from the sun's point of view for a shadow map. Moving the sun or cutting a new opening means baking again; one later bake took about 41 minutes on the author's Mac.
- Dynamic light: the flashlight estimates one bounce on the GPU from a view rendered from the flashlight. A separate shadow map handles moving objects such as the drifting floats.
- Materials: Astra generated flat albedo images with "no shine or shadows", then wrote shaders that lay out the tiles, recess the grout and vary roughness, so highlights move correctly with the viewer. Fresnel makes glaze glossier at grazing angles. Wall tiles use reflection probes; puddles use a planar reflection from a mirrored camera.
- Detail and performance: a generator made 2.4 million small rubble fragments; the renderer skips pieces in other rooms or too small to see, and only larger fragments go into shadows and the bake.
- Display: HDR output through WebGPU on compatible displays and browsers, tone mapping, and auto exposure that darkens quickly and brightens slowly. A quality setting had capped the image at 2.35 million pixels; Astra added a "native resolution" setting and shows the actual pixel dimensions in the menu.
- Sound: synthesized in the browser with the Web Audio API, with machinery heard through openings and echoes that change per room. Footsteps and a small camera jolt are timed by the distance actually moved after collision checks.
- Timeline: a playable link 28 minutes after the first prompt; pool testing at 4K within the first hour.

**Demo skim.** The demo page loads (HTTP 200) and its engine bundle identifies itself as three.js. Its settings panel offers Exposure, Bodycam lens, Body movement, Quality (Performance, Smooth, Balanced, Native, Ultra), Save still with the pixel dimensions, and toggles for Flashlight, Bounced light, Light shafts, Reflections, Sound and HDR output. The starting-point list has grown well past the three areas in the post (for example La Nocturne and Jardin d'hiver). Its surfaces manifest lists 293 texture files totaling about 78 MB. I did not play it in a browser.

**License and cost.** Neither is stated. The post links no source repository and no license, and the demo site has no LICENSE file (404). Treat Afterlight as look-and-learn reference only, not something to copy code from. Cost is not given; the GPT-6.3 Astra notes say Persistent mode "can use substantially more tokens".

**Pros**
- Same foundations as ours: Vite and WebGL 2 with hand-written GLSL, and Playwright to inspect the running app. The techniques are readable without a new framework, even though it uses three.js.
- Clear lesson on splitting baked and dynamic work: compute what never changes ahead of time, spend each frame only on what reacts to movement.
- Good material craft: keep color (albedo) separate from finish (roughness, grout, Fresnel), so the shine moves with the viewer instead of being painted into a texture.
- A strong testing practice: when a screenshot could not show a flicker, Astra wrote a Playwright test that puts the camera on either side of a doorway, ten micrometers apart, turns off motion and grain, and compares the frames. That test was kept and caught the same flicker in later rooms.
- Workflow lessons: ask for a playable version early, give a generated or real reference image, describe what looks wrong rather than how to fix it, and for the second area ask it to "walk me through" the plan before building ("Don't implement it yet").
- Honest UI detail: the menu shows the actual pixel dimensions being rendered, so the quality setting is not a guess.

**Cons**
- Wrong subject: a photoreal first-person environment. Broski is a stylized, front-facing avatar playground with voice chat, and there is nothing here about faces, avatars, lip-sync or speech.
- Wrong look and weight: photoreal baked lighting and about 78 MB of texture files in the demo manifest, against a Broski build of well under 1 MB. Far too heavy for a quick-loading iPhone page.
- Wrong stack for adoption: three.js, plus a C++ offline path tracer and optional WebGPU for HDR. We stay on raw WebGL2 with no three.js.
- Baked light does not fit a customizable avatar: Person changes skin, hair, hats and glasses on the fly, and backgrounds can change, so precomputed lightmaps would need rebaking for every look.
- Nothing to add as a dependency: no code, repo or license is published.
- It is a vendor showcase of one model, with prompts edited for length, so the timeline is anecdotal.

**Why not add it:** there is nothing to integrate. It is a write-up of a photoreal game built on three.js with baked global illumination, which conflicts with our stack rule, our stylized look and our iPhone budget. The useful part is the process and a few shading and testing ideas.

**What we would do:** pass on adopting anything, and borrow these ideas when they fit planned work:
1. Two-position frame-compare tests (about half a day): for flicker or popping bugs, render the same Broski view from two nearly identical camera positions, zooms or times, with idle motion and dither frozen, and compare pixels in Playwright. Useful for the zoom path, style switches and the v45 cue flake.
2. Screenshot plus motion bug reports (no build cost): when reporting a visual bug, save the camera view (style, zoom, angle) and say what was moving, then re-render the same view after the fix. Our test scripts can store the view in the screenshot name.
3. Separate color from finish (about half a day to a day, if Wayne wants a face quality pass): Person already uses GGX, Schlick Fresnel and geometric specular AA, so this is mostly a check that glasses lenses, eyes and lips get their own roughness and that no highlight is baked into a color.
4. Cheap "bounce" tint (about half a day, optional): a soft background-colored fill on the shadow side, in the spirit of bounced light, to seat the avatar in each background. Person already adds a warm bounce on skin shadows, so this would extend that idea to the background color.
5. Show real render size (about an hour, optional): if we ever add a quality setting, show the actual pixel dimensions like Afterlight's menu. Not needed now.
6. Plan before building (no build cost): for bigger asks, write the walkthrough first and get Wayne's OK, as the author did with "Don't implement it yet".

**UX (end user):** keep Broski's stylized, light and fast look. Photoreal lighting would slow the page and fight the Feelings and Pixar-style Person look. The borrowed gain is stability: fewer flickers and pops when zooming or switching styles.

**AX (agents and bots):** the lesson is about how agents work, not a runtime feature. Give an agent a reference image, ask for something runnable early, describe the symptom and the motion, and ask it to save and replay the same view. Keep Person as a small named-parameter record so voice commands and agents can still change it.

**DX (us):** the two-position Playwright comparison fits our existing scripts/vNN-test.mjs checks with no new tools. Adding three.js, a path tracer or baked lightmaps would add weight and maintenance for no user-facing gain.

**Verdict: Pass.** Nothing to add or integrate; borrow the frame-compare test, the screenshot-plus-motion bug routine and the color-versus-finish material check.

| [Introducing charbaby (X Article by @jgrebski)](https://x.com/jgrebski/status/2132579816498925906) | Announcement (Dec 14, 2026, 12:53 PM PT) of charbaby: reference photos to a rigged, relightable, animation-ready 3D character; local, headless, MIT, CC0 base meshes. The author says it is work in progress, has not passed independent visual review, and hair is "still trash". | MIT code, CC0 bases (per the post) | Pass on adopting; learn from it. It announces an offline photo-fitting pipeline, not a runtime avatar or customizer. |
| [directed-games/charbaby](https://github.com/directed-games/charbaby) | Python + Blender pipeline that fits a CC0 human base mesh (MPFB2 HD or Vitruvian) to photos, transfers 67 morphs (52 ARKit + 15 visemes), bakes 4K de-lit skin PBR maps, builds hair, and ships three.js / WebGPU browser materials (layered eyes, skin SSS approximation, hair cards). Reviewed at commit 047e164. No head or skin assets are in the repo. | MIT (code); base meshes CC0; some third-party models TEST ONLY; four hair pieces withheld for provenance | Learn from it, don't adopt it. Recommended path for a realistic Person: CC0 MPFB2 base mesh + morph targets + realistic skin, eye and hair shaders in raw WebGL2. Plan: research/realistic-person-plan.md. |

### @jgrebski charbaby post review (Dec 14, 2026, PT; research only)

**What it is.** A post linking an X Article, "Introducing charbaby: Reference Photos to Rigged, Realistic 3D Characters (Local, Headless, MIT)". The article says AI 3D generators give meshes with baked shadows, no rig and no blendshapes, and describes a six-stage pipeline: ingest (MediaPipe 478 landmarks, segmentation, hair orientation fields, Marigold normals), base mesh (fixed quad topology, 53 bones, 67 morphs, 4-layer eyes), face fit (multi-view optimization and deformation transfer), relightable 4K skin, multi-track hair, and eval/delivery (glTF conformance, LOD chain, GLB/FBX/USD). Browser target: Three.js WebGPU TSL, "123.5K tris, 67 morphs / 53 bones, 59.9 fps". Status in the author's words: "nothing has passed independent human visual review yet", open problems in hair, eye canthus, tearline, oral polish, wrinkles, neck and shoulders. Images show bald grey-blue heads with realistic anatomy, a hair comparison where the result looks like a pale sculpted shell, a lighting strip and an expression strip. The author later replied with the working GitHub link and said it "should fit on a 10GB" card.

**Pros:** MIT and CC0; realistic ingredients (human topology, ARKit morphs, layered eyes, de-lit skin); honest about defects.
**Cons:** offline pipeline (Python, Blender 5.3 + MPFB2, NVIDIA GPU preferred), not a slider customizer; not visually signed off; browser path is three.js WebGPU.
**Why or why not:** useful as a reference for how realistic heads are built, not something to run or ship in Broski.
**What we would do:** borrow the approach (base mesh + morphs + layered eyes + PBR skin), not the pipeline.
**UX:** users pick options; photo fitting is a different product. **AX:** keep Person a small named-parameter record. **DX:** stay on raw WebGL2.
**Lessons:** realism comes from correct anatomy and material response; relightable skin avoids baked shadows; judge by eye, not metrics.
**Verdict: Pass** on adopting; learn from it.

### charbaby review (Dec 14, 2026, PT; research only)

See research/realistic-person-plan.md for the full study and build plan. Summary: MIT code; no character mesh or skin textures shipped (only six hair-card GLBs, 1,680 triangles each); browser materials are three.js but their maths ports to GLSL. Realistic base meshes should come straight from MPFB2, whose own LICENSE.md puts its assets under CC0. Ranked for Wayne's realistic Person: 1) CC0 MPFB2 base mesh + morph targets + realistic shaders in raw WebGL2; 2) keep the SDF head and only upgrade shading; 3) adopt charbaby (needs three.js, skip).

### Photon 2026 messaging report (Dec 14, 2026, PT; research only)

Link: https://photon.codes/2026-personal-agent-messaging-report ("The 2026 Personal Agent Messaging Report", Julie Chen, Photon CMO, December 2026). Photon runs messaging infrastructure (phone-number channels such as iMessage, SMS and RCS) for personal agents. Aggregates from its network, July–November 2026; shares, ratios and multiples only; no message content read; 250M messages/month and 1.1M reactions/month are Photon estimates. Not gated.

Key findings:
- Reactions: of regular users (20+ messages to agents, Jul–Sep), 1 in 8 left a heart on an agent message. People to agents: heart 39%, thumbs-up 30%, ha ha 11%, other emoji 13%, rest 7%. Agents to people: thumbs-up 57%, other emoji 17%, heart 15%, ha ha 7%, rest 4%. 3 of 4 reactions on Photon came from the agent. About 1.1M reactions/month from people, scaled to the market.
- Weekends (Jul 6–Sep 27, weekend day vs weekday): companions 99%, health 98%, self-built 94%, finance and booking 78%, networking 76%, general assistants 61%. Personal/life agents don't follow office rhythm.
- Growth vs intensity (Nov 1–28): general assistants about 8x September volume but 1x messages per user; companions about 1.1x growth and 7x messages per user; self-built 3.3x per user; work 1.6x; networking 1.2x; personal finance 0.9x; health 0.2x.
- Self-built survives the super agents: 68% of self-built (one-contact) agents active in November were created on Photon on or after Aug 11 (Grok Bot beta).
- Audience of one: 89% of active agents in November had exactly one active user; those users were about 5% of people and 19% of messages, and exchanged about 3.5x the messages per person of the network average. 60,000+ developers signed up to build on Photon.
- Still small: ~250M agent messages/month (~8M/day, global) vs ~6B U.S. SMS/MMS a day, about 700 U.S. texts per agent message. 2027 outlook: agents reach people across channels under one identity, "A2A2P".

Takeaways for Broski Chat: reliability first (multi-turn on iPhone) before any extras; keep replies short and conversational like texts; allow longer back-and-forth for companion-style use and remember context within a session; reactions/hearts are a later pass (and no emoji graphics in Emote with me); an iMessage/SMS channel for Broski is a pass for now.
Takeaways for personal agents: single-user agents get heavy use, so tune them for one person; companion-style agents are used on weekends too, so keep tone personal and timing considerate.
