/**
 * useDeepLinking Hook
 *
 * Handles deep link navigation from iOS Shortcuts
 * Must be called from a component inside NavigationContainer
 */

import {useEffect, useCallback} from 'react';
import {Alert, Linking} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {deepLinkService, DeepLinkParams} from '../services/DeepLinkService';
import {liaisonStore} from '../helix/etat/liaison';
import {estLienHelix} from '../helix/lien';
import {chatSessionStore, palStore, deepLinkStore, uiStore} from '../store';
import {t} from '../locales';
import {ROUTES} from '../utils/navigationConstants';

/**
 * Hook for handling deep link navigation
 * Call this once in a component inside NavigationContainer
 */
export const useDeepLinking = () => {
  const navigation = useNavigation();

  const handleChatDeepLink = useCallback(
    async (palId: string, palName?: string, message?: string) => {
      const {l10n} = uiStore;
      try {
        // Find the pal
        const pal = palStore.pals.find(p => p.id === palId);

        if (!pal) {
          console.error(`Pal not found: ${palId} (${palName})`);

          // Show user-friendly error message
          Alert.alert(
            l10n.misc.personaNotFoundTitle,
            t(l10n.misc.personaNotFound, {name: palName || palId}),
            [{text: l10n.common.ok}],
          );
          return;
        }

        // Store message to prefill if provided
        if (message) {
          deepLinkStore.setPendingMessage(message);
        }

        // Set the pal as active
        await chatSessionStore.setActivePal(pal.id);

        // Navigate to chat screen with proper typing
        (navigation as any).navigate(ROUTES.CHAT);
      } catch (error) {
        console.error('Error handling chat deep link:', error);

        // Show user-friendly error message
        Alert.alert(l10n.misc.openChatErrorTitle, l10n.errors.unexpectedError, [
          {text: l10n.common.ok},
        ]);
      }
    },
    [navigation],
  );

  const handleDeepLink = useCallback(
    async (params: DeepLinkParams) => {
      // Le lien d'un ordinateur porte un code qui vaut une séance : il va à la
      // page qui demande l'accord, et ne s'écrit dans aucun journal.
      if (estLienHelix(params.url)) {
        liaisonStore.recevoirLien(params.url);
        return;
      }

      // Handle chat deep links
      if (params.host === 'chat' && params.queryParams) {
        const {palId, palName, message} = params.queryParams;

        if (palId) {
          await handleChatDeepLink(palId, palName, message);
        }
      }
    },
    [handleChatDeepLink],
  );

  useEffect(() => {
    // Initialize deep link service
    deepLinkService.initialize();

    // Add deep link handler
    const removeListener = deepLinkService.addListener(handleDeepLink);

    // Cleanup on unmount
    return () => {
      removeListener();
      deepLinkService.cleanup();
    };
  }, [handleDeepLink]);

  // Android n'a pas de module à nous pour les liens : `Linking` les donne, au
  // lancement comme application ouverte. Sur iOS ils arrivent par le module
  // ci-dessus ; un même lien reçu deux fois ne demande l'accord qu'une fois.
  useEffect(() => {
    Linking.getInitialURL()
      .then(url => {
        if (url && estLienHelix(url)) {
          liaisonStore.recevoirLien(url);
        }
      })
      .catch(() => {
        // getInitialURL rejects on some surfaces; the warm listener still runs.
      });

    // addEventListener is at the RN native bridge edge; contain a synchronous
    // throw so it can't tear down the rest of the hook's lifecycle.
    let sub: {remove: () => void} | null = null;
    try {
      sub = Linking.addEventListener('url', ({url}) => {
        if (url && estLienHelix(url)) {
          liaisonStore.recevoirLien(url);
        }
      });
    } catch {
      sub = null;
    }

    return () => {
      sub?.remove();
    };
  }, []);
};

/**
 * Hook for accessing pending message state
 * Can be called from any component (doesn't require navigation)
 */
export const usePendingMessage = () => {
  return {
    pendingMessage: deepLinkStore.pendingMessage,
    clearPendingMessage: () => {
      deepLinkStore.clearPendingMessage();
    },
  };
};
