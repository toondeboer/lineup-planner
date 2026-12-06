import { useStrings } from '../i18n';
import { Card, Heading, Muted, Screen, Text } from '../ui/components';

function Section({ heading, paragraphs }: { heading: string; paragraphs: string[] }) {
  return (
    <Card>
      <Heading>{heading}</Heading>
      {paragraphs.map((p, i) => (
        <Text key={i}>{p}</Text>
      ))}
    </Card>
  );
}

/** What sharing a team stores, where, and how to remove it. */
export default function PrivacyScreen() {
  const s = useStrings().privacy;
  return (
    <Screen>
      <Section heading={s.withoutHeading} paragraphs={s.without} />
      <Section heading={s.sharedHeading} paragraphs={s.shared} />
      <Section heading={s.whoHeading} paragraphs={s.who} />
      <Section heading={s.removingHeading} paragraphs={s.removing} />
      <Muted>{s.updated}</Muted>
    </Screen>
  );
}
