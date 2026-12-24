/** Les quelques briques que partagent les écrans de Helix. */
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text as TexteNatif,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import {observer} from 'mobx-react';
import {useNavigation} from '@react-navigation/native';

import {useTheme} from '../../hooks';
import {ROUTES} from '../../utils/navigationConstants';
import type {Theme} from '../../utils/types';
import {direEchec} from '../dire';
import type {Echec} from '../etat/liaison';
import {liaisonStore} from '../etat/liaison';
import {texte} from '../i18n';

type Ton = 'normal' | 'discret' | 'danger' | 'accent' | 'inverse';
type Taille = 'titre' | 'soustitre' | 'corps' | 'petit' | 'code';

export const Texte: React.FC<{
  children: React.ReactNode;
  taille?: Taille;
  ton?: Ton;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  selectable?: boolean;
  testID?: string;
}> = ({children, taille = 'corps', ton = 'normal', style, ...reste}) => {
  const theme = useTheme();
  const couleur = {
    normal: theme.colors.onSurface,
    discret: theme.colors.onSurfaceVariant,
    danger: theme.colors.error,
    accent: theme.colors.tertiary,
    inverse: theme.colors.onPrimary,
  }[ton];
  const forme = {
    titre: theme.typography.titleL,
    soustitre: theme.typography.titleS,
    corps: theme.typography.bodyM,
    petit: theme.typography.bodyS,
    code: theme.typography.codeS,
  }[taille];
  return (
    <TexteNatif style={[forme, {color: couleur}, style]} {...reste}>
      {children}
    </TexteNatif>
  );
};

export const Carte: React.FC<{
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}> = ({children, onPress, style, testID}) => {
  const theme = useTheme();
  const s = styles(theme);
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      testID={testID}
      style={({pressed}) => [s.carte, pressed && s.appuye, style]}>
      {children}
    </Pressable>
  ) : (
    <View style={[s.carte, style]} testID={testID}>
      {children}
    </View>
  );
};

export const Bouton: React.FC<{
  titre: string;
  onPress: () => void;
  genre?: 'plein' | 'contour' | 'danger' | 'lien';
  occupe?: boolean;
  inactif?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}> = ({titre, onPress, genre = 'plein', occupe, inactif, style, testID}) => {
  const theme = useTheme();
  const s = styles(theme);
  const arret = occupe || inactif;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={titre}
      accessibilityState={{disabled: !!arret, busy: !!occupe}}
      disabled={arret}
      onPress={onPress}
      testID={testID}
      style={({pressed}) => [
        s.bouton,
        genre === 'plein' && s.boutonPlein,
        genre === 'contour' && s.boutonContour,
        genre === 'danger' && s.boutonContour,
        (pressed || arret) && s.appuye,
        style,
      ]}>
      {occupe ? (
        <ActivityIndicator
          size="small"
          color={
            genre === 'plein' ? theme.colors.onPrimary : theme.colors.primary
          }
        />
      ) : (
        <Texte
          taille="petit"
          ton={
            genre === 'plein'
              ? 'inverse'
              : genre === 'danger'
                ? 'danger'
                : 'normal'
          }
          style={s.boutonTexte}>
          {titre}
        </Texte>
      )}
    </Pressable>
  );
};

/** Où tourne ce Chat. Toujours visible : le téléphone ne passe jamais de l'un à l'autre en silence. */
export const Lieu: React.FC<{ou: 'telephone' | 'ordinateur'}> = observer(
  ({ou}) => {
    const theme = useTheme();
    const s = styles(theme);
    const machine = liaisonStore.liaison?.machine;
    const nom = texte(
      ou === 'telephone' ? 'lieu.telephone' : 'lieu.ordinateur',
    );
    return (
      <View
        style={s.lieu}
        accessible
        accessibilityLabel={
          ou === 'telephone'
            ? texte('lieu.telephone.aide')
            : texte('lieu.ordinateur.aide', {
                machine: machine || texte('ordinateur.sansNom'),
              })
        }
        testID={`lieu-${ou}`}>
        <View
          style={[
            s.point,
            ou === 'ordinateur' ? s.pointOrdinateur : s.pointTelephone,
          ]}
        />
        <Texte taille="petit" ton="discret" numberOfLines={1}>
          {ou === 'ordinateur' && machine ? `${nom} · ${machine}` : nom}
        </Texte>
      </View>
    );
  },
);

