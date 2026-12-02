import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';

export type NativeAppshotPermissions = {
  accessibility: boolean;
  screenRecording: boolean;
};

export type NativeAppshotCapture = {
  appName: string;
  bundleIdentifier?: string;
  windowTitle?: string;
  windowId: number;
  accessibilityText: string;
  screenshot: Uint8Array;
};

export type NativeDisplay = {
  id: string;
  name: string;
  width: number;
  height: number;
  primary: boolean;
};

export type NativeDisplayCapture = {
  displayId: string;
  screenshot: Uint8Array;
  /** Required acknowledgement when native-resolution capture was requested. */
  nativeResolution?: true;
};

export type NativeAppshot = {
  getPermissionState: () => NativeAppshotPermissions;
  requestAccessibility: () => boolean;
  requestScreenRecording: () => boolean;
  captureAppshot: () => Promise<NativeAppshotCapture>;
  listDisplays: () => NativeDisplay[];
  captureDisplay: (
    displayId: string,
    nativeResolution?: boolean,
  ) => Promise<NativeDisplayCapture>;
};

let loaded: NativeAppshot | undefined;
const moduleDirectory =
  typeof __dirname === 'string'
    ? __dirname
    : join(process.cwd(), 'src', 'main');
const require = createRequire(join(moduleDirectory, 'main.cjs'));

function addonPath(): string {
  const { app } = require('electron') as typeof import('electron');
  return app.isPackaged
    ? join(process.resourcesPath, 'native', 'qwen-live-harness-appshot.node')
    : join(moduleDirectory, 'native', 'qwen-live-harness-appshot.node');
}

export function loadNativeAppshot(): NativeAppshot {
  if (loaded) return loaded;
  loaded =
    process.platform === 'win32'
      ? createWindowsAppshot()
      : (require(addonPath()) as NativeAppshot);
  return loaded;
}

export function createWindowsAppshot(
  electron: Pick<
    typeof import('electron'),
    'desktopCapturer' | 'screen'
  > = require('electron'),
): NativeAppshot {
  const { desktopCapturer, screen } = electron;
  const idFor = (id: number): string => {
    const hex = createHash('sha256')
      .update('windows-display:' + id)
      .digest('hex');
    return [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20, 32),
    ].join('-');
  };
  return {
    getPermissionState: () => ({ accessibility: false, screenRecording: true }),
    requestAccessibility: () => false,
    requestScreenRecording: () => true,
    captureAppshot: async () => {
      throw new Error(
        'Windows foreground accessibility capture is not supported.',
      );
    },
    listDisplays: () =>
      screen.getAllDisplays().map((display) => ({
        id: idFor(display.id),
        name: display.label || 'Display ' + display.id,
        width: Math.round(display.size.width * display.scaleFactor),
        height: Math.round(display.size.height * display.scaleFactor),
        primary: display.id === screen.getPrimaryDisplay().id,
      })),
    captureDisplay: async (requested, nativeResolution = false) => {
      const display =
        requested === 'primary'
          ? screen.getPrimaryDisplay()
          : screen
              .getAllDisplays()
              .find((item) => idFor(item.id) === requested);
      if (!display)
        throw Object.assign(new Error('Display unavailable'), {
          code: 'DISPLAY_UNAVAILABLE',
        });
      const width = Math.round(display.size.width * display.scaleFactor);
      const height = Math.round(display.size.height * display.scaleFactor);
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width, height },
        fetchWindowIcons: false,
      });
      const source = sources.find(
        (item) => item.display_id === String(display.id),
      );
      if (!source || source.thumbnail.isEmpty())
        throw new Error('Display capture failed.');
      const size = source.thumbnail.getSize();
      if (nativeResolution && (size.width !== width || size.height !== height))
        throw new Error('Native display resolution was not returned.');
      return {
        displayId: idFor(display.id),
        screenshot: source.thumbnail.toPNG(),
        ...(nativeResolution ? { nativeResolution: true as const } : {}),
      };
    },
  };
}
