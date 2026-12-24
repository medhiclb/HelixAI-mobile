import {
  appliquerCode,
  changements,
  cibleAction,
  type ActionCode,
  type EtatTour,
} from '../etat/code';
import {
  appliquerEvenement,
  fusionner,
  messagesPourModele,
  modeleDeChat,
  titreDepuis,
  type ChatPC,
  type MessagePC,
} from '../etat/chats';

const vide = (): EtatTour => ({
  tours: [],
  statut: null,
  enCours: true,
  fin: null,
});
const action = (tool: string, input: Record<string, unknown>): ActionCode => ({
  callID: 'k',
  tool,
  input,
  etat: 'fini',
});

describe('un tour de l’agent de code', () => {
  it('« tool-calls » n’est pas une fin', () => {
    const e = vide();
    appliquerCode(e, {
      type: 'session.next.step.ended',
      data: {finish: 'tool-calls'},
    });
    expect(e.enCours).toBe(true);
    appliquerCode(e, {type: 'session.next.step.ended', data: {finish: 'stop'}});
    expect(e).toMatchObject({enCours: false, fin: null});
  });

  it.each([
    ['length', 'longueur'],
    ['content-filter', 'filtre'],
    ['error', 'erreurModele'],
    ['unknown', 'sansFin'],
  ])('fin « %s »', (finish, cle) => {
    const e = vide();
    appliquerCode(e, {type: 'session.next.step.ended', data: {finish}});
    expect(e.fin).toEqual({type: 'note', cle});
  });

  it('un outil raté n’arrête pas l’agent, une étape ratée si', () => {
    const e = vide();
    appliquerCode(e, {
      type: 'session.next.tool.called',
      data: {callID: 'k', tool: 'bash', input: {command: 'ls'}},
    });
    appliquerCode(e, {
      type: 'session.next.tool.failed',
      data: {callID: 'k', error: {message: 'refusé'}},
    });
    expect(e.enCours).toBe(true);
    expect(e.tours[0].outils[0]).toMatchObject({
      etat: 'echec',
      apercu: 'refusé',
    });
    appliquerCode(e, {
      type: 'session.next.step.failed',
      data: {error: {data: {message: 'mémoire'}}},
    });
    expect(e.fin).toEqual({type: 'erreur', message: 'mémoire'});
  });

  it('un évènement inconnu ne change rien', () => {
    const e = vide();
    appliquerCode(e, {type: 'demain', data: {x: 1}});
    appliquerCode(e, {});
    expect(e).toEqual(vide());
  });
});

describe('ce qu’un outil change', () => {
  it('ne marque que les lignes qui diffèrent', () => {
    expect(
      changements(action('edit', {oldString: 'a\nb\nc', newString: 'a\nx\nc'})),
    ).toEqual([
      {signe: ' ', texte: 'a'},
      {signe: '-', texte: 'b'},
      {signe: '+', texte: 'x'},
      {signe: ' ', texte: 'c'},
    ]);
  });

  it('lit l’écriture, les modifications groupées et les patchs', () => {
    expect(changements(action('write', {content: 'a\n'}))).toEqual([
      {signe: '+', texte: 'a'},
    ]);
    expect(
      changements(
        action('multiedit', {edits: [{oldString: 'a', newString: 'b'}, null]}),
      ),
    ).toHaveLength(2);
    expect(
      changements(action('apply_patch', {patchText: '+a\n-b\n c\n*** Fin'})),
    ).toEqual([
      {signe: '+', texte: 'a'},
      {signe: '-', texte: 'b'},
      {signe: ' ', texte: 'c'},
      {signe: ' ', texte: '*** Fin'},
    ]);
    expect(changements(action('bash', {command: 'ls'}))).toEqual([]);
  });

  it('dit sur quoi, relatif au projet', () => {
    expect(cibleAction(action('edit', {filePath: '/p/a.ts'}), '/p')).toBe(
      'a.ts',
    );
    expect(cibleAction(action('bash', {command: 'ls -l'}))).toBe('ls -l');
    expect(cibleAction(action('x', {path: {}}))).toBe('');
  });
});

describe('un Chat de l’ordinateur', () => {
  const m = (
    id: string,
    role: MessagePC['role'],
    content: string,
  ): MessagePC => ({
    id,
    role,
    content,
    createdAt: '1',
  });

  it('fusionner n’enlève jamais un message, et ne double pas les nôtres', () => {
    const serveur = {
      id: 'c',
      messages: [m('1', 'user', 'a'), m('2', 'assistant', 'b')],
      inconnu: 1,
    } as unknown as ChatPC;
    const f = fusionner(serveur, [
      m('2', 'assistant', 'court'),
      m('3', 'user', 'c'),
    ]);
    expect(f.messages.map(x => x.content)).toEqual(['a', 'b', 'c']);
    expect(f.inconnu).toBe(1);
  });

  it('n’envoie ni réponse vide ni question restée sans réponse', () => {
    expect(
      messagesPourModele([
        m('1', 'user', 'perdue'),
        m('2', 'assistant', '  '),
        m('3', 'user', 'la bonne'),
      ]),
    ).toEqual([{role: 'user', content: 'la bonne'}]);
  });

  it('rend au raisonnement ce qui n’était pas la réponse', () => {
    const r = {
      message: m('1', 'assistant', 'je pense... Voilà'),
      outilEnCours: null,
      statut: null,
    };
    appliquerEvenement(r, {type: 'reflexion_requalifiee', caracteres: 5});
    expect(r.message).toMatchObject({
      content: 'je pense... ',
      reasoning: 'Voilà',
    });
    expect(appliquerEvenement(r, {type: 'error', message: 'non'})).toEqual({
      erreur: 'non',
    });
    expect(appliquerEvenement(r, {type: 'coupee', message: 'fin'})).toEqual({
      coupee: 'fin',
    });
  });

  it('titre et modèles', () => {
    expect(titreDepuis('  a\n b ')).toBe('a b');
    expect(titreDepuis('x'.repeat(60))).toBe(`${'x'.repeat(48)}...`);
    expect(modeleDeChat({id: 'a'})).toBe(true);
    expect(modeleDeChat({id: 'a', roles: ['embedding']})).toBe(false);
  });
});
