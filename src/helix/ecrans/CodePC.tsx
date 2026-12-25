/** L'agent de code de l'ordinateur : ses sessions, ce qu'il fait, ce qu'il change. */
import React, {useRef, useState} from 'react';
import {
  FlatList,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  useWindowDimensions,
  View,
} from 'react-native';
import {KeyboardAvoidingView} from 'react-native-keyboard-controller';
import {useHeaderHeight} from '@react-navigation/elements';
import {observer} from 'mobx-react';

import {MarkdownView} from '../../components/MarkdownView';
import {useTheme} from '../../hooks';
import {chatsStore} from '../etat/chats';
import {
  changements,
  cibleAction,
  codeStore,
  type ActionCode,
  type SessionCode,
  type TourCode,
} from '../etat/code';
import {liaisonStore, type Echec} from '../etat/liaison';
import {texte, type CleTexte} from '../i18n';
import {Approbations} from '../ui/CarteApprobation';
import {ChoixModele} from '../ui/ChoixModele';
import {Composeur} from '../ui/Composeur';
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
import {useAttenteModeles, useOrdinateur, useRetour} from './useOrdinateur';

const VERBES: Record<string, CleTexte> = {
  read: 'code.action.read',
  write: 'code.action.write',
  edit: 'code.action.edit',
  multiedit: 'code.action.edit',
  patch: 'code.action.edit',
  apply_patch: 'code.action.edit',
  bash: 'code.action.bash',
  grep: 'code.action.recherche',
  glob: 'code.action.recherche',
  list: 'code.action.list',
  task: 'code.action.task',
  webfetch: 'code.action.web',
  todowrite: 'code.action.todo',
};

export const CodePC: React.FC = observer(() => {
  const theme = useTheme();
  const s = styles(theme);
  const [ouverte, setOuverte] = useState(false);
  useAttenteModeles();
  useOrdinateur(() => {
    if (!chatsStore.modeles.length) {
      chatsStore.charger();
    }
    codeStore.charger();
    if (codeStore.ouverte) {
      codeStore.relire();
    }
  });
  const fermer = () => {
    setOuverte(false);
    codeStore.fermer();
    codeStore.charger();
  };
  useRetour(ouverte && liaisonStore.relie, fermer);
  const ouvrir = (session: SessionCode | null) => {
    if (session) {
      codeStore.ouvrir(session);
    } else {
      codeStore.fermer();
    }
    setOuverte(true);
  };

  if (!liaisonStore.relie) {
    return (
      <View style={s.ecran}>
        <NonRelie />
      </View>
    );
  }
  if (ouverte) {
    return <Session fermer={fermer} />;
  }
  const absent = codeStore.etat?.available === false;
  return (
    <View style={s.ecran} testID="code-pc">
      <Approbations />
      <FlatList<SessionCode>
        data={codeStore.sessions.slice()}
        keyExtractor={x => x.id}
        contentContainerStyle={[s.defile, {flexGrow: 1}]}
        refreshControl={
          <RefreshControl
            refreshing={codeStore.chargement && codeStore.lues}
            onRefresh={() => codeStore.charger()}
          />
        }
        ListHeaderComponent={
          <View style={{gap: theme.spacing.m}}>
            <Lieu ou="ordinateur" />
            <BandeauEchec
              echec={codeStore.echec}
              reessayer={() => codeStore.charger()}
            />
            {absent ? (
              <Texte ton="danger">{texte('code.indisponible')}</Texte>
            ) : null}
            <Bouton
              titre={texte('code.nouvelle')}
              inactif={!codeStore.lues || absent}
              onPress={() => ouvrir(null)}
              testID="nouvelle-session"
            />
          </View>
        }
        ListEmptyComponent={
          codeStore.lues ? (
            <Vide>{texte('code.vide')}</Vide>
          ) : codeStore.chargement ? (
            <Attente />
          ) : undefined
        }
        renderItem={({item}) => (
          <Carte onPress={() => ouvrir(item)} testID={`session-${item.id}`}>
            <Texte numberOfLines={2}>{item.titre}</Texte>
            <Texte taille="petit" ton="discret" numberOfLines={1}>
              {item.dossier}
            </Texte>
            <Texte taille="petit" ton={item.enCours ? 'accent' : 'discret'}>
              {item.enCours ? texte('code.encours') : quand(item.maj)}
            </Texte>
          </Carte>
        )}
      />
    </View>
  );
});

