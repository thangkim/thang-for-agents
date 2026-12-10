# Videos: real recordings from the browser

The method below was tested with BrowserOS neo. For another browser, use its CDP or screenshot API
for step 3, and its own page-script tool for step 2.

Record a video only for timing, motion or a multi-step flow. The user rejected screenshot slideshows
(2 fps frame sequences) two times. A video must play like a screen recording.

## Method that worked (first run)

1. Start the frame sink: `python3 -I "$SKILL/scripts/tools/frame_sink.py" --root "$QA/out" --port 8823`.
2. Before the flow, inject two overlays with `evaluate_in_page`. Both use `position:fixed`,
   `pointer-events:none`, `z-index:2147483647`:
   - A red 2 px box around the problem element. Follow the element rect on each frame.
   - A caption bar at the bottom: dark background, white 16 px text, "Expected: ... Actual: ...".
3. In one browser script (BrowserOS: one `run` script), loop: capture a frame with
   `page.cdp('Page.captureScreenshot', {format: 'jpeg', quality: 75})`, and keep its real timestamp.
   One capture takes about 70 ms, so you get 8 to 13 fps.
4. Do the steps of the flow between captures. Draw a cursor dot at each click point. Type one letter at a time.
5. POST frames to the frame sink in batches during the recording
   (`{"name": "<G>/frames/<ID>/000123.jpg", "data": "data:image/jpeg;base64,..."}`).
   Keep fewer than 200 frames in memory. One run failed at about 230 frames.
6. Write a concat list with each frame's real duration, then encode:
   `ffmpeg -y -f concat -safe 0 -i frames.txt -vf "fps=30,crop=1440:850:0:0,format=yuv420p" -c:v libx264 -crf 23 <ID>.mp4`
   The crop removes the BrowserOS "working on this page" banner at the bottom. For another browser, change or remove the crop.
7. Keep each video at 20 s or less. Remove the overlays after the recording.

## Does not work in the sandbox
- `h264_videotoolbox` (GPU encoder).
- macOS `screencapture`.

## Data
If the flow changes app data (for example it applies a change), put the data back after the recording and
tell the user what you changed and restored.
