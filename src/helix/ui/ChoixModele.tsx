/** Choisir un modèle de l'ordinateur, en disant pour chacun où il tourne. */
import React, {useState} from 'react';
import {FlatList, Modal, Pressable, View} from 'react-native';
import {observer} from 'mobx-react';
import {SafeAreaView} from 'react-native-safe-area-context';

import {useTheme} from '../../hooks';
import type {ModelePC} from '../etat/chats';
import {texte} from '../i18n';
import {Bouton, Carte, Texte, Vide, styles} from './kit';

const ouTourne = (m: ModelePC): string =>
  !m.origine || m.origine === 'local'
    ? texte('chats.modele.local')
    : m.fournisseur
      ? texte('chats.modele.distant', {
          fournisseur: m.pays ? `${m.fournisseur} (${m.pays})` : m.fournisseur,
        })
      : texte('chats.modele.distant.inconnu');

export const nomModele = (id: string): string => id.split('/').pop() ?? id;

export const ChoixModele: React.FC<{
  modeles: ModelePC[];
  choisi: string | null;
  choisir: (id: string) => void;
  inactif?: boolean;
}> = observer(({modeles, choisi, choisir, inactif}) => {
  const theme = useTheme();
  const s = styles(theme);
  const [ouvert, setOuvert] = useState(false);
  const m = modeles.find(x => x.id === choisi);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${texte('chats.modele')} : ${choisi ? nomModele(choisi) : ''}`}
        disabled={inactif}
        onPress={() => setOuvert(true)}
        style={[s.ligne, {flexShrink: 1, minHeight: 44}]}
        testID="choix-modele">
        <View style={{flexShrink: 1}}>
          <Texte taille="petit" numberOfLines={1}>
            {choisi ? `${nomModele(choisi)} ▾` : texte('chats.modele.aucun')}
          </Texte>
          {m && m.origine && m.origine !== 'local' ? (
            <Texte taille="petit" ton="danger" numberOfLines={1}>
              {ouTourne(m)}
            </Texte>
          ) : null}
        </View>
      </Pressable>
      <Modal
        visible={ouvert}
        animationType="slide"
        onRequestClose={() => setOuvert(false)}>
        <SafeAreaView style={s.ecran}>
          <FlatList
            data={modeles}
            keyExtractor={x => x.uid ?? x.id}
            contentContainerStyle={s.defile}
            ListEmptyComponent={<Vide>{texte('chats.modele.aucun')}</Vide>}
            renderItem={({item}) => (
              <Carte
                onPress={() => {
                  choisir(item.id);
                  setOuvert(false);
                }}
                style={
                  item.id === choisi
                    ? {borderColor: theme.colors.primary}
                    : undefined
                }>
                <Texte>{nomModele(item.id)}</Texte>
                <Texte taille="petit" ton="discret">
                  {[ouTourne(item), item.params].filter(Boolean).join(' · ')}
                </Texte>
              </Carte>
            )}
          />
          <View style={s.defile}>
            <Bouton
              genre="contour"
              titre={texte('commun.fermer')}
              onPress={() => setOuvert(false)}
            />
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
});
