/**
 * Une action que l'IA veut faire, et tout ce qu'elle fera exactement.
 *
 * Accepter depuis un petit écran ne doit pas être accepter à l'aveugle : la
 * commande, le mail et les arguments sont montrés en entier, et un champ que
 * cette application ne connaît pas s'affiche tel quel plutôt que de manquer.
 */
import React from 'react';
import {ScrollView, View} from 'react-native';
import {observer} from 'mobx-react';

import {useTheme} from '../../hooks';
import {approbationsStore, type DemandeApprobation} from '../etat/approbations';
import {liaisonStore} from '../etat/liaison';
import {texte, type CleTexte} from '../i18n';
import {BandeauEchec, Bouton, Carte, Texte, styles} from './kit';

const CHAMPS: [string, CleTexte][] = [
  ['outil', 'approbation.outil'],
  ['employe', 'approbation.employe'],
  ['tache', 'approbation.tache'],
  ['commande', 'approbation.commande'],
  ['url', 'approbation.url'],
  ['cible', 'approbation.cible'],
  ['cibles', 'approbation.cible'],
  ['destination', 'approbation.destination'],
  ['destinataire', 'approbation.destination'],
  ['texteFinal', 'approbation.texte'],
];

/** Champs de service, sans effet sur ce qui sera fait. */
const SANS_INTERET = new Set(['surface', 'unique', 'horsMachine', 'envoi']);

const ecrire = (v: unknown): string =>
  typeof v === 'string'
    ? v
    : Array.isArray(v) && v.every(x => typeof x === 'string')
      ? v.join('\n')
      : JSON.stringify(v, null, 2);

const plein = (v: unknown): boolean =>
  v !== undefined &&
  v !== null &&
  v !== '' &&
  v !== false &&
  !(Array.isArray(v) && v.length === 0);

/** Les lignes affichées, dans l'ordre : rien de ce que l'instance envoie n'est laissé de côté. */
export function lignesDetail(
  d: DemandeApprobation,
): {nom: string; valeur: string}[] {
  const detail = d.detail ?? {};
  const lignes: {nom: string; valeur: string}[] = [];
  const vus = new Set(CHAMPS.map(([c]) => c));
  for (const [champ, cle] of CHAMPS) {
    if (champ === 'cible' && plein(detail.cibles)) {
      continue;
    }
    if (plein(detail[champ])) {
      lignes.push({nom: texte(cle), valeur: ecrire(detail[champ])});
    }
  }
  const envoi = detail.envoi as Record<string, unknown> | undefined;
  if (envoi) {
    const mail: Record<string, CleTexte> = {
      a: 'approbation.mail.a',
      cc: 'approbation.mail.cc',
      objet: 'approbation.mail.objet',
      corps: 'approbation.mail.corps',
    };
    for (const [champ, valeur] of Object.entries(envoi)) {
      if (plein(valeur)) {
        lignes.push({
          nom: mail[champ] ? texte(mail[champ]) : champ,
          valeur: ecrire(valeur),
        });
      }
    }
  }
  const {arguments: args, ...reste} = detail;
  if (
    plein(args) &&
    !(typeof args === 'object' && Object.keys(args as object).length === 0)
  ) {
    lignes.push({nom: texte('approbation.arguments'), valeur: ecrire(args)});
  }
  for (const [champ, valeur] of Object.entries(reste)) {
    if (!vus.has(champ) && !SANS_INTERET.has(champ) && plein(valeur)) {
      lignes.push({nom: champ, valeur: ecrire(valeur)});
    }
  }
  return lignes;
}

export const CarteApprobation: React.FC<{demande: DemandeApprobation}> =
  observer(({demande}) => {
    const s = styles(useTheme());
    const occupe = approbationsStore.enReponse.has(demande.id);
    return (
      <Carte testID={`approbation-${demande.id}`}>
        <Texte taille="petit" ton="discret">
          {texte('approbation.titre')}
          {liaisonStore.liaison?.machine
            ? ` · ${liaisonStore.liaison.machine}`
            : ''}
        </Texte>
        <Texte taille="soustitre">{demande.resume}</Texte>
        {demande.detail?.horsMachine ? (
          <Texte taille="petit" ton="danger">
            {texte('approbation.horsMachine')}
          </Texte>
        ) : null}
        <ScrollView style={{maxHeight: 320}} nestedScrollEnabled>
          {lignesDetail(demande).map((l, i) => (
            <View key={i} style={{marginBottom: 8}}>
              <Texte taille="petit" ton="discret">
                {l.nom}
              </Texte>
              <Texte taille="code" selectable>
                {l.valeur}
              </Texte>
            </View>
          ))}
        </ScrollView>
        <View style={s.ligne}>
          <Bouton
            genre="contour"
            titre={texte('approbation.refuser')}
            inactif={occupe}
            onPress={() => approbationsStore.repondre(demande.id, false)}
            style={s.pousse}
            testID="approbation-refuser"
          />
          <Bouton
            titre={texte('approbation.accepter')}
            occupe={occupe}
            onPress={() => approbationsStore.repondre(demande.id, true)}
            style={s.pousse}
            testID="approbation-accepter"
          />
        </View>
      </Carte>
    );
  });

/** À poser au-dessus du champ de saisie : la demande la plus ancienne, une à la fois. */
export const Approbations: React.FC = observer(() => {
  const s = styles(useTheme());
  const [premiere, ...autres] = approbationsStore.demandes;
  if (!premiere) {
    return null;
  }
  return (
    <View style={s.defile} testID="approbations">
      <BandeauEchec echec={approbationsStore.echec} />
      <CarteApprobation demande={premiere} />
      {autres.length ? (
        <Texte taille="petit" ton="discret" style={s.centre}>
          {autres.length === 1
            ? texte('approbation.autre.une')
            : texte('approbation.autres', {n: autres.length})}
        </Texte>
      ) : null}
    </View>
  );
});
