import React from 'react';
import {Text, View} from 'react-native';

import {HtmlPreviewBubble} from '../../components/HtmlPreviewBubble';
import {styles as pendingStyles} from '../../components/TalentSurface/styles';

import {TalentUI} from './TalentUIRegistry';
import {TalentResult} from './types';
import {uiStore} from '../../store/UIStore';

export class RenderHtmlTalentUI implements TalentUI {
  readonly name = 'render_html';

  renderResult(result: TalentResult): React.ReactNode {
    if (result.type !== 'html' || !result.html) {
      return null;
    }
    return <HtmlPreviewBubble html={result.html} title={result.title} />;
  }

  renderPending(): React.ReactNode {
    return (
      <View testID="talent-call-pending" style={pendingStyles.pendingContainer}>
        <Text style={pendingStyles.pendingText}>
          {uiStore.l10n.misc.generatingPreview}
        </Text>
      </View>
    );
  }
}
