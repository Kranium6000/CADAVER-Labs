# CADAVER LABS

Private Windows x64 workspace for parametric OpenSCAD design, project conversations, mobile references and print preparation.

[Windows builds](https://github.com/Kranium6000/CADAVER-Labs/actions/workflows/windows.yml) · [Original CADAVER](https://github.com/Kranium6000/CADAVER)

Download the **CADAVER-Labs-Windows** artifact from a successful run on main. Extract the ZIP and run `CADAVER-Labs-Setup.exe`. Close the previous Lab build first. The installer reuses the Lab installation folder and local project store. Stable CADAVER stays installed separately.

## Getting started

Use Try offline with Tray.scad first. Sign in with ChatGPT through Codex, then click Check. Open a trusted standalone SCAD file. Pick a surface and send a message. The active source, parameter snapshot, point coordinates and message go to Codex. Project history is local under %LOCALAPPDATA%/CADAVER/Lab/projects, keyed by file path. Reopen the same file and select a version. The original remains on disk. Use Code to copy a generated version. A separate Codex profile is stored under %LOCALAPPDATA%/CADAVER/Lab/codex. Uninstalling Lab leaves this data intact.

The two layout options are Split and Compact. Project hides or shows the conversation. The prototype uses an independent thread per source path, not existing ChatGPT conversations. Review dimensions before export. The Windows WebView2 app checks the public CADAVER-Labs releases at startup. Updates offers optional background downloads and Update & Restart. This requires a public repository and an initial installation of v1.0.12 or later. Direct printing is unavailable.

## Capture
Use Capture on a trusted private network. Scan the temporary QR code with your phone. The PC must accept incoming connections on its private IPv4 interface. This is plain HTTP. Keep the link private. Stop ends uploads. Hide keeps the link active for up to ten minutes or 24 uploads. Reopen Capture after expiry. Phone images are converted to JPEG up to 2048 px. Keep originals on the phone. Enter actual dimensions in mm, then drag. Photos and annotations stay in the local project. Click a thumbnail to edit a copy. Check up to six photos to include them with the next Send to Codex. Remains lists previous revisions.
For source builds copy qrcode-generator@1.4.4 qrcode.js to ui/qr.js as in the Windows workflow.

## Video evidence
Record or choose 0.5 seconds to 5 minutes (up to 2 GB) in Capture. Keep the tool steady and say measurements in Swedish. The phone must support playback. It extracts the audio track with [Mediabunny 1.66.5](https://github.com/Vanilagy/mediabunny/tree/v1.66.5) and sends it with up to 60 time-stamped frames over the same private LAN connection. Keep the original on your phone. Audio is limited to 24 MB and the combined transfer to 40 MB. Windows decodes audio locally. The PC stores these locally with the project. Open the video entry to transcribe locally with whisper.cpp and the multilingual small Q5_1 model. Verify all numbers and select frames before requesting a Codex draft. That action shares the reviewed text and selected images. Add the edited draft to the message, then Send to request a model change. No automatic dimensions from images. Source builds require the speech bundle prepared by windows.yml.


## Source and builds

This independent repository retains the history of [lab/project-chat](https://github.com/Kranium6000/CADAVER/tree/lab/project-chat). The Windows workflow builds on pushes to main or manual dispatch. It tests the UI, builds Rust, packages dependencies and checks a silent installation. Use the workflow as the build recipe. Bump Cargo.toml, Cargo.lock and setup.nsi and edit RELEASE.md to publish a new tested version.

## Model conventions

Put one literal assignment per line at column 1 before modules. Supported values are JSON numbers, booleans and strings. Use OpenSCAD Customizer groups, numeric ranges and comma lists as in Tray.scad. Expressions, vectors and included definitions stay in OpenSCAD. Hidden parameter part with a trailing // cadaver-parts: Tray, Lid selects separate exports. Implement All and individual names. Hidden draft = false; // cadaver-draft opts into fast preview.

## Editing and inspection

- Shift-drag a slider to use tenths of its normal step. Undo (Ctrl+Z) and Redo (Ctrl+Y) keep 100 parameter edits. Text fields keep native keyboard undo. Switching variants, applying code and opening a file reset history.
- Pin A captures current parameters in memory. Edit values and use A/B to swap. Diff shows the current solid minus the reference in green and the reverse in red. Exit Diff before export. Compare one part or all. Use standalone deterministic solid models with ordinary literal parameters. OpenSCAD evaluates two separate modules, so imported definitions, special root modifiers or complex scoping can be unsuitable. Differences are computed on release.
- Tools includes finishes, point distance with axis components, and a print check. Solid volume assumes a closed, consistently oriented mesh. Overhang area is an estimate based on face normals. This does not predict support, infill, filament consumption or successful printing.
- When the open SCAD file changes on disk, including in a locally synced Dropbox folder, use Reload to accept it. Only the main file is monitored. Save variants before reloading. Source edits remain in memory only.
- Browser regression test on Linux: cargo build, then python tests/smoke.py with OpenSCAD on PATH, Playwright and Chromium installed. CHROMIUM may point to a local Chromium executable.

## Adaptive previews

For optional adaptive detail, follow Tray.scad. Under Hidden, add `draft_segments = 16; // cadaver-adaptive` alongside the draft flag and use `$fn = draft ? draft_segments : 80;`. During dragging, CADAVER chooses 8, 12, 16 or 24 segments based on recent draft times for that part. Only use this for curves that can safely be simplified. Release and export use the model's normal settings.

## Live comparison

- Drag a slider to move a translucent red target while the finished model stays solid. On release the original accelerates to the new bounds once the final result is ready. Changes inside unchanged bounds use a short dissolve. Dense models skip the edge overlay.
- New edits interrupt obsolete full renders. Drafts can complete while dragging so the viewport continues to update. Releasing the slider prioritizes final quality.
- The reference is display-only. STL exports run independently of preview cancellation.
- Slider changes that resize the model now settle with a short minimum-jerk flex and a scatter of small particles. The particles bounce on the build plane.
- Toggle Flex on release and Falling particles independently under Tools. Both respect reduced motion. Measurement, section, overhang mode and models above 100,000 triangles skip these effects.
- Visual effects do not affect STL exports.
- Thin ghost edges switch from light coral to deep red behind the solid for better contrast.
- Fine dust rises from the moving edge on impact. The existing falling fragments remain independently switchable.
- Sparse curved hairs fade in above 1.55x zoom. Measurement, section, transparency, wireframe, overhangs and Diff hide them.
- Use Tools to toggle Impact dust and Fine hairs on zoom. These effects are viewport only.
- Impact dust and falling fragments inherit the selected surface color. Surface-area sampling spreads the burst over moving faces.
- Fine grains drift through soft, animated clouds. Shards tumble and bounce on the build plane. Individual bursts fade over roughly one to three seconds.
- New adjustments clear the effects immediately. The geometry and STL remain unaffected.

## Effects

- Tools → Effects adds independent controls for fragment and dust counts, smoke density and size, turbulence, drag, lifetime, impact, springs and filament frizz density.
- Test Impact and Loop Preview reuse the displayed mesh at 100%, 50% or 25% speed. Preview simulates a height change. Reset Defaults restores the effect controls.
- Nearby smoke shares a flow and noise field. Overlapping translucent layers soften the individual puffs.
- Settings are stored per user in %LOCALAPPDATA%/CADAVER/effects.json on Windows. The loop stays off at startup.
