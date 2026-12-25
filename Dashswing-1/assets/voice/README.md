# Voice placeholder

The opening and every dialogue line can play a real voice recording later.
The game makes no sound here until a clip is registered.

## Add a voice

1. Put the recording in this folder. Use the line id as the file name:
   `open.1.mp3`, `open.2.mp3`, `open.3.mp3`, `open.4.mp3`.
2. Import it in `src/dash/voice.js` and add it to `CLIPS`:

   ```js
   import open1 from '../../assets/voice/open.1.mp3?url'
   const CLIPS = { 'open.1': open1 }
   ```

3. Keep each clip close to its subtitle length. The subtitle timing is in
   `src/dash/data.js` (`opening` shots). Line ids are in `LINES`.

A one-second silent placeholder is not needed: the player just stays quiet
until a clip exists.
