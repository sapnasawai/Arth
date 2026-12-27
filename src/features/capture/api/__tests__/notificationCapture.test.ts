import { clearCaptureQueue, drainCaptureQueue } from '../notificationCapture';

// Synthetic queue items only.
const item = (id: string, text: string) => ({
  id,
  packageName: 'com.google.android.apps.nbu.paisa.user',
  title: 'Payment',
  text,
  postedAt: '2026-12-25T08:00:00.000Z',
});

function fakeNative(queue: unknown[]) {
  return {
    readQueue: jest.fn(async () => queue as never),
    acknowledge: jest.fn(async (_ids: ReadonlyArray<string>) => {}),
  };
}

describe('drainCaptureQueue', () => {
  it('ingests queued items, then removes them from the queue', async () => {
    const native = fakeNative([
      item('a', '₹20 paid to Test Cafe'),
      item('b', 'not a spend'),
    ]);
    const ingest = jest.fn(async () => 1);

    expect(await drainCaptureQueue({ ingest }, native)).toBe(1);
    expect(ingest).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'a' }),
      expect.objectContaining({ id: 'b' }),
    ]);
    expect(native.acknowledge).toHaveBeenCalledWith(['a', 'b']);
    expect(ingest.mock.invocationCallOrder[0]).toBeLessThan(
      native.acknowledge.mock.invocationCallOrder[0],
    );
  });

  it('keeps everything queued when ingest fails', async () => {
    const native = fakeNative([item('a', '₹20 paid to Test Cafe')]);
    const ingest = jest.fn(async () => {
      throw new Error('database locked');
    });
    await expect(drainCaptureQueue({ ingest }, native)).rejects.toThrow();
    expect(native.acknowledge).not.toHaveBeenCalled();
  });

  it('acknowledges only well-formed ids and survives malformed items', async () => {
    const native = fakeNative([null, { id: 7 }, item('ok', '₹20 paid to X')]);
    const ingest = jest.fn(async () => 0);
    await drainCaptureQueue({ ingest }, native);
    expect(native.acknowledge).toHaveBeenCalledWith(['ok']);
  });

  it('does nothing without a native module (iOS) or with an empty queue', async () => {
    const ingest = jest.fn(async () => 0);
    expect(await drainCaptureQueue({ ingest }, null)).toBe(0);
    expect(await drainCaptureQueue({ ingest }, fakeNative([]))).toBe(0);
    expect(ingest).not.toHaveBeenCalled();
  });
});

describe('clearCaptureQueue', () => {
  it('removes everything queued without ingesting it', async () => {
    const native = fakeNative([item('a', '₹20 paid to X'), null]);
    await clearCaptureQueue(native);
    expect(native.acknowledge).toHaveBeenCalledWith(['a']);
  });
});
