/**
 * Un flux d'évènements tenu ouvert tant qu'on le demande : rouvert après une
 * coupure, une seconde plus tard puis de moins en moins vite, trente au plus.
 */
import type {ClientHelix} from '../reseau/client';
import type {EvenementSse} from '../reseau/sse';

export function suivreFlux(
  client: ClientHelix,
  chemin: string | (() => string),
  suivi: {
    recevoir: (donnees: any, brut: EvenementSse) => void;
    /** À chaque ouverture, la première comprise : ce qui s'est passé entre-temps est à relire. */
    ouvert?: () => void;
    coupe?: (e: unknown) => void;
  },
): () => void {
  let fini = false;
  let essais = 0;
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  let arreter: () => void = () => {};
  const ouvrir = () => {
    const f = client.flux(
      typeof chemin === 'string' ? chemin : chemin(),
      e => {
        let donnees: any;
        try {
          donnees = JSON.parse(e.donnees);
        } catch {
          return;
        }
        if (!fini) {
          suivi.recevoir(donnees, e);
        }
      },
      {
        surOuverture: () => {
          essais = 0;
          if (!fini) {
            suivi.ouvert?.();
          }
        },
      },
    );
    arreter = f.arreter;
    f.fini
      .then(
        () => undefined,
        (e: unknown) => e,
      )
      .then(e => {
        if (fini) {
          return;
        }
        suivi.coupe?.(e);
        minuteur = setTimeout(ouvrir, Math.min(30_000, 1_000 * 2 ** essais++));
      });
  };
  ouvrir();
  return () => {
    fini = true;
    clearTimeout(minuteur);
    arreter();
  };
}
