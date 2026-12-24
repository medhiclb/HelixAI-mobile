/** Les tâches que l'ordinateur fait à heure dite, et ce qu'il en a rapporté. */
import React, {useState} from 'react';
import {
  FlatList,
  RefreshControl,
  Switch,
  useWindowDimensions,
  View,
} from 'react-native';
import {observer} from 'mobx-react';

import {MarkdownView} from '../../components/MarkdownView';
import {useTheme} from '../../hooks';
import {uiStore} from '../../store';
import {liaisonStore} from '../etat/liaison';
import {tachesStore, type TacheProgrammee} from '../etat/taches';
import {texte} from '../i18n';
import {Approbations} from '../ui/CarteApprobation';
import {
  Attente,
  BandeauEchec,
  Bouton,
  Carte,
  Lieu,
  NonRelie,
  Texte,
  Vide,
  styles,
} from '../ui/kit';
import {quand} from './ChatsPC';
import {useOrdinateur} from './useOrdinateur';

/** « jour » va de 0 (dimanche) à 6 ; le 4 janvier 1970 était un dimanche. */
const nomJour = (jour: number): string =>
  new Date(Date.UTC(1970, 0, 4 + (jour % 7))).toLocaleDateString(
    uiStore.language,
    {
      weekday: 'long',
      timeZone: 'UTC',
    },
  );

export function direRythme(t: TacheProgrammee): string {
  const heure = t.heure ?? '';
  const {type, jour = 1} = t.rythme;
  if (type === 'semaine') {
    return texte('taches.semaine', {jour: nomJour(jour), heure});
  }
  if (type === 'mois') {
    return jour === -1
      ? texte('taches.mois.dernier', {heure})
      : texte('taches.mois', {jour, heure});
  }
  return texte(`taches.${type}`, {heure});
}

export const TachesPC: React.FC = observer(() => {
  const theme = useTheme();
  const s = styles(theme);
  useOrdinateur(() => tachesStore.charger());
  if (!liaisonStore.relie) {
    return (
      <View style={s.ecran}>
        <NonRelie />
      </View>
    );
  }
  return (
    <View style={s.ecran} testID="taches-pc">
      <Approbations />
      <FlatList<TacheProgrammee>
        data={tachesStore.taches.slice()}
        keyExtractor={t => t.id}
        contentContainerStyle={[s.defile, {flexGrow: 1}]}
        refreshControl={
          <RefreshControl
            refreshing={tachesStore.chargement && tachesStore.lues}
            onRefresh={() => tachesStore.charger()}
          />
        }
        ListHeaderComponent={
          <View style={{gap: theme.spacing.m}}>
            <Lieu ou="ordinateur" />
            <BandeauEchec
              echec={tachesStore.echec}
              reessayer={() => tachesStore.charger()}
            />
          </View>
        }
        ListEmptyComponent={
          tachesStore.lues ? (
            <Vide>{texte('taches.vide')}</Vide>
          ) : tachesStore.chargement ? (
            <Attente />
          ) : undefined
        }
        renderItem={({item}) => <Tache tache={item} />}
      />
    </View>
  );
});

const Tache: React.FC<{tache: TacheProgrammee}> = observer(({tache: t}) => {
  const theme = useTheme();
  const s = styles(theme);
  const {width} = useWindowDimensions();
  const [deplie, setDeplie] = useState(false);
  const [rapport, setRapport] = useState(0);
  const enCours = t.enCours || tachesStore.enLancement.has(t.id);
  const executions = (t.executions ?? [])
    .slice()
    .sort((a, b) => new Date(b.quand).getTime() - new Date(a.quand).getTime());
  return (
    <Carte onPress={() => setDeplie(!deplie)} testID={`tache-${t.id}`}>
      <View style={s.ligne}>
        <Texte taille="soustitre" style={s.pousse}>
          {t.titre}
        </Texte>
        <Switch
          accessibilityLabel={texte(
            t.active ? 'taches.active' : 'taches.pause',
          )}
          value={t.active}
          onValueChange={v => tachesStore.activer(t.id, v)}
        />
      </View>
      <Texte taille="petit" ton="discret">
        {direRythme(t)}
      </Texte>
      <Texte taille="petit" ton={enCours ? 'accent' : 'discret'}>
        {enCours
          ? texte('taches.encours')
          : !t.active
            ? texte('taches.pause')
            : t.prochaine
              ? texte('taches.prochaine', {quand: quand(t.prochaine)})
              : ''}
      </Texte>
      {t.raison ? (
        <Texte taille="petit" ton="danger">
          {t.raison}
        </Texte>
      ) : null}
      {deplie ? (
        <>
          <Texte taille="petit" ton="discret">
            {texte('taches.consigne')}
          </Texte>
          <Texte taille="petit" selectable>
            {t.consigne}
          </Texte>
          <Bouton
            genre="contour"
            titre={texte('taches.lancer')}
            occupe={enCours}
            onPress={() => tachesStore.lancer(t.id)}
            testID="lancer-tache"
          />
          <Texte taille="petit" ton="discret">
            {texte(
              executions.length ? 'taches.rapports' : 'taches.rapports.aucun',
            )}
          </Texte>
          {executions.map((e, i) => (
            <View key={i}>
              <Bouton
                genre="lien"
                style={{alignSelf: 'flex-start', paddingHorizontal: 0}}
                titre={`${e.ok ? '✓' : '✗'} ${quand(e.quand)}${e.ok ? '' : ` · ${texte('taches.echouee')}`} ${rapport === i ? '▴' : '▾'}`}
                onPress={() => setRapport(rapport === i ? -1 : i)}
              />
              {rapport === i ? (
                <MarkdownView
                  markdownText={e.resultat ?? ''}
                  maxMessageWidth={width - 64}
                  selectable
                />
              ) : null}
            </View>
          ))}
        </>
      ) : null}
    </Carte>
  );
});
