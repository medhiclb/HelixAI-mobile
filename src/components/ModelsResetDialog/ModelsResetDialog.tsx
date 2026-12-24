import React, {useContext} from 'react';

import {observer} from 'mobx-react';
import {Portal, Dialog, Button, Paragraph} from 'react-native-paper';

import {styles} from './styles';

import {L10nContext} from '../../utils';

type ModelsResetDialogProps = {
  testID?: string;
  visible: boolean;
  onDismiss: () => void;
  onReset: () => void;
};

export const ModelsResetDialog: React.FC<ModelsResetDialogProps> = observer(
  ({testID, visible, onDismiss, onReset}) => {
    const l10n = useContext(L10nContext);
    return (
      <Portal>
        <Dialog testID={testID} visible={visible} onDismiss={onDismiss}>
          <Dialog.Title>
            {l10n.components.modelsResetDialog.confirmReset}
          </Dialog.Title>
          <Dialog.Content>
            <Paragraph style={styles.paragraph}>
              {l10n.misc.resetDetail}
            </Paragraph>
            <Paragraph style={styles.paragraph}>
              {l10n.misc.resetKeeps}
            </Paragraph>
          </Dialog.Content>
          <Dialog.Actions>
            <Button testID="cancel-reset-button" onPress={onDismiss}>
              {l10n.common.cancel}
            </Button>
            <Button testID="proceed-reset-button" onPress={onReset}>
              {l10n.components.modelsResetDialog.proceedWithReset}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    );
  },
);
