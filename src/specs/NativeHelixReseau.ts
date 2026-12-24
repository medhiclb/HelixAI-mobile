import type {CodegenTypes, TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/** Le réseau vers l'ordinateur. Ce qu'on en fait : `src/helix/reseau/transport.ts`. */
export interface Spec extends TurboModule {
  requete(id: string, options: CodegenTypes.UnsafeObject): void;
  annuler(id: string): void;
  addListener(eventName: string): void;
  removeListeners(count: CodegenTypes.Double): void;
}

export default TurboModuleRegistry.get<Spec>('HelixReseau');
