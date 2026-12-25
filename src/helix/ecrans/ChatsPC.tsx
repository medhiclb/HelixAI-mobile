/** Les Chats de l'ordinateur : la liste, puis la conversation. */
import React, {useEffect, useRef, useState} from 'react';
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
import {uiStore} from '../../store';
import {chatsStore, type ChatPC, type MessagePC} from '../etat/chats';
import {liaisonStore, type Echec} from '../etat/liaison';
import {texte} from '../i18n';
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
import {useAttenteModeles, useOrdinateur, useRetour} from './useOrdinateur';

export const quand = (v: string | number | undefined): string => {
  const d = new Date(v ?? NaN);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString(uiStore.language, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
};

export const ChatsPC: React.FC = observer(() => {
  const theme = useTheme();
  const s = styles(theme);
  const [ouvert, setOuvert] = useState(false);
  useAttenteModeles();
  useOrdinateur(() => {
    if (!chatsStore.reponse) {
      chatsStore.charger();
    }
  });
  const fermer = () => {
    setOuvert(false);
    chatsStore.ouvrir(null);
  };
  useRetour(ouvert && liaisonStore.relie, fermer);
  const ouvrir = (id: string | null) => {
    chatsStore.ouvrir(id);
    setOuvert(true);
  };

  if (!liaisonStore.relie) {
    return (
      <View style={s.ecran}>
        <NonRelie />
      </View>
    );
  }
  if (ouvert) {
    return <Conversation fermer={fermer} />;
  }
  return (
    <View style={s.ecran} testID="chats-pc">
      <Approbations />
      <FlatList<ChatPC>
        data={chatsStore.liste}
        keyExtractor={c => c.id}
        contentContainerStyle={[s.defile, {flexGrow: 1}]}
        refreshControl={
          <RefreshControl
            refreshing={chatsStore.chargement && chatsStore.lus}
            onRefresh={() => chatsStore.charger()}
          />
        }
        ListHeaderComponent={
          <View style={{gap: theme.spacing.m}}>
            <Lieu ou="ordinateur" />
            <BandeauEchec
              echec={chatsStore.echec}
              reessayer={() => chatsStore.charger()}
            />
            <Bouton
              titre={texte('chats.nouveau')}
              inactif={!chatsStore.lus}
              onPress={() => ouvrir(null)}
              testID="nouveau-chat"
            />
          </View>
        }
        ListEmptyComponent={
          chatsStore.lus ? (
            <Vide>{texte('chats.vide')}</Vide>
          ) : chatsStore.chargement ? (
            <Attente />
          ) : undefined
        }
        renderItem={({item}) => (
          <Carte onPress={() => ouvrir(item.id)} testID={`chat-${item.id}`}>
            <Texte numberOfLines={2}>{item.title}</Texte>
            <Texte taille="petit" ton="discret">
              {quand(item.updatedAt)}
            </Texte>
          </Carte>
        )}
      />
    </View>
  );
});

const Conversation: React.FC<{fermer: () => void}> = observer(({fermer}) => {
  const theme = useTheme();
  const s = styles(theme);
  const haut = useHeaderHeight();
  const [echec, setEchec] = useState<Echec | null>(null);
  const defile = useRef<ScrollViewInstance>(null);
  const enBas = useRef(true);
  const {ouvert, reponse, incomplete, enregistrement} = chatsStore;
  const longueur = reponse?.message.content.length ?? 0;
  useEffect(() => {
    // Qui relit plus haut n'est pas ramené en bas à chaque mot.
    if (enBas.current) {
      defile.current?.scrollToEnd({animated: false});
    }
  }, [longueur, ouvert?.messages.length]);
  const fige =
    enregistrement === 'lecture-seule' || enregistrement === 'supprime';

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
          choisi={chatsStore.modele}
          choisir={id => chatsStore.choisirModele(id)}
          inactif={!!reponse}
        />
      </View>
      <View style={{paddingHorizontal: theme.spacing.m}}>
        <Lieu ou="ordinateur" />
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
        testID="conversation">
        {ouvert?.messages.map(m => (
          <Message key={m.id} message={m} />
        ))}
        {reponse ? (
          <View testID="reponse-en-cours" style={{gap: theme.spacing.s}}>
            <Message message={reponse.message} />
            <Texte taille="petit" ton="discret">
              {reponse.outilEnCours
                ? texte('chats.outil.encours', {outil: reponse.outilEnCours})
                : reponse.statut ||
                  texte(
                    reponse.message.reasoning && !reponse.message.content
                      ? 'chats.reflexion.encours'
                      : 'chats.reponse.encours',
                  )}
            </Texte>
          </View>
        ) : null}
        {incomplete ? (
          <Texte taille="petit" ton="danger" testID="reponse-incomplete">
            {incomplete.message ||
              texte(
                incomplete.type === 'arretee'
                  ? 'chats.incomplete.arretee'
                  : 'chats.incomplete.coupee',
              )}
          </Texte>
        ) : null}
        {enregistrement === 'echec' ? (
          <View style={s.bandeau}>
            <Texte taille="petit" style={s.pousse}>
              {texte('chats.nonEnregistre')}
            </Texte>
            <Bouton
              genre="lien"
              titre={texte('commun.reessayer')}
              onPress={() => chatsStore.reessayerEnregistrement()}
            />
          </View>
        ) : null}
        {fige ? (
          <Texte taille="petit" ton="danger">
            {texte(
              enregistrement === 'supprime'
                ? 'chats.supprime'
                : 'chats.lectureSeule',
            )}
          </Texte>
        ) : null}
        <BandeauEchec echec={fige ? null : echec} />
      </ScrollView>
      <Approbations />
      <Composeur
        invite={texte('chats.saisie')}
        titreEnvoyer={texte('chats.envoyer')}
        titreArreter={texte('chats.arreter')}
        occupe={!!reponse}
        inactif={fige || !chatsStore.modele}
        arreter={() => chatsStore.arreter()}
        envoyer={async t => {
          enBas.current = true;
          const e = await chatsStore.envoyer(t);
          setEchec(e);
          return !e;
        }}
      />
    </KeyboardAvoidingView>
  );
});

