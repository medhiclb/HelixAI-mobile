/** Le champ où l'on écrit, avec Envoyer ou Arrêter à côté. */
import React, {useState} from 'react';
import {TextInput, View} from 'react-native';
import {observer} from 'mobx-react';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {useTheme} from '../../hooks';
import {Bouton, styles} from './kit';

export const Composeur: React.FC<{
  invite: string;
  envoyer: (texte: string) => Promise<boolean>;
  arreter: () => void;
  occupe: boolean;
  titreEnvoyer: string;
  titreArreter: string;
  inactif?: boolean;
}> = observer(
  ({invite, envoyer, arreter, occupe, titreEnvoyer, titreArreter, inactif}) => {
    const theme = useTheme();
    const s = styles(theme);
    const {bottom} = useSafeAreaInsets();
    const [saisie, setSaisie] = useState('');
    const partir = async () => {
      const texte = saisie;
      setSaisie('');
      if (!(await envoyer(texte))) {
        // Rien n'est parti : le texte revient, à moins que la personne ait déjà repris l'écriture.
        setSaisie(actuel => actuel || texte);
      }
    };
    return (
      <View
        style={[
          s.composeur,
          {paddingBottom: Math.max(bottom, theme.spacing.s)},
        ]}>
        <TextInput
          accessibilityLabel={invite}
          placeholder={invite}
          placeholderTextColor={theme.colors.onSurfaceVariant}
          multiline
          editable={!inactif}
          style={s.saisie}
          value={saisie}
          onChangeText={setSaisie}
          testID="saisie"
        />
        {occupe ? (
          <Bouton
            genre="contour"
            titre={titreArreter}
            onPress={arreter}
            testID="arreter"
          />
        ) : (
          <Bouton
            titre={titreEnvoyer}
            inactif={inactif || !saisie.trim()}
            onPress={partir}
            testID="envoyer"
          />
        )}
      </View>
    );
  },
);
