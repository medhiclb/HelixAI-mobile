import {Appearance} from 'react-native';

import {makePersistable} from 'mobx-persist-store';
import {makeAutoObservable, runInAction} from 'mobx';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  l10n,
  supportedLanguages as localesSupportedLanguages,
  type AvailableLanguage,
} from '../locales';
import {langueParDefaut} from '../helix/langue';
import {ErrorState} from '../utils/errors';

export class UIStore {
  static readonly GROUP_KEYS = {
    READY_TO_USE: 'ready_to_use',
    AVAILABLE_TO_DOWNLOAD: 'available_to_download',
  } as const;

  pageStates = {
    modelsScreen: {
      filters: [] as string[],
      expandedGroups: {
        [UIStore.GROUP_KEYS.READY_TO_USE]: true,
      },
    },
  };

  // This is a flag to auto-navigate to the chat page after loading a model
  autoNavigatetoChat = true;

  //colorScheme = useColorScheme();
  colorScheme: 'light' | 'dark' =
    Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';

  // Celle du téléphone au premier démarrage, puis celle qui est choisie.
  _language: AvailableLanguage = langueParDefaut();

  // List of supported languages (derived from locales registry)
  get supportedLanguages(): readonly AvailableLanguage[] {
    return localesSupportedLanguages;
  }

  displayMemUsage = false;

  iOSBackgroundDownloading = true;

  // Warning state for chat-related warnings (like multimodal warnings)
  chatWarning: ErrorState | null = null;

  // Models for which the tool-compatibility banner has already been shown.
  // Persisted so each model warns at most once per device.
  toolCompatWarnedModels: string[] = [];

  // Vrai dès que l'écran de bienvenue a été passé ; il ne revient plus.
  hasCompletedOnboarding: boolean = false;

  // Per-modelId dismissal of the download banner. Per-session — once the
  // download completes, the entry can be cleared so a fresh ready-to-load
  // state isn't pre-dismissed.
  dismissedDownloadIds: string[] = [];

  hasWarnedToolCompat(modelId: string): boolean {
    return this.toolCompatWarnedModels.includes(modelId);
  }

  markToolCompatWarned(modelId: string) {
    runInAction(() => {
      if (!this.toolCompatWarnedModels.includes(modelId)) {
        this.toolCompatWarnedModels.push(modelId);
      }
    });
  }

  showError(message: string) {
    // TODO: Implement error display logic (e.g., toast, alert, etc.)
    console.error(message);
  }

  setChatWarning(warning: ErrorState | null) {
    runInAction(() => {
      this.chatWarning = warning;
    });
  }

  clearChatWarning() {
    runInAction(() => {
      this.chatWarning = null;
    });
  }

  constructor() {
    makeAutoObservable(this);
    makePersistable(this, {
      name: 'UIStore',
      properties: [
        'pageStates',
        'colorScheme',
        'autoNavigatetoChat',
        'displayMemUsage',
        '_language',
        'toolCompatWarnedModels',
        'hasCompletedOnboarding',
      ],
      storage: AsyncStorage,
    });

    // backwards compatibility. Removed this from the ui settings screen.
    this.iOSBackgroundDownloading = true;
  }

  setValue<T extends keyof typeof this.pageStates>(
    page: T,
    key: keyof (typeof this.pageStates)[T],
    value: any,
  ) {
    runInAction(() => {
      if (this.pageStates[page]) {
        this.pageStates[page][key] = value;
      } else {
        console.error(`Page '${page}' does not exist in pageStates`);
      }
    });
  }

  setColorScheme(colorScheme: 'light' | 'dark') {
    runInAction(() => {
      this.colorScheme = colorScheme;
    });
  }

  setLanguage(language: AvailableLanguage) {
    runInAction(() => {
      this._language = language;
    });
  }
  get language() {
    // Une langue enregistrée peut avoir disparu du registre.
    return this._language in l10n ? this._language : 'fr';
  }

  get l10n() {
    return l10n[this.language];
  }

  setAutoNavigateToChat(value: boolean) {
    runInAction(() => {
      this.autoNavigatetoChat = value;
    });
  }

  setDisplayMemUsage(value: boolean) {
    runInAction(() => {
      this.displayMemUsage = value;
    });
  }

  setiOSBackgroundDownloading(value: boolean) {
    runInAction(() => {
      this.iOSBackgroundDownloading = value;
    });
  }

  completeOnboarding() {
    runInAction(() => {
      this.hasCompletedOnboarding = true;
    });
  }

  resetOnboarding() {
    runInAction(() => {
      this.hasCompletedOnboarding = false;
    });
  }

  isDownloadBannerDismissed(modelId: string): boolean {
    return this.dismissedDownloadIds.includes(modelId);
  }

  dismissDownloadBanner(modelId: string) {
    runInAction(() => {
      if (!this.dismissedDownloadIds.includes(modelId)) {
        this.dismissedDownloadIds.push(modelId);
      }
    });
  }

  clearDownloadBannerDismissal(modelId: string) {
    runInAction(() => {
      this.dismissedDownloadIds = this.dismissedDownloadIds.filter(
        id => id !== modelId,
      );
    });
  }
}

export const uiStore = new UIStore();
