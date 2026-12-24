/** Premier lancement : par où commencer, sans rien imposer. */
import React from 'react';
import {Image, ScrollView, View} from 'react-native';
import {observer} from 'mobx-react';
import {SafeAreaView} from 'react-native-safe-area-context';

import {useTheme} from '../../hooks';
import {uiStore} from '../../store';
import {ROUTES} from '../../utils/navigationConstants';
import {texte} from '../i18n';
import {Bouton, Carte, Texte, styles} from '../ui/kit';

/** La page à ouvrir une fois l'accueil passé : le tiroir n'est pas encore monté quand on choisit. */
let suite: string | null = null;
export const prendreSuite = (): string | null => {
  const s = suite;
  suite = null;
  return s;
};

const logo = require('../ui/helix-mark.png');

export const Bienvenue: React.FC = observer(() => {
  const theme = useTheme();
  const s = styles(theme);
  const aller = (route: string | null) => {
    suite = route;
    uiStore.completeOnboarding();
  };
  return (
    <SafeAreaView style={s.ecran} testID="bienvenue">
      <ScrollView
        contentContainerStyle={[
          s.defile,
          {flexGrow: 1, justifyContent: 'center'},
        ]}>
        <Image
          source={logo}
          style={{
            width: 96,
            height: 96,
            alignSelf: 'center',
            tintColor: theme.colors.onBackground,
          }}
          accessibilityIgnoresInvertColors
        />
        <Texte taille="titre" style={s.centre}>
          {texte('bienvenue.titre')}
        </Texte>
        <Texte ton="discret" style={s.centre}>
          {texte('bienvenue.texte')}
        </Texte>
        <Carte>
          <Texte taille="soustitre">{texte('bienvenue.telephone.titre')}</Texte>
          <Texte taille="petit" ton="discret">
            {texte('bienvenue.telephone.texte')}
          </Texte>
          <Bouton
            titre={texte('bienvenue.telephone.bouton')}
            onPress={() => aller(ROUTES.MODELS)}
            testID="bienvenue-telephone"
          />
        </Carte>
        <Carte>
          <Texte taille="soustitre">
            {texte('bienvenue.ordinateur.titre')}
          </Texte>
          <Texte taille="petit" ton="discret">
            {texte('bienvenue.ordinateur.texte')}
          </Texte>
          <Bouton
            genre="contour"
            titre={texte('bienvenue.ordinateur.bouton')}
            onPress={() => aller(ROUTES.ORDINATEUR)}
            testID="bienvenue-ordinateur"
          />
        </Carte>
        <View>
          <Bouton
            genre="lien"
            titre={texte('bienvenue.plusTard')}
            onPress={() => aller(null)}
            testID="bienvenue-plus-tard"
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
});
