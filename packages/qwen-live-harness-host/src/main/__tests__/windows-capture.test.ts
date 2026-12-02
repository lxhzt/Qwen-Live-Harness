import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWindowsAppshot } from '../native-appshot.ts';

function fixture() {
  let empty = false;
  let width = 1600;
  const display = {
    id: 7,
    label: 'Monitor',
    size: { width: 800, height: 600 },
    scaleFactor: 2,
  };
  const requests: unknown[] = [];
  const electron = {
    screen: {
      getAllDisplays: () => [display],
      getPrimaryDisplay: () => display,
    },
    desktopCapturer: {
      getSources: async (options: unknown) => {
        requests.push(options);
        return [
          {
            display_id: '7',
            thumbnail: {
              isEmpty: () => empty,
              getSize: () => ({ width, height: 1200 }),
              toPNG: () => Buffer.from('synthetic-png'),
            },
          },
        ];
      },
    },
  } as unknown as NonNullable<Parameters<typeof createWindowsAppshot>[0]>;
  return {
    adapter: createWindowsAppshot(electron),
    requests,
    setEmpty: () => {
      empty = true;
    },
    setWidth: (value: number) => {
      width = value;
    },
  };
}

test('Windows capture maps stable display IDs and requests physical pixels', async () => {
  const f = fixture();
  const display = f.adapter.listDisplays()[0]!;
  assert.match(display.id, /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
  assert.equal(display.id, f.adapter.listDisplays()[0]!.id);
  const frame = await f.adapter.captureDisplay(display.id, true);
  assert.equal(frame.displayId, display.id);
  assert.equal(frame.nativeResolution, true);
  assert.deepEqual(f.requests, [
    {
      types: ['screen'],
      thumbnailSize: { width: 1600, height: 1200 },
      fetchWindowIcons: false,
    },
  ]);
});

test('Windows capture rejects missing displays, empty images and false native-resolution claims', async () => {
  const f = fixture();
  await assert.rejects(f.adapter.captureDisplay('missing'), {
    code: 'DISPLAY_UNAVAILABLE',
  });
  assert.equal(f.requests.length, 0);
  f.setWidth(800);
  await assert.rejects(
    f.adapter.captureDisplay('primary', true),
    /Native display resolution/,
  );
  f.setEmpty();
  await assert.rejects(
    f.adapter.captureDisplay('primary'),
    /Display capture failed/,
  );
  await assert.rejects(f.adapter.captureAppshot(), /not supported/);
});
