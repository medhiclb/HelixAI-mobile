/** Lecture du QR code affiché par l'ordinateur. */
import React, {useEffect, useRef, useState} from 'react';
import {Linking, Modal, StyleSheet, View} from 'react-native';
import {observer} from 'mobx-react';
import {SafeAreaView} from 'react-native-safe-area-context';
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  useCodeScanner,
} from 'react-native-vision-camera';

import {useTheme} from '../../hooks';
import {texte} from '../i18n';
import {estLienHelix} from '../lien';
import {Bouton, Texte, styles} from '../ui/kit';

export const Scanner: React.FC<{
  lu: (lien: string) => void;
  fermer: () => void;
}> = observer(({lu, fermer}) => {
  const s = styles(useTheme());
  const {hasPermission, requestPermission} = useCameraPermission();
  const device = useCameraDevice('back');
  const [refuse, setRefuse] = useState(false);
  const [panne, setPanne] = useState(false);
  const [autre, setAutre] = useState(false);
  const pris = useRef(false);

  useEffect(() => {
    if (!hasPermission) {
      requestPermission().then(
        ok => setRefuse(!ok),
        () => setRefuse(true),
      );
    }
  }, [hasPermission, requestPermission]);

  const codeScanner = useCodeScanner({
    codeTypes: ['qr'],
    onCodeScanned: codes => {
      const lien = codes.map(c => c.value ?? '').find(estLienHelix);
      if (!lien) {
        setAutre(true);
      } else if (!pris.current) {
        pris.current = true;
        lu(lien);
      }
    },
  });

  return (
    <Modal animationType="slide" onRequestClose={fermer}>
      <SafeAreaView style={s.ecran} testID="scanner">
        <View style={forme.vue}>
          {hasPermission && device && !panne ? (
            <Camera
              style={StyleSheet.absoluteFill}
              device={device}
              isActive
              codeScanner={codeScanner}
              onError={() => setPanne(true)}
              testID="scanner-camera"
            />
          ) : (
            <View style={s.vide}>
              <Texte style={s.centre}>
                {texte(
                  refuse || !hasPermission
                    ? 'ordinateur.scan.autorisation'
                    : 'ordinateur.scan.camera',
                )}
              </Texte>
              {refuse ? (
                <Bouton
                  genre="contour"
                  titre={texte('ordinateur.scan.reglages')}
                  onPress={() => Linking.openSettings()}
                />
              ) : null}
            </View>
          )}
        </View>
        <View style={s.defile}>
          <Texte style={s.centre}>
            {texte(autre ? 'ordinateur.scan.autre' : 'ordinateur.scan.aide')}
          </Texte>
          <Bouton
            genre="contour"
            titre={texte('commun.fermer')}
            onPress={fermer}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
});

const forme = StyleSheet.create({vue: {flex: 1, overflow: 'hidden'}});
