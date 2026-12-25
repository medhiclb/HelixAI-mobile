/** Chaque page s'ouvre, reliée ou non, et dit où l'IA tourne. */
import React from 'react';
import {act, fireEvent, render} from '../../../jest/test-utils';
import {runInAction} from 'mobx';

import {Bienvenue} from '../ecrans/Bienvenue';
import {ChatsPC} from '../ecrans/ChatsPC';
import {CodePC} from '../ecrans/CodePC';
import {MonOrdinateur} from '../ecrans/MonOrdinateur';
import {Personas} from '../ecrans/Personas';
import {TachesPC} from '../ecrans/TachesPC';
import {approbationsStore} from '../etat/approbations';
import {chatsStore} from '../etat/chats';
import {codeStore} from '../etat/code';
import {liaisonStore} from '../etat/liaison';
import {tachesStore} from '../etat/taches';
import {texte} from '../i18n';
import {lignesDetail} from '../ui/CarteApprobation';
import {EnteteTelephone} from '../ui/EnteteTelephone';

// Les pages viennent d'ici ; ce que l'ordinateur répond est l'affaire de `instance.test.ts`.
const client = {
  json: jest.fn(async (): Promise<any> => ({})),
  oublierAdresse: jest.fn(),
};

const relier = () =>
  runInAction(() => {
    liaisonStore.client = client as any;
    liaisonStore.connexion = 'jointe';
    liaisonStore.liaison = {
      machine: 'Mac de Alice',
      empreinte: 'e',
      adresses: ['https://helix.local:8443'],
      derniere: 'https://helix.local:8443',
      jeton: 'secret-jeton',
      seance: 'secret-seance',
      compte: {id: 'alice', email: 'alice@example.test', fullName: 'Alice'},
      produit: 'Helix',
    };
  });

const ouvrir = (page: React.ReactElement) =>
  render(page, {withNavigation: true, withSafeArea: true});

beforeEach(() => {
  client.json.mockReset().mockResolvedValue({});
  runInAction(() => {
    liaisonStore.pret = true;
    liaisonStore.liaison = null;
    liaisonStore.client = null;
    liaisonStore.lienRecu = null;
    liaisonStore.retirePar = null;
    chatsStore.vider();
    codeStore.vider();
    tachesStore.vider();
    approbationsStore.cesser();
  });
});

describe('sans ordinateur relié', () => {
  it.each([
    ['ChatsPC', <ChatsPC />],
    ['CodePC', <CodePC />],
    ['TachesPC', <TachesPC />],
  ])('%s propose de le relier', async (_nom, page) => {
    const {getByTestId} = ouvrir(page);
    await act(async () => {});
    expect(getByTestId('non-relie')).toBeTruthy();
    expect(client.json).not.toHaveBeenCalled();
  });

  it('Bienvenue et Personas s’ouvrent', async () => {
    expect(ouvrir(<Bienvenue />).toJSON()).toBeTruthy();
    expect(ouvrir(<Personas />).toJSON()).toBeTruthy();
    await act(async () => {});
  });

  it('un lien collé demande l’accord, en nommant la machine', async () => {
    const {getByTestId, getByText, queryByTestId} = ouvrir(<MonOrdinateur />);
    fireEvent.press(getByTestId('bouton-coller'));
    fireEvent.changeText(
      getByTestId('champ-lien'),
      `helixai://relier#v=1&c=ABCD-EFGH-JKMN-PQRS&n=PC%20du%20salon&e=${'a'.repeat(64)}&a=https://h.test`,
    );
    expect(queryByTestId('confirmer-liaison')).toBeNull();
    fireEvent.press(getByTestId('bouton-continuer'));
    expect(getByTestId('confirmer-liaison')).toBeTruthy();
    expect(
      getByText(texte('ordinateur.relier.question', {machine: 'PC du salon'})),
    ).toBeTruthy();
  });

  it('un lien illisible dit pourquoi et ne demande rien', async () => {
    const {getByTestId, queryByTestId} = ouvrir(<MonOrdinateur />);
    await act(async () => liaisonStore.recevoirLien('helixai://relier#v=9'));
    expect(getByTestId('echec-liaison')).toHaveTextContent(
      texte('echec.lien.version'),
    );
    expect(queryByTestId('confirmer-liaison')).toBeNull();
  });

  it('un retrait décidé sur l’ordinateur se dit jusqu’à ce qu’on l’ait lu', async () => {
    runInAction(() => {
      liaisonStore.retirePar = 'Mac de Alice';
    });
    const {getByTestId, getByText, queryByTestId} = ouvrir(<MonOrdinateur />);
    expect(getByTestId('telephone-retire')).toHaveTextContent(/Mac de Alice/);
    fireEvent.press(getByText(texte('commun.compris')));
    expect(queryByTestId('telephone-retire')).toBeNull();
  });
});

