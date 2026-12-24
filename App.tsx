import * as React from 'react';
import {
  Appearance,
  Dimensions,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';

import {observer} from 'mobx-react';
import {isHydrated} from 'mobx-persist-store';
import {NavigationContainer, useNavigation} from '@react-navigation/native';
import {Provider as PaperProvider} from 'react-native-paper';
import {BottomSheetModalProvider} from '@gorhom/bottom-sheet';
import {createDrawerNavigator} from '@react-navigation/drawer';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {KeyboardProvider} from 'react-native-keyboard-controller';
import {
  gestureHandlerRootHOC,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';

import {suivreLeSens} from './src/helix/langue';
import {asrStore, ttsStore, uiStore} from './src/store';
import {darkColors, lightColors} from './src/theme/tokens/colors';
import {useTheme} from './src/hooks';
import {useDeepLinking} from './src/hooks/useDeepLinking';
import {useNavigationBarAppearance} from './src/hooks/useNavigationBarAppearance';
import {Theme} from './src/utils/types';

import {l10n, initLocale} from './src/locales';
import {L10nContext} from './src/utils';
import {ROUTES} from './src/utils/navigationConstants';

import {
  SidebarContent,
  ModelsHeaderRight,
  PalHeaderRight,
  HeaderLeft,
  AppWithMigration,
  TTSSetupSheet,
  DownloadOverlay,
} from './src/components';
import {
  ChatScreen,
  ModelsScreen,
  SettingsScreen,
  BenchmarkScreen,
  AboutScreen,

  // Dev tools screen. Only available in debug mode.
  DevToolsScreen,
} from './src/screens';
import {
  Bienvenue,
  ChatsPC,
  CodePC,
  liaisonStore,
  MonOrdinateur,
  Personas,
  prendreSuite,
  TachesPC,
  texte,
  useEcouteApprobations,
} from './src/helix';

// Check if app is in debug mode
const isDebugMode = __DEV__;

const Drawer = createDrawerNavigator();

// Une seule enveloppe par écran : en refaire une à chaque rendu remonterait
// l'écran, et couperait une réponse en cours.
const enveloppes = new Map<React.ComponentType, React.ComponentType<any>>();
const ecranHelix = (Ecran: React.ComponentType) => {
  if (!enveloppes.has(Ecran)) {
    enveloppes.set(Ecran, gestureHandlerRootHOC(Ecran));
  }
  return enveloppes.get(Ecran)!;
};

const screenWidth = Dimensions.get('window').width;

// Component that handles deep linking - must be inside NavigationContainer
const DeepLinkHandler = observer(() => {
  useDeepLinking();
  const navigation = useNavigation<any>();
  const accueilPasse = uiStore.hasCompletedOnboarding;
  useEcouteApprobations(liaisonStore.relie);
  // Un lien reçu mène à la page qui demande l'accord, même au premier lancement.
  const lien = liaisonStore.lienRecu !== null;
  React.useEffect(() => {
    if (lien && !accueilPasse) {
      uiStore.completeOnboarding();
      return;
    }
    const route = lien
      ? ROUTES.ORDINATEUR
      : accueilPasse
        ? prendreSuite()
        : null;
    if (route) {
      // Le tiroir vient d'être monté dans le même rendu : on lui laisse un tour.
      const m = setTimeout(() => navigation.navigate(route), 0);
      return () => clearTimeout(m);
    }
  }, [lien, accueilPasse, navigation]);
  return null;
});

// Branches between the welcome page (first launch) and the main
// Drawer.Navigator. Both children mount under the same provider tree —
// switching does NOT remount providers above this point.
//
// The hydration check is belt-and-suspenders. AppWithMigrationWrapper
// already gates render on `isHydrated(uiStore)`, but reading the same
// observable here keeps the contract local and survives refactors of the
// outer gate.
type SwitchPointProps = {drawer: React.ReactNode};
const SwitchPoint: React.FC<SwitchPointProps> = observer(({drawer}) => {
  if (!isHydrated(uiStore)) {
    return null;
  }
  if (!uiStore.hasCompletedOnboarding) {
    return <Bienvenue />;
  }
  return <>{drawer}</>;
});

const App = observer(() => {
  const theme = useTheme();
  useNavigationBarAppearance();
  const styles = createStyles(theme);
  const langue = uiStore.language;
  const currentL10n = l10n[langue];

  // Les dates et le sens de lecture suivent la langue.
  React.useEffect(() => {
    initLocale(langue);
    suivreLeSens(langue);
  }, [langue]);

  // Le lien avec l'ordinateur : lu une fois dans le trousseau.
  React.useEffect(() => {
    liaisonStore.langue = () => uiStore.language;
    liaisonStore.charger();
  }, []);

  // Initialize TTS store (memory gate + AppState/session listeners).
  // Fire-and-forget: `init()` is idempotent and swallows its own errors.
  React.useEffect(() => {
    ttsStore.init().catch(() => {
      // init() swallows its own errors; catch to satisfy no-floating-promises.
    });
    asrStore.init().catch(() => {
      // init() swallows its own errors; catch to satisfy no-floating-promises.
    });
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar barStyle={theme.dark ? 'light-content' : 'dark-content'} />
      <SafeAreaProvider>
        <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
          <PaperProvider theme={theme}>
            <L10nContext.Provider value={currentL10n}>
              <NavigationContainer>
                <DeepLinkHandler />
                <BottomSheetModalProvider>
                  <SwitchPoint
                    drawer={
                      <Drawer.Navigator
                        screenOptions={{
                          headerLeft: () => <HeaderLeft />,
                          drawerStyle: {
                            width: screenWidth > 400 ? 320 : screenWidth * 0.8,
                          },
                          headerStyle: {
                            backgroundColor: theme.colors.background,
                          },
                          headerTintColor: theme.colors.onBackground,
                          headerTitleStyle: styles.headerTitle,
                        }}
                        drawerContent={props => <SidebarContent {...props} />}>
                        <Drawer.Screen
                          name={ROUTES.CHAT}
                          component={gestureHandlerRootHOC(ChatScreen)}
                          options={{
                            headerShown: false,
                          }}
                        />
                        <Drawer.Screen
                          name={ROUTES.PALS}
                          component={gestureHandlerRootHOC(Personas)}
                          options={{
                            headerRight: () => <PalHeaderRight />,
                            headerStyle: styles.headerWithoutDivider,
                            title: texte('menu.personas'),
                          }}
                        />
                        <Drawer.Screen
                          name={ROUTES.MODELS}
                          component={gestureHandlerRootHOC(ModelsScreen)}
                          options={{
                            headerRight: () => <ModelsHeaderRight />,
                            headerStyle: styles.headerWithoutDivider,
                            title: currentL10n.screenTitles.models,
                          }}
                        />
                        <Drawer.Screen
                          name={ROUTES.BENCHMARK}
                          component={gestureHandlerRootHOC(BenchmarkScreen)}
                          options={{
                            headerStyle: styles.headerWithoutDivider,
                            title: currentL10n.screenTitles.benchmark,
                          }}
                        />
                        <Drawer.Screen
                          name={ROUTES.SETTINGS}
                          component={gestureHandlerRootHOC(SettingsScreen)}
                          options={{
                            headerStyle: styles.headerWithoutDivider,
                            title: currentL10n.screenTitles.settings,
                          }}
                        />
                        <Drawer.Screen
                          name={ROUTES.APP_INFO}
                          component={gestureHandlerRootHOC(AboutScreen)}
                          options={{
                            headerStyle: styles.headerWithoutDivider,
                            title: currentL10n.screenTitles.appInfo,
                          }}
                        />

                        {(
                          [
                            [
                              ROUTES.ORDINATEUR,
                              MonOrdinateur,
                              'menu.ordinateur',
                            ],
                            [ROUTES.CHATS_PC, ChatsPC, 'menu.chats'],
                            [ROUTES.CODE_PC, CodePC, 'menu.code'],
                            [ROUTES.TACHES_PC, TachesPC, 'menu.taches'],
                          ] as const
                        ).map(([route, Ecran, titre]) => (
                          <Drawer.Screen
                            key={route}
                            name={route}
                            component={ecranHelix(Ecran)}
                            options={{
                              headerStyle: styles.headerWithoutDivider,
                              title: texte(titre),
                            }}
                          />
                        ))}

                        {/* Only show Dev Tools screen in debug mode */}
                        {isDebugMode && (
                          <Drawer.Screen
                            name={ROUTES.DEV_TOOLS}
                            component={gestureHandlerRootHOC(DevToolsScreen)}
                            options={{
                              headerStyle: styles.headerWithoutDivider,
                              title: 'Dev Tools',
                            }}
                          />
                        )}
                      </Drawer.Navigator>
                    }
                  />
                  <TTSSetupSheet />
                  <DownloadOverlay />
                </BottomSheetModalProvider>
              </NavigationContainer>
            </L10nContext.Provider>
          </PaperProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
});

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
    },
    headerWithoutDivider: {
      elevation: 0,
      shadowOpacity: 0,
      borderBottomWidth: 0,
      backgroundColor: theme.colors.background,
    },
    headerWithDivider: {
      backgroundColor: theme.colors.background,
    },
    headerTitle: {
      ...theme.fonts.titleSmall,
    },
  });

// Neutral background-only hold, rendered until mobx-persist-store has
// loaded UIStore from AsyncStorage. It is a single full-screen View whose
// only meaningful property is backgroundColor, resolved from the system
// color scheme. Deliberately carries NO branding, NO Text, NO
// SafeAreaProvider, NO insets, and NO spinner: a flat colored View has
// nothing to match against either native launch surface (iOS has a branded
// storyboard, Android has no native launch screen), so it cannot diverge
// from native on any axis and reads simply as "app launching".
const splashStyles = StyleSheet.create({
  light: {flex: 1, backgroundColor: lightColors.background},
  dark: {flex: 1, backgroundColor: darkColors.background},
});

const HydrationHold = () => (
  <View
    testID="hydration-splash"
    style={
      Appearance.getColorScheme() === 'dark'
        ? splashStyles.dark
        : splashStyles.light
    }
  />
);

// Wrap the App component with AppWithMigration to show migration UI when
// needed. Gates the first render of any theme-consuming subtree on
// mobx-persist-store hydration so persisted `language` and `colorScheme`
// are observed on first paint.
//
// The gate must wrap App itself (App calls useTheme() BEFORE <PaperProvider>
// mounts), so AppWithMigrationWrapper — which sits above App and has no
// theme dependency — is the chosen host. While unhydrated it renders the
// neutral background-only hold above.
const AppWithMigrationWrapper = observer(() => {
  if (!isHydrated(uiStore)) {
    return <HydrationHold />;
  }
  return (
    <AppWithMigration>
      <App />
    </AppWithMigration>
  );
});

export default AppWithMigrationWrapper;