export const BandeauEchec: React.FC<{
  echec: Echec | null;
  reessayer?: () => void;
}> = observer(({echec, reessayer}) => {
  const theme = useTheme();
  const s = styles(theme);
  if (!echec) {
    return null;
  }
  return (
    <View style={s.bandeau} accessibilityRole="alert" testID="bandeau-echec">
      <Texte taille="petit" style={s.pousse}>
        {direEchec(echec)}
      </Texte>
      {reessayer ? (
        <Bouton
          genre="lien"
          titre={texte('commun.reessayer')}
          onPress={reessayer}
        />
      ) : null}
    </View>
  );
});

/** Ce que montre une page de l'ordinateur tant qu'aucun n'est relié. */
export const NonRelie: React.FC = observer(() => {
  const navigation = useNavigation<any>();
  const s = styles(useTheme());
  return (
    <View style={s.vide} testID="non-relie">
      <Texte taille="titre" style={s.centre}>
        {texte('nonrelie.titre')}
      </Texte>
      <Texte ton="discret" style={s.centre}>
        {texte('nonrelie.texte')}
      </Texte>
      <Bouton
        titre={texte('bienvenue.ordinateur.bouton')}
        onPress={() => navigation.navigate(ROUTES.ORDINATEUR)}
      />
    </View>
  );
});

export const Vide: React.FC<{children: React.ReactNode}> = ({children}) => {
  const s = styles(useTheme());
  return (
    <View style={s.vide}>
      <Texte ton="discret" style={s.centre}>
        {children}
      </Texte>
    </View>
  );
};

export const Attente: React.FC = () => {
  const theme = useTheme();
  return (
    <View style={styles(theme).vide}>
      <ActivityIndicator color={theme.colors.primary} />
    </View>
  );
};

export const styles = (theme: Theme) =>
  StyleSheet.create({
    ecran: {flex: 1, backgroundColor: theme.colors.background},
    defile: {padding: theme.spacing.m, gap: theme.spacing.m},
    carte: {
      backgroundColor: theme.colors.surface,
      borderColor: theme.colors.outline,
      borderWidth: theme.stroke.sm,
      borderRadius: 16,
      padding: theme.spacing.m,
      gap: theme.spacing.s,
    },
    appuye: {opacity: 0.6},
    bouton: {
      minHeight: 44,
      borderRadius: 12,
      paddingHorizontal: theme.spacing.m,
      alignItems: 'center',
      justifyContent: 'center',
    },
    boutonPlein: {backgroundColor: theme.colors.primary},
    boutonContour: {
      borderWidth: theme.stroke.sm,
      borderColor: theme.colors.outlineVariant,
    },
    boutonTexte: {fontFamily: theme.typography.uiM.fontFamily},
    lieu: {flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1},
    point: {width: 8, height: 8, borderRadius: 4},
    pointTelephone: {backgroundColor: theme.colors.secondary},
    pointOrdinateur: {backgroundColor: theme.colors.tertiary},
    bandeau: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.s,
      padding: theme.spacing.s,
      paddingHorizontal: theme.spacing.m,
      backgroundColor: theme.colors.surfaceVariant,
      borderRadius: 12,
    },
    pousse: {flex: 1},
    ligne: {flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s},
    vide: {
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: theme.spacing.m,
      padding: theme.spacing.l,
    },
    centre: {textAlign: 'center'},
    composeur: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: theme.spacing.s,
      padding: theme.spacing.s,
      paddingHorizontal: theme.spacing.m,
      borderTopWidth: theme.stroke.sm,
      borderTopColor: theme.colors.outline,
      backgroundColor: theme.colors.background,
    },
    saisie: {
      flex: 1,
      maxHeight: 140,
      minHeight: 44,
      borderRadius: 12,
      borderWidth: theme.stroke.sm,
      borderColor: theme.colors.outlineVariant,
      paddingHorizontal: theme.spacing.m,
      paddingVertical: 10,
      color: theme.colors.onSurface,
      ...theme.typography.bodyM,
    },
    bulle: {
      alignSelf: 'flex-end',
      maxWidth: '88%',
      backgroundColor: theme.colors.authorBubbleBackground,
      borderRadius: 16,
      padding: 12,
    },
  });
