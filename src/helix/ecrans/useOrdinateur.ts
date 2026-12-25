/** Quand relire ce qui vient de l'ordinateur, et quand écouter ses demandes. */
import {useCallback, useEffect, useRef} from 'react';
import {AppState, BackHandler} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';

import {approbationsStore} from '../etat/approbations';
import {chatsStore} from '../etat/chats';
import {liaisonStore} from '../etat/liaison';

/** À l'ouverture de la page et au retour dans l'application. */
export function useOrdinateur(charger: () => void) {
  const relire = useRef(charger);
  relire.current = charger;
  const {relie} = liaisonStore;
  useFocusEffect(
    useCallback(() => {
      if (!relie) {
        return;
      }
      relire.current();
      const sub = AppState.addEventListener('change', etat => {
        if (etat === 'active') {
          relire.current();
        }
      });
      return () => sub.remove();
    }, [relie]),
  );
}

const ATTENTE_MODELES_MS = 4_000;

/** Tant que l'ordinateur n'annonce aucun modèle de Chat, on le lui redemande. */
export function useAttenteModeles() {
  const attendre = liaisonStore.relie && !chatsStore.modele;
  useFocusEffect(
    useCallback(() => {
      if (!attendre) {
        return;
      }
      const m = setInterval(() => {
        if (AppState.currentState !== 'background') {
          chatsStore.relireModeles();
        }
      }, ATTENTE_MODELES_MS);
      return () => clearInterval(m);
    }, [attendre]),
  );
}

/**
 * Une seule fois, à la racine : tant que l'application est à l'écran, une
 * demande d'approbation arrive où que l'on soit. En arrière-plan le système
 * coupe les connexions : on ferme la nôtre plutôt que de la laisser mourir.
 */
export function useEcouteApprobations(relie: boolean) {
  useEffect(() => {
    if (!relie) {
      return;
    }
    if (AppState.currentState !== 'background') {
      approbationsStore.suivre();
    }
    const sub = AppState.addEventListener('change', etat => {
      if (etat === 'active') {
        // Le téléphone a pu changer de réseau en veille : l'adresse retenue n'est plus sûre.
        liaisonStore.client?.oublierAdresse();
        approbationsStore.suivre();
      } else if (etat === 'background') {
        approbationsStore.cesser();
      }
    });
    return () => {
      sub.remove();
      approbationsStore.cesser();
    };
  }, [relie]);
}

/** Le bouton Retour d'Android remonte d'une conversation à la liste avant de quitter la page. */
export function useRetour(actif: boolean, retour: () => void) {
  const f = useRef(retour);
  f.current = retour;
  useFocusEffect(
    useCallback(() => {
      if (!actif) {
        return;
      }
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        f.current();
        return true;
      });
      return () => sub.remove();
    }, [actif]),
  );
}
