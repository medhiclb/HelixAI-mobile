/**
 * Les personas de ce téléphone : une consigne, un modèle, une couleur. La
 * liste d'origine servait surtout une boutique en ligne ; ici, tout est local.
 */
import React, {useState} from 'react';
import {Alert, FlatList, View} from 'react-native';
import {observer} from 'mobx-react';
import {useNavigation} from '@react-navigation/native';

import {PalSheet} from '../../components/PalsSheets';
import {useTheme} from '../../hooks';
import {palStore, type Pal} from '../../store';
import {activatePalWithModel} from '../../utils/activatePal';
import {exportPal} from '../../utils/exportUtils';
import {
  createNewAssistantPal,
  createNewRoleplayPal,
  createNewVideoPal,
  preparePalForEditing,
} from '../../utils/pal-templates';
import {texte} from '../i18n';
import {Bouton, Carte, Lieu, Texte, styles} from '../ui/kit';

export const Personas: React.FC = observer(() => {
  const theme = useTheme();
  const s = styles(theme);
  const navigation = useNavigation<any>();
  const [edite, setEdite] = useState<Partial<Pal> | null>(null);
  const [choisi, setChoisi] = useState<string | null>(null);

  const nouveau = () =>
    Alert.alert(
      texte('personas.nouveau'),
      undefined,
      [
        {
          text: texte('personas.assistant'),
          onPress: () => setEdite(createNewAssistantPal()),
        },
        {
          text: texte('personas.jeuDeRole'),
          onPress: () => setEdite(createNewRoleplayPal()),
        },
        {
          text: texte('personas.video'),
          onPress: () => setEdite(createNewVideoPal()),
        },
      ],
      {cancelable: true},
    );

  const supprimer = (pal: Pal) =>
    Alert.alert(
      texte('personas.supprimer.question', {nom: pal.name}),
      texte('personas.supprimer.detail'),
      [
        {text: texte('commun.annuler'), style: 'cancel'},
        {
          text: texte('personas.supprimer'),
          style: 'destructive',
          onPress: () => palStore.deletePal(pal.id),
        },
      ],
    );

  return (
    <View style={s.ecran} testID="personas">
      <FlatList<Pal>
        data={palStore.pals.slice()}
        keyExtractor={p => p.id}
        contentContainerStyle={s.defile}
        ListHeaderComponent={
          <View style={{gap: theme.spacing.m}}>
            <Lieu ou="telephone" />
            <Texte taille="petit" ton="discret">
              {texte('personas.vide')}
            </Texte>
            <Bouton
              titre={texte('personas.nouveau')}
              onPress={nouveau}
              testID="nouveau-persona"
            />
          </View>
        }
        renderItem={({item}) => (
          <Carte
            onPress={() => setChoisi(choisi === item.id ? null : item.id)}
            testID={`persona-${item.id}`}>
            <View style={s.ligne}>
              <View
                style={[
                  s.point,
                  {
                    width: 16,
                    height: 16,
                    borderRadius: 8,
                    backgroundColor: item.color?.[0] ?? theme.colors.primary,
                  },
                ]}
              />
              <Texte taille="soustitre" style={s.pousse}>
                {item.name}
              </Texte>
            </View>
            {item.description ? (
              <Texte taille="petit" ton="discret">
                {item.description}
              </Texte>
            ) : null}
            {choisi === item.id ? (
              <View style={{gap: theme.spacing.s}}>
                <Bouton
                  titre={texte('personas.discuter')}
                  onPress={() => activatePalWithModel(item, navigation)}
                  testID="persona-chat"
                />
                <Bouton
                  genre="contour"
                  titre={texte('personas.modifier')}
                  onPress={() => setEdite(preparePalForEditing(item))}
                  testID="persona-modifier"
                />
                <Bouton
                  genre="contour"
                  titre={texte('personas.partager')}
                  onPress={() =>
                    exportPal(item.id).catch(() =>
                      Alert.alert(texte('personas.partage.echec')),
                    )
                  }
                />
                <Bouton
                  genre="danger"
                  titre={texte('personas.supprimer')}
                  onPress={() => supprimer(item)}
                  testID="persona-supprimer"
                />
              </View>
            ) : null}
          </Carte>
        )}
      />
      {edite ? (
        <PalSheet isVisible pal={edite} onClose={() => setEdite(null)} />
      ) : null}
    </View>
  );
});
