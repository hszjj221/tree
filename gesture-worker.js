// A classic worker is needed for MediaPipe's WASM loader (importScripts).
// Only one ImageBitmap is transferred at a time. Nothing leaves this page.
let recognizer;

self.onmessage = async ({ data }) => {
  const { frame, timestamp, base } = data;
  try {
    if (base) {
      const { FilesetResolver, GestureRecognizer } = await import(base + 'vision/tasks.js');
      const vision = await FilesetResolver.forVisionTasks(base + 'vision');
      recognizer = await GestureRecognizer.createFromOptions(vision, {
        baseOptions: { modelAssetPath: base + 'models/gesture_recognizer.task', delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 1,
      });
      self.postMessage({ ready: true });
    } else {
      const { gestures, landmarks } = recognizer.recognizeForVideo(frame, timestamp);
      self.postMessage({ gestures, landmarks });
    }
  } catch {
    self.postMessage({ failed: true });
  } finally {
    frame?.close();
  }
};
