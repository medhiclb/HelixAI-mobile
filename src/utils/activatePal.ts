import {Alert} from 'react-native';

import {chatSessionStore, modelStore, uiStore} from '../store';
import {t} from '../locales';
import {ROUTES} from './navigationConstants';
import type {Pal} from '../types/pal';
import type {Model} from './types';

interface NavigationLike {
  navigate: (route: string) => void;
}

const loadPalDefaultModel = async (localPal: Pal) => {
  const palDefaultModel = modelStore.availableModels.find(
    m => m.id === localPal.defaultModel?.id,
  );
  if (!palDefaultModel) {
    return;
  }
  if (!modelStore.activeModel) {
    await modelStore.selectModel(palDefaultModel);
  } else if (palDefaultModel.id !== modelStore.activeModelId) {
    const {l10n} = uiStore;
    Alert.alert(
      l10n.misc.switchModelTitle,
      t(l10n.misc.switchModelMessage, {name: palDefaultModel.name}),
      [
        {text: l10n.misc.keepCurrentModel, style: 'cancel'},
        {
          text: l10n.misc.switchModel,
          onPress: () => {
            modelStore.selectModel(palDefaultModel);
          },
        },
      ],
    );
  }
};

export const activatePalWithModel = async (
  localPal: Pal,
  navigation: NavigationLike,
  model?: Model,
): Promise<void> => {
  if (model) {
    await modelStore.selectModel(model);
    await chatSessionStore.setActivePal(localPal.id);
  } else {
    await chatSessionStore.setActivePal(localPal.id);
    await loadPalDefaultModel(localPal);
  }
  navigation.navigate(ROUTES.CHAT);
};
