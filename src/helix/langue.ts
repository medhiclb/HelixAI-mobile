/**
 * La langue du téléphone, et le sens de lecture qui va avec.
 */
import {Alert, I18nManager} from 'react-native';

import {supportedLanguages, type AvailableLanguage} from '../locales';
import {getPhoneLocale} from '../services/tts/engines/system/phoneLocale';

/** Celle du téléphone quand Helix la parle, sinon le français : c'est la langue source. */
export function langueParDefaut(
  locale: string | undefined = getPhoneLocale(),
): AvailableLanguage {
  const code = locale?.toLowerCase().split(/[-_]/)[0];
  return supportedLanguages.find(langue => langue === code) ?? 'fr';
}

const deDroiteAGauche = (langue: AvailableLanguage) => langue === 'ar';

/**
 * iOS et Android ne retournent l'écran qu'au démarrage : on pose le réglage
 * tout de suite, et on dit de rouvrir Helix quand il change vraiment.
 */
export function suivreLeSens(
  langue: AvailableLanguage,
  prevenir?: {titre: string; texte: string},
): void {
  const voulu = deDroiteAGauche(langue);
  if (I18nManager.isRTL === voulu) {
    // Un aller-retour dans le même lancement annule le changement prévu.
    I18nManager.allowRTL(voulu);
    I18nManager.forceRTL(voulu);
    return;
  }
  I18nManager.allowRTL(voulu);
  I18nManager.forceRTL(voulu);
  if (prevenir) {
    Alert.alert(prevenir.titre, prevenir.texte);
  }
}
