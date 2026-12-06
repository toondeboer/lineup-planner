import { useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import type Svg from 'react-native-svg';
import { formatShareMessage } from '../core';
import { formationName, useStrings } from '../i18n';
import { captureImage, copyText, shareImage, shareText, whatsappUrl } from '../share/share';
import { usePlan } from '../state/usePlan';
import { Button, Card, Heading, Muted, Screen, Text } from '../ui/components';
import { benchMarkers, Pitch, PITCH_WIDTH, pitchHeight, pitchMarkers } from '../ui/Pitch';

export default function ShareScreen() {
  const s = useStrings();
  const { plan, formation, players, pending } = usePlan();
  const svgRef = useRef<Svg | null>(null);
  const [status, setStatus] = useState('');

  if (!plan) {
    return (
      <Screen>
        <Muted>{pending ? s.plan.making : s.share.makeFirst}</Muted>
      </Screen>
    );
  }

  const markers = pitchMarkers(plan, formation, players);
  const bench = benchMarkers(plan, players, s.pitch);
  const formationLabel = formationName(s, formation);
  const message = formatShareMessage(plan, players, formationLabel, s.share.text);

  const run = (action: () => Promise<string | void>) => async () => {
    try {
      setStatus((await action()) ?? '');
    } catch (e) {
      // dismissing the share sheet rejects on some platforms; that is not an error worth showing
      const text = e instanceof Error ? e.message : String(e);
      setStatus(/abort|cancel|dismiss/i.test(text) ? '' : text);
    }
  };

  const shareBoth = async () => {
    if (!svgRef.current) throw new Error(s.share.imageNotReady);
    const base64 = await captureImage(svgRef.current, pitchHeight(bench.length) / PITCH_WIDTH, s.share.imageFailed);
    const result = await shareImage(base64, message, s.share.dialogTitle);
    if (result === 'downloaded') return s.share.imageSaved;
    if (result === 'shared-text-copied') return s.share.textCopiedPaste;
    return '';
  };

  return (
    <Screen>
      <Card>
        <Heading>{s.share.startingLineup}</Heading>
        <Pitch
          formation={formation}
          markers={markers}
          bench={bench}
          title={s.share.imageTitle(formationLabel)}
          svgRef={svgRef}
          forExport
        />
      </Card>
      <Card>
        <Heading>{s.share.message}</Heading>
        <Text variant="small" selectable>
          {message}
        </Text>
      </Card>
      {/* wrapped so the svg ref is only read when the button is pressed, never during render */}
      <Button label={s.share.shareBoth} onPress={() => run(shareBoth)()} />
      {status ? <Muted>{status}</Muted> : null}
      {Platform.OS === 'android' && <Muted>{s.share.hintAndroid}</Muted>}
      <Button
        label={s.share.shareText}
        kind="secondary"
        onPress={run(async () => ((await shareText(message)) === 'copied' ? s.share.textCopied : ''))}
      />
      <Button label={s.share.copyText} kind="secondary" onPress={run(async () => { await copyText(message); return s.share.textCopied; })} />
      {Platform.OS === 'web' && (
        <Button label={s.share.openWhatsApp} kind="secondary" onPress={() => Linking.openURL(whatsappUrl(message))} />
      )}
    </Screen>
  );
}
