/** Relier ce téléphone à un ordinateur, voir s'il répond, le retirer. */
import React, {useCallback, useEffect, useState} from 'react';
import {Alert, ScrollView, TextInput, View} from 'react-native';
import DeviceInfo from 'react-native-device-info';
import {observer} from 'mobx-react';
import {useFocusEffect, useNavigation} from '@react-navigation/native';

import {useTheme} from '../../hooks';
import {ROUTES} from '../../utils/navigationConstants';
import {direEchec} from '../dire';
import {liaisonStore, type Echec} from '../etat/liaison';
import {texte} from '../i18n';
import {lireLien} from '../lien';
import {Approbations} from '../ui/CarteApprobation';
import {Bouton, Carte, Texte, styles} from '../ui/kit';
import {Scanner} from './Scanner';

const nomTelephone = async (): Promise<string> => {
  try {
    const nom = await DeviceInfo.getDeviceName();
    return nom && nom !== 'unknown' ? nom : DeviceInfo.getModel();
  } catch {
    return DeviceInfo.getModel();
  }
};

export const MonOrdinateur: React.FC = observer(() => {
  const theme = useTheme();
  const s = styles(theme);
  const [scan, setScan] = useState(false);
  const [colle, setColle] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [echec, setEchec] = useState<Echec | null>(null);
  const {liaison, lienRecu} = liaisonStore;
  const lu = lienRecu ? lireLien(lienRecu) : null;

  useFocusEffect(
    useCallback(() => {
      if (liaisonStore.relie) {
        liaisonStore.verifier();
      }
    }, []),
  );

  // Un lien illisible ne demande pas d'accord : on dit pourquoi, et c'est tout.
  const raison = lu && !lu.ok ? lu.raison : null;
  useEffect(() => {
    if (raison) {
      setEchec({type: 'lien', raison});
      liaisonStore.oublierLienRecu();
    }
  }, [raison]);

  const recevoir = (lien: string) => {
    setScan(false);
    setColle(null);
    setEchec(null);
    liaisonStore.recevoirLien(lien);
  };

  const relier = async () => {
    if (!lienRecu) {
      return;
    }
    setOccupe(true);
    setEchec(null);
    const e = await liaisonStore.relier(lienRecu, await nomTelephone());
    setOccupe(false);
    setEchec(e);
    // Le code ne sert qu'une fois : après une réponse de l'ordinateur, ce lien ne vaut plus rien.
    if (e && e.type !== 'reseau') {
      liaisonStore.oublierLienRecu();
    }
  };

  const retirer = () =>
    Alert.alert(
      texte('ordinateur.retirer.question', {
        machine: liaison?.machine || texte('ordinateur.sansNom'),
      }),
      texte('ordinateur.retirer.detail'),
      [
        {text: texte('commun.annuler'), style: 'cancel'},
        {
          text: texte('ordinateur.retirer'),
          style: 'destructive',
          onPress: async () => {
            const {prevenu} = await liaisonStore.quitter();
            if (!prevenu) {
              Alert.alert(
                texte('ordinateur.retirer.nonPrevenu.titre'),
                texte('ordinateur.retirer.nonPrevenu'),
              );
            }
          },
        },
      ],
    );

  return (
    <View style={s.ecran} testID="mon-ordinateur">
      <ScrollView
        contentContainerStyle={s.defile}
        keyboardShouldPersistTaps="handled">
        {liaisonStore.retirePar !== null ? (
          <Carte testID="telephone-retire">
            <Texte taille="soustitre">{texte('ordinateur.retire.titre')}</Texte>
            <Texte taille="petit">
              {texte('ordinateur.retire.texte', {
                machine: liaisonStore.retirePar || texte('ordinateur.sansNom'),
              })}
            </Texte>
            <Bouton
              genre="contour"
              titre={texte('commun.compris')}
              onPress={() => liaisonStore.lireRetrait()}
            />
          </Carte>
        ) : null}

        {echec ? (
          <Carte testID="echec-liaison">
            <Texte ton="danger">{direEchec(echec)}</Texte>
          </Carte>
        ) : null}

        {liaisonStore.illisible ? (
          <Carte>
            <Texte>{texte('ordinateur.illisible')}</Texte>
            <Bouton
              genre="contour"
              titre={texte('commun.reessayer')}
              onPress={() => liaisonStore.charger()}
            />
          </Carte>
        ) : null}

        {lu?.ok ? (
          <Carte testID="confirmer-liaison">
            <Texte taille="soustitre">
              {texte('ordinateur.relier.question', {
                machine: lu.lien.machine || texte('ordinateur.sansNom'),
              })}
            </Texte>
            <Texte taille="petit">{texte('ordinateur.relier.detail')}</Texte>
            {liaison ? (
              <Texte taille="petit" ton="danger">
                {texte('ordinateur.relier.remplace', {
                  machine: liaison.machine || texte('ordinateur.sansNom'),
                })}
              </Texte>
            ) : null}
            <Bouton
              titre={texte('ordinateur.relier')}
              occupe={occupe}
              onPress={relier}
              testID="bouton-relier"
            />
            <Bouton
              genre="lien"
              titre={texte('commun.annuler')}
              inactif={occupe}
              onPress={() => liaisonStore.oublierLienRecu()}
            />
          </Carte>
        ) : liaison ? (
          <Reliee retirer={retirer} />
        ) : (
          <Carte>
            <Texte taille="soustitre">{texte('ordinateur.intro.titre')}</Texte>
            <Texte taille="petit" ton="discret">
              {texte('ordinateur.intro.texte')}
            </Texte>
            <Bouton
              titre={texte('ordinateur.scanner')}
              onPress={() => setScan(true)}
              testID="bouton-scanner"
            />
            {colle === null ? (
              <Bouton
                genre="contour"
                titre={texte('ordinateur.coller')}
                onPress={() => setColle('')}
                testID="bouton-coller"
              />
            ) : (
              <>
                <TextInput
                  accessibilityLabel={texte('ordinateur.coller.titre')}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoFocus
                  multiline
                  placeholder={texte('ordinateur.coller.exemple')}
                  placeholderTextColor={theme.colors.placeholder}
                  style={[s.saisie, {flex: 0}]}
                  value={colle}
                  onChangeText={setColle}
                  testID="champ-lien"
                />
                <Bouton
                  titre={texte('commun.continuer')}
                  inactif={!colle.trim()}
                  onPress={() => recevoir(colle)}
                  testID="bouton-continuer"
                />
              </>
            )}
          </Carte>
        )}
      </ScrollView>
      {scan ? <Scanner lu={recevoir} fermer={() => setScan(false)} /> : null}
    </View>
  );
});

