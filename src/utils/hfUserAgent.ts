import DeviceInfo from 'react-native-device-info';

/** Ce que Hugging Face voit de nous : le nom de l'application et sa version, rien de la personne. */
export const hfUserAgent = (): string => `Helix/${DeviceInfo.getVersion()}`;
