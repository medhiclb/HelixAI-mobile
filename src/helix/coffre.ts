/**
 * Le lien avec l'ordinateur, gardé dans le trousseau du téléphone (Keychain,
 * Keystore) et nulle part ailleurs : la séance qu'il contient vaut le compte.
 */
import * as Keychain from 'react-native-keychain';

const SERVICE = 'helix.instance';

export interface Liaison {
  machine: string;
  empreinte: string | null;
  adresses: string[];
  derniere: string | null;
  jeton: string;
  seance: string;
  expire?: number | string;
  compte: {
    id: string;
    email: string;
    fullName: string;
    organisationId?: string;
  };
  produit: string;
}

/** `null` : aucun lien. Une lecture impossible se rejette, elle ne vaut pas « aucun lien ». */
export async function lireLiaison(): Promise<Liaison | null> {
  const garde = await Keychain.getGenericPassword({service: SERVICE});
  if (!garde) {
    return null;
  }
  const l = JSON.parse(garde.password);
  return l && typeof l.seance === 'string' && Array.isArray(l.adresses)
    ? l
    : null;
}

export async function garderLiaison(l: Liaison): Promise<void> {
  await Keychain.setGenericPassword('helix', JSON.stringify(l), {
    service: SERVICE,
    // Sur ce téléphone seulement : ni sauvegarde iCloud, ni autre appareil.
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function oublierLiaison(): Promise<void> {
  await Keychain.resetGenericPassword({service: SERVICE});
}