const Ligne: React.FC<{nom: string; valeur: string}> = ({nom, valeur}) => (
  <View>
    <Texte taille="petit" ton="discret">
      {nom}
    </Texte>
    <Texte selectable>{valeur}</Texte>
  </View>
);

const Reliee: React.FC<{retirer: () => void}> = observer(({retirer}) => {
  const theme = useTheme();
  const s = styles(theme);
  const navigation = useNavigation<any>();
  const {liaison, connexion} = liaisonStore;
  if (!liaison) {
    return null;
  }
  const couleur = {
    jointe: theme.colors.bgStatusActive,
    essai: theme.colors.bgStatusIdle,
    inconnue: theme.colors.bgStatusIdle,
    injoignable: theme.colors.error,
    'autre-machine': theme.colors.error,
  }[connexion];
  return (
    <>
      <Approbations />
      <Carte testID="liaison">
        <Texte taille="titre">
          {liaison.machine || texte('ordinateur.titre')}
        </Texte>
        <View style={s.ligne}>
          <View style={[s.point, {backgroundColor: couleur}]} />
          <Texte testID="etat-connexion">
            {texte(`ordinateur.etat.${connexion}`)}
          </Texte>
        </View>
        {connexion === 'injoignable' || connexion === 'autre-machine' ? (
          <Texte taille="petit">
            {texte(`ordinateur.etat.${connexion}.aide`)}
          </Texte>
        ) : null}
        <Ligne
          nom={texte('ordinateur.compte')}
          valeur={[liaison.compte.fullName, liaison.compte.email]
            .filter(Boolean)
            .join('\n')}
        />
        <Ligne
          nom={texte('ordinateur.adresse')}
          valeur={liaison.derniere ?? texte('ordinateur.adresse.aucune')}
        />
        <Ligne
          nom={texte('ordinateur.securite')}
          valeur={texte(
            liaison.empreinte
              ? 'ordinateur.securite.epingle'
              : 'ordinateur.securite.systeme',
          )}
        />
        <Bouton
          genre="contour"
          titre={texte('ordinateur.verifier')}
          occupe={connexion === 'essai'}
          onPress={() => liaisonStore.verifier()}
        />
        <Bouton
          genre="danger"
          titre={texte('ordinateur.retirer')}
          onPress={retirer}
          testID="bouton-retirer"
        />
      </Carte>
      <Texte taille="soustitre">{texte('ordinateur.acces')}</Texte>
      <Carte onPress={() => navigation.navigate(ROUTES.CHATS_PC)}>
        <Texte>{texte('menu.chats')}</Texte>
      </Carte>
      <Carte onPress={() => navigation.navigate(ROUTES.CODE_PC)}>
        <Texte>{texte('menu.code')}</Texte>
      </Carte>
      <Carte onPress={() => navigation.navigate(ROUTES.TACHES_PC)}>
        <Texte>{texte('menu.taches')}</Texte>
      </Carte>
    </>
  );
});
