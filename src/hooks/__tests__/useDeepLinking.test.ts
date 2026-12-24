/**
 * useDeepLinking — cold-launch routing tests
 *
 * Covers the SHOULD rows from the Test Requirements table for the
 * `__E2E__`-gated `useEffect` that reads
 * `Linking.getInitialURL()` and routes to `BenchmarkRunner` when the
 * launching intent matches `pocketpal://e2e/benchmark`.
 *
 * Notes:
 * - We do NOT cover the existing iOS-only chat-deep-link path here; the
 *   only behavioral delta in this story is the cold-launch effect.
 * - We render via `renderHook` so the hook can subscribe to
 *   `useNavigation()` without a full screen tree.
 */

import {Alert, Linking} from 'react-native';
import {renderHook} from '@testing-library/react-native';

import {useDeepLinking} from '../useDeepLinking';
import {deepLinkService} from '../../services/DeepLinkService';
import {chatSessionStore, palStore} from '../../store';

// Stable navigate spy that we re-assert across the file. The hook reads
// `useNavigation()` once per render, so capturing the function from a
// module-level mock keeps the spy alive across re-renders.
const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => {
  const actualNav = jest.requireActual('@react-navigation/native');
  return {
    ...actualNav,
    useNavigation: () => ({
      navigate: mockNavigate,
      addListener: jest.fn(() => ({remove: jest.fn()})),
      goBack: jest.fn(),
      setOptions: jest.fn(),
      dispatch: jest.fn(),
    }),
  };
});

// Stub the iOS-only DeepLinkService so the second `useEffect` (chat-deep-link
// path) is a no-op and doesn't mask the cold-launch effect under test.
jest.mock('../../services/DeepLinkService', () => ({
  deepLinkService: {
    initialize: jest.fn(),
    addListener: jest.fn(() => () => {}),
    cleanup: jest.fn(),
  },
}));

describe('useDeepLinking — cold-launch routing', () => {
  let getInitialURLSpy: jest.SpyInstance;
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    getInitialURLSpy = jest.spyOn(Linking, 'getInitialURL');
    // The prod hub/run Linking effect surfaces an Alert on invalid links.
    // Benchmark URLs are invalid hub links, so silence the Alert here.
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    // Default: __E2E__ is true via jest/setup.ts; individual tests flip
    // it to false to assert the gate.
    (global as any).__E2E__ = true;
  });

  afterEach(() => {
    getInitialURLSpy.mockRestore();
    alertSpy.mockRestore();
  });

  it('does NOT navigate when getInitialURL returns null (regular launch)', async () => {
    getInitialURLSpy.mockResolvedValue(null);

    renderHook(() => useDeepLinking());

    await Promise.resolve();
    await Promise.resolve();

    expect(getInitialURLSpy).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('does NOT navigate when getInitialURL returns an unrelated URL', async () => {
    getInitialURLSpy.mockResolvedValue('pocketpal://chat?palId=foo');

    renderHook(() => useDeepLinking());

    await Promise.resolve();
    await Promise.resolve();

    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('swallows getInitialURL rejections without navigating', async () => {
    getInitialURLSpy.mockRejectedValue(new Error('linking unavailable'));

    expect(() => renderHook(() => useDeepLinking())).not.toThrow();

    await Promise.resolve();
    await Promise.resolve();

    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('removes the warm-state url listener on unmount', async () => {
    getInitialURLSpy.mockResolvedValue(null);
    const removeSpy = jest.fn();
    const addEventListenerSpy = jest
      .spyOn(Linking, 'addEventListener')
      .mockImplementation(() => ({remove: removeSpy}) as any);

    const {unmount} = renderHook(() => useDeepLinking());
    await Promise.resolve();
    unmount();

    expect(removeSpy).toHaveBeenCalledTimes(1);
    addEventListenerSpy.mockRestore();
  });

  it('contains a synchronous addEventListener throw without breaking the hook lifecycle', async () => {
    getInitialURLSpy.mockResolvedValue(null);
    const addEventListenerSpy = jest
      .spyOn(Linking, 'addEventListener')
      .mockImplementation(() => {
        throw new Error('native-bridge-blew-up');
      });

    // The hook must still mount and unmount without surfacing the throw.
    const {unmount} = renderHook(() => useDeepLinking());
    await Promise.resolve();
    expect(() => unmount()).not.toThrow();

    addEventListenerSpy.mockRestore();
  });
});

describe('useDeepLinking — deep-link routing', () => {
  // The registered deep-link handler, captured from deepLinkService.addListener.
  const getHandler = (): ((params: any) => Promise<void>) => {
    const addListener = deepLinkService.addListener as jest.Mock;
    return addListener.mock.calls[addListener.mock.calls.length - 1][0];
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (global as any).__E2E__ = false;
    jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(null);
  });

  it('routes the chat host link to the Pal', async () => {
    (palStore as any).pals = [{id: 'p1'}];
    renderHook(() => useDeepLinking());
    await getHandler()({
      url: 'pocketpal://chat?palId=p1',
      scheme: 'pocketpal',
      host: 'chat',
      queryParams: {palId: 'p1'},
    });
    expect(chatSessionStore.setActivePal).toHaveBeenCalledWith('p1');
  });
});