const Session: React.FC<{fermer: () => void}> = observer(({fermer}) => {
  const theme = useTheme();
  const s = styles(theme);
  const haut = useHeaderHeight();
  const [echec, setEchec] = useState<Echec | null>(null);
  const defile = useRef<ScrollViewInstance>(null);
  const enBas = useRef(true);
  const {tour, ouverte} = codeStore;
  const dossier = ouverte?.dossier ?? codeStore.etat?.projectDir ?? '';
  const {statut, fin} = tour;
  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={haut}
      style={s.ecran}>
      <View
        style={[
          s.ligne,
          {paddingHorizontal: theme.spacing.m, justifyContent: 'space-between'},
        ]}>
        <Bouton
          genre="lien"
          titre={`‹ ${texte('commun.retour')}`}
          onPress={fermer}
          testID="retour"
        />
        <ChoixModele
          modeles={chatsStore.modelesDeChat}
          choisi={codeStore.modele ?? chatsStore.modele}
          choisir={id => codeStore.choisirModele(id)}
          inactif={tour.enCours}
        />
      </View>
      <View style={{paddingHorizontal: theme.spacing.m, gap: 4}}>
        <Lieu ou="ordinateur" />
        {dossier ? (
          <Texte taille="petit" ton="discret" numberOfLines={1}>
            {texte('code.dossier', {dossier})}
          </Texte>
        ) : null}
      </View>
      <ScrollView
        ref={defile}
        contentContainerStyle={s.defile}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={100}
        onScroll={e => {
          const {contentOffset, contentSize, layoutMeasurement} = e.nativeEvent;
          enBas.current =
            contentSize.height - contentOffset.y - layoutMeasurement.height <
            80;
        }}
        onContentSizeChange={() => {
          if (enBas.current) {
            defile.current?.scrollToEnd({animated: false});
          }
        }}
        testID="session-code">
        {codeStore.ouverture && !tour.tours.length ? <Attente /> : null}
        {tour.tours.map((t, i) => (
          <Tour key={i} tour={t} dossier={dossier} />
        ))}
        {tour.enCours && statut ? (
          <Texte taille="petit" ton="accent" testID="statut-code">
            {'message' in statut
              ? statut.message
              : texte(`code.statut.${statut.cle}`)}
          </Texte>
        ) : null}
        {fin ? (
          <Texte taille="petit" ton="danger" testID="fin-code">
            {fin.type === 'arret'
              ? texte('code.fin.arret')
              : fin.type === 'note'
                ? texte(`code.fin.${fin.cle}`)
                : fin.message || texte('code.fin.erreur')}
          </Texte>
        ) : null}
        <BandeauEchec echec={echec ?? codeStore.echec} />
      </ScrollView>
      <Approbations />
      <Composeur
        invite={texte('code.saisie')}
        titreEnvoyer={texte('chats.envoyer')}
        titreArreter={texte('code.interrompre')}
        occupe={tour.enCours}
        inactif={codeStore.ouverture}
        arreter={() => codeStore.interrompre()}
        envoyer={async t => {
          enBas.current = true;
          const e = await codeStore.envoyer(t);
          setEchec(e);
          return !e;
        }}
      />
    </KeyboardAvoidingView>
  );
});

const Tour: React.FC<{tour: TourCode; dossier: string}> = observer(
  ({tour, dossier}) => {
    const s = styles(useTheme());
    const {width} = useWindowDimensions();
    if (tour.role === 'user') {
      return (
        <View style={s.bulle}>
          <Texte selectable>{tour.texte}</Texte>
        </View>
      );
    }
    return (
      <View style={{gap: 8}}>
        {tour.outils.map(a => (
          <Action key={a.callID} action={a} dossier={dossier} />
        ))}
        {tour.texte ? (
          <MarkdownView
            markdownText={tour.texte}
            maxMessageWidth={width - 32}
            selectable
          />
        ) : null}
      </View>
    );
  },
);

/** Assez pour comprendre une modification d'un coup d'œil ; le reste se déplie. */
const LIGNES_VUES = 40;

const Action: React.FC<{action: ActionCode; dossier: string}> = observer(
  ({action, dossier}) => {
    const theme = useTheme();
    const s = styles(theme);
    const [deplie, setDeplie] = useState(false);
    const [tout, setTout] = useState(false);
    const lignes = deplie ? changements(action) : [];
    const vues = tout ? lignes : lignes.slice(0, LIGNES_VUES);
    const verbe = VERBES[action.tool];
    const cible = cibleAction(action, dossier);
    const commande = action.tool === 'bash' ? action.input.command : null;
    return (
      <Carte
        onPress={() => setDeplie(!deplie)}
        testID={`action-${action.callID}`}
        style={{padding: 12}}>
        <View style={s.ligne}>
          <Texte
            taille="petit"
            ton={action.etat === 'echec' ? 'danger' : 'accent'}>
            {{encours: '…', fini: '✓', echec: '✗'}[action.etat]}
          </Texte>
          <Texte
            taille="petit"
            numberOfLines={deplie ? undefined : 1}
            style={s.pousse}>
            {`${verbe ? texte(verbe) : action.tool} ${cible}`}
          </Texte>
        </View>
        {deplie && typeof commande === 'string' ? (
          <Texte taille="code" selectable>
            {`$ ${commande}`}
          </Texte>
        ) : null}
        {vues.length ? (
          <View testID="changements">
            {vues.map((l, i) => (
              <Texte
                key={i}
                taille="code"
                style={{
                  backgroundColor:
                    l.signe === '+'
                      ? theme.colors.btnReadyBg
                      : l.signe === '-'
                        ? theme.colors.errorContainer
                        : undefined,
                  color:
                    l.signe === '+'
                      ? theme.colors.btnReadyText
                      : l.signe === '-'
                        ? theme.colors.onErrorContainer
                        : theme.colors.onSurfaceVariant,
                }}>
                {`${l.signe} ${l.texte}`}
              </Texte>
            ))}
          </View>
        ) : null}
        {lignes.length > vues.length ? (
          <Bouton
            genre="lien"
            titre={`${texte('code.tout')} (${texte('code.lignes.autres', {n: lignes.length - vues.length})})`}
            onPress={() => setTout(true)}
          />
        ) : null}
        {deplie &&
        action.apercu &&
        (!lignes.length || action.etat === 'echec') ? (
          <View>
            <Texte taille="petit" ton="discret">
              {texte('code.resultat')}
            </Texte>
            <Texte
              taille="code"
              selectable
              ton={action.etat === 'echec' ? 'danger' : 'normal'}>
              {action.apercu}
            </Texte>
          </View>
        ) : null}
      </Carte>
    );
  },
);
