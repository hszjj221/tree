import type { Detection } from './gesture';

export interface Recognizer {
  detect: (video: HTMLVideoElement, timestamp: number) => Promise<Detection>;
  close: () => void;
}

const base = new URL(import.meta.env.BASE_URL, location.href).href;

async function workerRecognizer(signal: AbortSignal): Promise<Recognizer> {
  const worker = new Worker(base + 'gesture-worker.js');
  const terminate = () => worker.terminate();
  signal.addEventListener('abort', terminate, { once: true });

  function request<T>(message: object, transfer: Transferable[] = []) {
    return new Promise<T>((resolve, reject) => {
      signal.throwIfAborted();
      const fail = () => { cleanup(); reject(new Error('手势分析未完成')); };
      const timeout = window.setTimeout(fail, 30000);
      function cleanup() {
        signal.removeEventListener('abort', fail);
        clearTimeout(timeout);
        worker.onerror = worker.onmessage = null;
      }
      worker.onerror = fail;
      worker.onmessage = e => {
        if (e.data.failed) return fail();
        cleanup();
        resolve(e.data);
      };
      signal.addEventListener('abort', fail, { once: true });
      worker.postMessage(message, transfer);
    });
  }
  try {
    await request({ base });
  } catch (error) {
    terminate();
    throw error;
  }
  return {
    async detect(video, timestamp) {
      const frame = await createImageBitmap(video);
      if (signal.aborted) frame.close();
      return request<Detection>({ frame, timestamp }, [frame]);
    },
    close: terminate,
  };
}

export async function loadRecognizer(signal: AbortSignal): Promise<Recognizer> {
  if (window.Worker && 'OffscreenCanvas' in window && 'createImageBitmap' in window) {
    try {
      return await workerRecognizer(signal);
    } catch {
      signal.throwIfAborted();
    }
  }
  // Some browsers do not provide WebGL on OffscreenCanvas. They can
  // still run the same local model on the main thread at a capped frame rate.
  const { FilesetResolver, GestureRecognizer }: typeof import('@mediapipe/tasks-vision') =
    await import(/* @vite-ignore */ base + 'vision/tasks.js');
  signal.throwIfAborted();
  const files = await FilesetResolver.forVisionTasks(base + 'vision');
  const model = await GestureRecognizer.createFromOptions(files, {
    baseOptions: { modelAssetPath: base + 'models/gesture_recognizer.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numHands: 1,
  });
  return {
    detect: async (video, timestamp) => model.recognizeForVideo(video, timestamp),
    close: () => model.close(),
  };
}
