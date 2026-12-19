# CADAVER LABS

## Getting started

Use Try offline with Tray.scad first. Sign in with ChatGPT through Codex, then click Check. Open a trusted standalone SCAD file. Pick a surface and send a message. The active source, parameter snapshot, point coordinates and message go to Codex. Project history is local under %LOCALAPPDATA%/CADAVER/Lab/projects, keyed by file path. Reopen the same file and select a version. The original remains on disk. Use Code to copy a generated version. A separate Codex profile is stored under %LOCALAPPDATA%/CADAVER/Lab/codex. Uninstalling Lab leaves this data intact.

The two layout options are Split and Compact. Project hides or shows the conversation. The prototype uses an independent thread per source path, not existing ChatGPT conversations. Review dimensions before export. The Windows WebView2 app checks the public CADAVER-Labs releases at startup. Updates offers optional background downloads and Update & Restart. This requires a public repository and an initial installation of v1.0.12 or later. Direct printing is unavailable.

## Capture
Use Capture on a trusted private network. Scan the temporary QR code with your phone. The PC must accept incoming connections on its private IPv4 interface. This is plain HTTP. Keep the link private. Stop ends uploads. Hide keeps the link active for up to ten minutes or 24 uploads. Reopen Capture after expiry. Phone images are converted to JPEG up to 2048 px. Keep originals on the phone. Enter actual dimensions in mm, then drag. Photos and annotations stay in the local project. Click a thumbnail to edit a copy. Check up to six photos to include them with the next Send to Codex. Remains lists previous revisions.
For source builds copy qrcode-generator@1.4.4 qrcode.js to ui/qr.js as in the Windows workflow.

## Video evidence
Record or choose 0.5 seconds to 5 minutes (up to 2 GB) in Capture. Keep the tool steady and say measurements in Swedish. The phone must support playback. It extracts the audio track with [Mediabunny 1.66.5](https://github.com/Vanilagy/mediabunny/tree/v1.66.5) and sends it with up to 60 time-stamped frames over the same private LAN connection. Keep the original on your phone. Audio is limited to 24 MB and the combined transfer to 40 MB. Windows decodes audio locally. The PC stores these locally with the project. Open the video entry to transcribe locally with whisper.cpp and the multilingual small Q5_1 model. Verify all numbers and select frames before requesting a Codex draft. That action shares the reviewed text and selected images. Add the edited draft to the message, then Send to request a model change. No automatic dimensions from images. Source builds require the speech bundle prepared by windows.yml.