const Message: React.FC<{message: MessagePC}> = observer(({message: m}) => {
  const s = styles(useTheme());
  const {width} = useWindowDimensions();
  const [deplie, setDeplie] = useState(false);
  if (m.role === 'user') {
    return (
      <View style={s.bulle}>
        <Texte selectable>{m.content}</Texte>
      </View>
    );
  }
  const n = m.outils?.length ?? 0;
  return (
    <View style={{gap: 8}}>
      {m.reasoning || n ? (
        <Bouton
          genre="lien"
          style={{alignSelf: 'flex-start', paddingHorizontal: 0}}
          titre={[
            m.reasoning ? texte('chats.reflexion') : '',
            n
              ? n === 1
                ? texte('chats.outil.un')
                : texte('chats.outils', {n})
              : '',
          ]
            .filter(Boolean)
            .join(' · ')
            .concat(deplie ? ' ▴' : ' ▾')}
          onPress={() => setDeplie(!deplie)}
        />
      ) : null}
      {deplie ? (
        <Carte>
          {m.reasoning ? (
            <Texte taille="petit" ton="discret" selectable>
              {m.reasoning}
            </Texte>
          ) : null}
          {m.outils?.map((o, i) => (
            <Texte key={i} taille="petit" ton={o.ok ? 'discret' : 'danger'}>
              {`${o.ok ? '✓' : '✗'} ${o.libelle ?? o.name}${o.cible ? ` : ${o.cible}` : ''}`}
            </Texte>
          ))}
        </Carte>
      ) : null}
      {m.content ? (
        <MarkdownView
          markdownText={m.content}
          maxMessageWidth={width - 32}
          selectable
        />
      ) : null}
      {m.sources?.length || m.sourcesWeb?.length ? (
        <View>
          <Texte taille="petit" ton="discret">
            {texte('chats.sources')}
          </Texte>
          {m.sources?.map((x, i) => (
            <Texte
              key={`b${i}`}
              taille="petit">{`[${x.n}] ${x.document} (${x.base})`}</Texte>
          ))}
          {m.sourcesWeb?.map((x, i) => (
            <Texte
              key={`w${i}`}
              taille="petit"
              selectable>{`[${x.n}] ${x.titre}\n${x.adresse}`}</Texte>
          ))}
        </View>
      ) : null}
    </View>
  );
});
