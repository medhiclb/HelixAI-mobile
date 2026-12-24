/** Au-dessus des Chats du téléphone : où ils tournent, et si l'ordinateur attend un accord. */
import React from 'react';
import {Pressable, View} from 'react-native';
import {observer} from 'mobx-react';
import {useNavigation} from '@react-navigation/native';

import {useTheme} from '../../hooks/useTheme';
import {ROUTES} from '../../utils/navigationConstants';
import {approbationsStore} from '../etat/approbations';
import {texte} from '../i18n';
import {Lieu, Texte, styles} from './kit';

export const EnteteTelephone: React.FC = observer(() => {
  const theme = useTheme();
  const s = styles(theme);
  const navigation = useNavigation<any>();
  return (
    <View
      style={{paddingHorizontal: theme.spacing.m, paddingBottom: 4, gap: 4}}>
      <Lieu ou="telephone" />
      {approbationsStore.demandes.length ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate(ROUTES.ORDINATEUR)}
          style={s.bandeau}
          testID="avis-approbation">
          <Texte taille="petit" style={s.pousse}>
            {`${texte('approbation.titre')} · ${texte('lieu.ordinateur')}`}
          </Texte>
        </Pressable>
      ) : null}
    </View>
  );
});