describe('relié', () => {
  beforeEach(relier);

  it('Mon ordinateur montre la machine et le compte, jamais les secrets', async () => {
    const r = ouvrir(<MonOrdinateur />);
    await act(async () => {});
    expect(r.getByTestId('liaison')).toHaveTextContent(/Mac de Alice/);
    expect(r.getByTestId('liaison')).toHaveTextContent(/alice@example\.test/);
    expect(JSON.stringify(r.toJSON())).not.toMatch(/secret-/);
  });

  it('un Chat de l’ordinateur porte sa marque, celui du téléphone la sienne', async () => {
    client.json.mockImplementation((async (chemin: string) =>
      chemin === '/helix/models'
        ? {models: [{id: 'qwen', uid: 'u', roles: ['chat']}]}
        : {
            revision: 1,
            value: [
              {
                id: 'c1',
                title: 'Vacances',
                ownerId: 'alice',
                updatedAt: '2026-01-01T00:00:00Z',
                messages: [
                  {
                    id: 'm',
                    role: 'user',
                    content: 'Où aller ?',
                    createdAt: '1',
                  },
                ],
              },
            ],
          }) as any);
    const r = ouvrir(<ChatsPC />);
    await act(async () => {});
    fireEvent.press(r.getByText('Vacances'));
    await act(async () => {});
    expect(r.getByTestId('lieu-ordinateur')).toHaveTextContent(/Mac de Alice/);
    expect(r.getByText('Où aller ?')).toBeTruthy();

    const t = ouvrir(<EnteteTelephone />);
    expect(t.getByTestId('lieu-telephone')).toBeTruthy();
    expect(t.queryByTestId('lieu-ordinateur')).toBeNull();
  });

  it('sans modèle annoncé, l’ordinateur est redemandé jusqu’à en avoir un', async () => {
    jest.useFakeTimers();
    try {
      relier();
      let prets = false;
      client.json.mockImplementation((async (chemin: string) =>
        chemin === '/helix/models'
          ? {models: prets ? [{id: 'essai-7b', roles: ['chat']}] : []}
          : {value: []}) as any);
      ouvrir(<ChatsPC />);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(100);
      });
      expect(chatsStore.lus).toBe(true);
      expect(chatsStore.modele).toBeNull();
      prets = true;
      await act(async () => {
        await jest.advanceTimersByTimeAsync(5_000);
      });
      expect(chatsStore.modele).toBe('essai-7b');
      const n = client.json.mock.calls.length;
      await act(async () => {
        await jest.advanceTimersByTimeAsync(20_000);
      });
      expect(client.json.mock.calls.length).toBe(n);
    } finally {
      jest.useRealTimers();
    }
  });

  it('les tâches montrent leur dernier compte rendu', async () => {
    client.json.mockResolvedValue({
      taches: [
        {
          id: 't1',
          titre: 'Revue du matin',
          consigne: 'Résume',
          rythme: {type: 'jour'},
          heure: '08:00',
          active: true,
          executions: [{quand: 1, ok: true, resultat: 'Rien de neuf'}],
        },
      ],
    });
    const r = ouvrir(<TachesPC />);
    await act(async () => {});
    expect(r.getByText('Revue du matin')).toBeTruthy();
  });

  it('Code s’ouvre sur ses sessions', async () => {
    client.json.mockImplementation((async (chemin: string) =>
      chemin === '/helix/code/sessions'
        ? {sessions: [{id: 's', titre: 'Corriger', dossier: '/p', maj: '1'}]}
        : {available: true}) as any);
    const r = ouvrir(<CodePC />);
    await act(async () => {});
    expect(r.getByText('Corriger')).toBeTruthy();
  });

  it('une approbation montre tout ce qui partira, champs inconnus compris', async () => {
    const demande = {
      id: 'a1',
      resume: 'Envoyer un courriel',
      createdAt: 1,
      detail: {
        outil: 'courriel',
        envoi: {
          a: ['b@example.test'],
          cci: 'cache@example.test',
          corps: 'Tout',
        },
        arguments: {x: 1},
        futur: {y: 2},
      },
    };
    expect(lignesDetail(demande).map(l => l.valeur)).toEqual([
      'courriel',
      'b@example.test',
      'cache@example.test',
      'Tout',
      '{\n  "x": 1\n}',
      '{\n  "y": 2\n}',
    ]);
    runInAction(() => {
      approbationsStore.demandes = [demande];
    });
    const r = ouvrir(<MonOrdinateur />);
    await act(async () => {});
    fireEvent.press(r.getByTestId('approbation-refuser'));
    await act(async () => {});
    expect(client.json).toHaveBeenCalledWith('/helix/approbation/repondre', {
      methode: 'POST',
      corps: {id: 'a1', accord: false},
    });
    expect(r.queryByTestId('approbations')).toBeNull();
  });
});
